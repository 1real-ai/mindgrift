// mindgrift — Background Service Worker
// Combines:
// 1. Native chrome.sidePanel management
// 2. Semantic A11y Snapshot + DOM Action injection
// 3. Low-level Chrome DevTools Protocol (CDP) via chrome.debugger (isTrusted: true clicks, typing, file uploads)
// 4. Persistent Native Messaging Bridge to the Python native host (jarvis-host.py) (supports both SidePanel chat/loops AND local MCP server requests)

const BLOCKED_DOMAINS = [
  'itau.com.br',
  'bradesco.com.br',
  'nubank.com.br',
  'bb.com.br',
  'santander.com.br',
  'caixa.gov.br',
  'bancointer.com.br',
  'c6bank.com.br',
  'btgpactual.com',
  'monzo.com',
  'revolut.com',
  'wise.com',
  'paypal.com',
  'gov.br',
  'acesso.gov.br',
];

function isBlockedUrl(urlStr) {
  if (!urlStr) return false;
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    return BLOCKED_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}

function isRestrictedBrowserUrl(urlStr) {
  if (!urlStr) return true;
  return /^(chrome|edge|about|devtools|chrome-extension|view-source):/i.test(urlStr) ||
    urlStr.startsWith('https://chromewebstore.google.com');
}

// Enable native sidePanel opening on toolbar icon click
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

// Handle keyboard shortcut Cmd+Shift+Y
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-sidebar') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && chrome.sidePanel && chrome.sidePanel.open) {
      try {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        return;
      } catch {}
    }
  }
});

const CONTENT_SCRIPT_VERSION = 3;

// Ensure content.js is injected in the target tab and up-to-date
async function ensureContentScript(tabId, url) {
  if (!tabId || isRestrictedBrowserUrl(url)) return false;
  try {
    const res = await new Promise((resolve) => {
      chrome.tabs.sendMessage(tabId, { action: 'ping_check' }, (r) => {
        if (chrome.runtime.lastError || !r) resolve(null);
        else resolve(r);
      });
    });
    if (res && res.version === CONTENT_SCRIPT_VERSION) {
      return true;
    }
  } catch {}

  try {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ['sidebar.css'] }).catch(() => {});
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    await new Promise((r) => setTimeout(r, 120));
    return true;
  } catch {
    return false;
  }
}

async function getTabContext(tabId = null) {
  let tab = null;
  if (tabId) {
    try { tab = await chrome.tabs.get(tabId); } catch {}
  }
  if (!tab) {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    tab = active;
  }
  if (!tab || !tab.id) {
    return { tabId: null, url: '', title: 'No active tab', a11yTree: '', elements: [], fullText: '' };
  }
  if (isRestrictedBrowserUrl(tab.url)) {
    return { tabId: tab.id, url: tab.url || '', title: tab.title || '', a11yTree: '', elements: [], fullText: '' };
  }

  await ensureContentScript(tab.id, tab.url);
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id, { action: 'get_page_context', maxElements: 160 }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        resolve({
          tabId: tab.id,
          url: tab.url || '',
          title: tab.title || '',
          a11yTree: '',
          elements: [],
          fullText: '',
        });
      } else {
        resolve({ ...resp, tabId: tab.id });
      }
    });
  });
}

// ============================================================================
// Chrome DevTools Protocol (CDP) Low-Level Executor via chrome.debugger
// ============================================================================

const attachedTabs = new Set();

if (chrome.debugger && chrome.debugger.onDetach) {
  chrome.debugger.onDetach.addListener((source) => {
    if (source && source.tabId) attachedTabs.delete(source.tabId);
  });
}

async function withDebugger(tabId, fn) {
  const target = { tabId };
  const wasAttached = attachedTabs.has(tabId);
  if (!wasAttached) {
    await new Promise((resolve, reject) => {
      chrome.debugger.attach(target, '1.3', () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          attachedTabs.add(tabId);
          resolve();
        }
      });
    });
  }
  try {
    return await fn((method, params = {}) =>
      new Promise((resolve, reject) => {
        chrome.debugger.sendCommand(target, method, params, (result) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(result);
          }
        });
      })
    );
  } finally {
    // Detach immediately after single action so the yellow "debugging this browser" bar doesn't linger
    if (!wasAttached && attachedTabs.has(tabId)) {
      chrome.debugger.detach(target, () => {
        attachedTabs.delete(tabId);
      });
    }
  }
}

async function cdpClick(tabId, x, y, button = 'left', clickCount = 1) {
  return withDebugger(tabId, async (sendCmd) => {
    await sendCmd('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y,
      button: 'none',
    });
    await sendCmd('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button,
      clickCount,
    });
    await sendCmd('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button,
      clickCount,
    });
    return { success: true, cdp: true, message: `CDP click isTrusted em (${x}, ${y})` };
  });
}

async function cdpInsertText(tabId, text) {
  return withDebugger(tabId, async (sendCmd) => {
    await sendCmd('Input.insertText', { text: String(text) });
    return { success: true, cdp: true, message: `CDP insertText done` };
  });
}

async function cdpUploadFile(tabId, selector, filePaths) {
  const files = Array.isArray(filePaths) ? filePaths : [String(filePaths)];
  return withDebugger(tabId, async (sendCmd) => {
    const doc = await sendCmd('DOM.getDocument', { depth: 1 });
    const q = await sendCmd('DOM.querySelector', {
      nodeId: doc.root.nodeId,
      selector,
    });
    if (!q || !q.nodeId) {
      throw new Error(`File input not found for selector ${selector}`);
    }
    await sendCmd('DOM.setFileInputFiles', {
      nodeId: q.nodeId,
      files,
    });
    return {
      success: true,
      cdp: true,
      action: 'upload',
      message: `Arquivo(s) anexado(s) via CDP: ${files.join(', ')}`,
    };
  });
}

// ============================================================================
// Unified Action Dispatcher (DOM + CDP + stop-before-submit guardrails)
// ============================================================================

async function executeBrowserActionOnTab(tabId, stepAction, approved = false) {
  let tab = null;
  if (tabId) {
    try { tab = await chrome.tabs.get(tabId); } catch {}
  }
  if (!tab) {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    tab = active;
  }
  if (!tab || !tab.id) {
    return { success: false, message: 'No tab found to run the action.' };
  }

  const rawAct = String(stepAction?.action || stepAction?.type || '').toLowerCase();

  // Navigation action
  if (rawAct === 'navigate' || rawAct === 'open_url' || rawAct === 'goto') {
    const targetUrl = String(stepAction.url || stepAction.text || '').trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return { success: false, message: `Invalid URL: ${targetUrl}` };
    }
    if (isBlockedUrl(targetUrl)) {
      return {
        success: false,
        blocked: true,
        message: `Protected domain (${targetUrl}): mindgrift does not act on banking or government sites.`,
      };
    }
    await chrome.tabs.update(tab.id, { url: targetUrl });
    return { success: true, action: 'navigate', message: `Navigated to ${targetUrl}` };
  }

  if (isBlockedUrl(tab.url)) {
    return {
      success: false,
      blocked: true,
      message: `Protected domain (${new URL(tab.url).hostname}): mindgrift never acts on banking or government sites.`,
    };
  }

  await ensureContentScript(tab.id, tab.url);

  if (rawAct === 'scroll_and_extract') {
    return new Promise((resolve) => {
      chrome.tabs.sendMessage(tab.id, { action: 'scroll_and_extract', scrolls: stepAction.scrolls || 3 }, (resp) => {
        if (chrome.runtime.lastError || !resp) {
          resolve({ success: false, message: chrome.runtime.lastError?.message || 'Error scrolling page' });
        } else {
          resolve(resp);
        }
      });
    });
  }

  // Direct coordinate click via CDP if no ref/text given
  if (rawAct === 'click_coords' && typeof stepAction.x === 'number' && typeof stepAction.y === 'number') {
    try {
      return await cdpClick(tab.id, stepAction.x, stepAction.y);
    } catch (e) {
      return { success: false, message: `CDP click_coords failed: ${e.message}` };
    }
  }

  // Ask content.js to resolve element, check sensitive/high-risk guards, and perform DOM action
  const domRes = await new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id, { action: 'act', stepAction, approved }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        resolve({ success: false, message: chrome.runtime.lastError?.message || 'No response from content script' });
      } else {
        resolve(resp);
      }
    });
  });

  if (domRes.blocked || domRes.needs_approval) {
    return domRes;
  }

  // If action is file upload, execute DOM.setFileInputFiles via CDP
  if (domRes.needs_cdp_upload || rawAct === 'upload') {
    const paths = stepAction.paths || stepAction.files || (stepAction.path ? [stepAction.path] : []);
    if (!paths.length) {
      return { success: false, message: 'No file path given for upload.' };
    }
    try {
      return await cdpUploadFile(tab.id, domRes.selector, paths);
    } catch (e) {
      return { success: false, message: `CDP upload error: ${e.message}` };
    }
  }

  // Optionally upgrade click to native CDP click when useCdp is requested
  if (domRes.success && stepAction.useCdp && typeof domRes.x === 'number' && typeof domRes.y === 'number') {
    try {
      if (rawAct === 'click') {
        await cdpClick(tab.id, domRes.x, domRes.y);
      } else if ((rawAct === 'set_text' || rawAct === 'type') && stepAction.text) {
        await cdpClick(tab.id, domRes.x, domRes.y);
        await cdpInsertText(tab.id, stepAction.text);
      }
    } catch {
      // DOM action already succeeded, so ignore CDP fallback error
    }
  }

  return domRes;
}

// ============================================================================
// Native Host Bridge (supports both Chat + Multi-step Browser Plan Execution + MCP)
// ============================================================================

function callNativeHostOnce(payload) {
  return new Promise((resolve) => {
    let settled = false;
    const port = chrome.runtime.connectNative('com.jarvis.host');

    port.onMessage.addListener((response) => {
      if (!settled) {
        settled = true;
        resolve(response);
      }
    });

    port.onDisconnect.addListener(() => {
      if (!settled) {
        settled = true;
        const err = chrome.runtime.lastError?.message || 'Native host disconnected';
        resolve({
          error: true,
          text: `Error: ${err}. Run ./install.sh from the mindgrift folder to register the native host.`,
        });
      }
    });

    port.postMessage(payload);
  });
}

// Handle messages from SidePanel / Content Script
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (!request || !request.action) return false;

  if (request.action === 'get_tab_context') {
    getTabContext(request.tabId).then(sendResponse);
    return true;
  }

  if (request.action === 'execute_browser_action') {
    executeBrowserActionOnTab(request.tabId, request.stepAction, Boolean(request.approved)).then(sendResponse);
    return true;
  }

  if (request.action === 'screenshot') {
    chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 80 }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        sendResponse({ error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ dataUrl });
      }
    });
    return true;
  }

  if (request.action === 'chat') {
    (async () => {
      const tabId = request.context?.tabId || null;
      let settled = false;

      const port = chrome.runtime.connectNative('com.jarvis.host');

      port.onDisconnect.addListener(() => {
        if (!settled) {
          settled = true;
          const err = chrome.runtime.lastError?.message || 'Native host disconnected';
          sendResponse({
            error: true,
            text: `Error: ${err}. Check that the native host is installed (run ./install.sh) and that jarvis-host.py is executable.`,
            steps: [],
          });
        }
      });

      port.onMessage.addListener(async (msg) => {
        if (!msg) return;

        // Turn progress broadcast to sidepanel
        if (msg.type === 'turn_progress') {
          try { chrome.runtime.sendMessage({ action: 'turn_progress', turn: msg.turn, max: msg.max_turns }); } catch {}
          return;
        }

        // Step execution requested by Python Bedrock loop
        if (msg.type === 'execute_step') {
          // Notify sidepanel about live progress
          try {
            chrome.runtime.sendMessage({
              action: 'agent_step_progress',
              step: {
                id: msg.step_id,
                title: msg.title,
                action: msg.action,
                status: 'running',
              },
            });
          } catch {}

          if (msg.needs_approval) {
            if (tabId) {
              chrome.tabs.sendMessage(
                tabId,
                { action: 'highlight', target: msg.action, label: `🛡️ ${msg.title || 'Confirm'}`, highRisk: true },
                () => void chrome.runtime.lastError
              );
            }
            port.postMessage({
              type: 'step_result',
              step_id: msg.step_id,
              success: false,
              needs_approval: true,
              result: 'Waiting for manual confirmation in the side panel.',
              context: await getTabContext(tabId),
            });
            return;
          }

          const execRes = await executeBrowserActionOnTab(tabId, msg.action, false);

          // Wait for DOM / animations / network to settle
          await new Promise((r) => setTimeout(r, 450));

          const freshCtx = await getTabContext(tabId);

          port.postMessage({
            type: 'step_result',
            step_id: msg.step_id,
            success: Boolean(execRes.success),
            result: execRes.message || (execRes.success ? 'Action executed' : 'Action failed'),
            blocked: Boolean(execRes.blocked),
            needs_approval: Boolean(execRes.needs_approval),
            context: {
              title: freshCtx.title || '',
              url: freshCtx.url || '',
              a11yTree: freshCtx.a11yTree || '',
              fullText: (freshCtx.fullText || '').slice(0, 6000),
            },
          });
          return;
        }

        // Final completion from Python Bedrock loop
        if (msg.type === 'agent_done' || msg.text || msg.error) {
          if (!settled) {
            settled = true;
            sendResponse({
              text: msg.text || (msg.error ? `Error: ${msg.error}` : 'Done.'),
              steps: Array.isArray(msg.steps) ? msg.steps : [],
              error: msg.error || false,
              paused: msg.paused || false,
              original_goal: msg.original_goal || null,
            });
            try { port.disconnect(); } catch {}
          }
        }
      });

      // Send initial task to Python host
      port.postMessage({
        action: 'chat',
        interactive: true,
        message: request.message,
        context: request.context,
      });
    })();
    return true;
  }

  return false;
});
