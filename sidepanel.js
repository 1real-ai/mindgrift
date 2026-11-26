// mindgrift — SidePanel Controller

let pendingApprovalAction = null;
let pendingApprovalTabId = null;
let pendingContinuationGoal = null;

const messagesEl = document.getElementById('jarvis-messages');
const inputEl = document.getElementById('jarvis-input');
const sendBtn = document.getElementById('jarvis-send');
const contextTextEl = document.getElementById('jarvis-context-text');
const approvalBanner = document.getElementById('jarvis-approval-banner');
const approvalSummaryEl = document.getElementById('jarvis-approval-summary');
const turnBar = document.getElementById('jarvis-turn-bar');
const turnCurrentEl = document.getElementById('jarvis-turn-current');
const turnMaxEl = document.getElementById('jarvis-turn-max');
const turnFillEl = document.getElementById('jarvis-turn-fill');
const continueBar = document.getElementById('jarvis-continue-bar');

function updateTurnBar(turn, max) {
  turnCurrentEl.textContent = turn + 1;
  turnMaxEl.textContent = max;
  turnFillEl.style.width = `${Math.round(((turn + 1) / max) * 100)}%`;
  turnBar.style.display = '';
}

function hideTurnBar() {
  turnBar.style.display = 'none';
  turnFillEl.style.width = '0%';
}

function showContinueBar(goal) {
  pendingContinuationGoal = goal;
  continueBar.style.display = '';
}

function hideContinueBar() {
  pendingContinuationGoal = null;
  continueBar.style.display = 'none';
}

document.getElementById('jarvis-continue-btn').addEventListener('click', () => {
  if (!pendingContinuationGoal) return;
  const goal = pendingContinuationGoal;
  hideContinueBar();
  hideTurnBar();
  inputEl.value = `[CONTINUE] ${goal}`;
  send();
});

function appendMessage(role, text, steps = null) {
  const el = document.createElement('div');
  el.className = `jarvis-message ${role}`;
  el.textContent = text;

  if (Array.isArray(steps) && steps.length > 0) {
    const list = document.createElement('div');
    list.className = 'mg-step-list';
    for (const s of steps) {
      const item = document.createElement('div');
      const st = s.status || 'done';
      item.className = `mg-step-item ${st}`;
      const icon = st === 'done' ? '✅' : st === 'awaiting_approval' ? '🛡️' : st === 'blocked' ? '⛔' : '⚡';
      item.textContent = `${icon} [${s.id || 'step'}] ${s.summary || s.title || s.action || ''} ${s.result ? '— ' + s.result : ''}`;
      list.appendChild(item);
    }
    el.appendChild(list);
  }

  messagesEl.appendChild(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return el;
}

async function getActiveTabContext() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ action: 'get_tab_context' }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        resolve({ url: '', title: 'Aba desconhecida', a11yTree: '', elements: [], fullText: '' });
      } else {
        resolve(resp);
      }
    });
  });
}

async function refreshHeaderContext() {
  const ctx = await getActiveTabContext();
  if (ctx && ctx.title) {
    const count = Array.isArray(ctx.elements) ? ctx.elements.length : 0;
    contextTextEl.textContent = `📄 ${ctx.title.slice(0, 42)} (${count} A11y nodes)`;
  }
  return ctx;
}

function showApprovalGate(step, tabId) {
  pendingApprovalAction = step;
  pendingApprovalTabId = tabId;
  approvalSummaryEl.textContent = step.summary || step.title || JSON.stringify(step.action || step);
  approvalBanner.style.display = 'block';
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function hideApprovalGate() {
  pendingApprovalAction = null;
  pendingApprovalTabId = null;
  approvalBanner.style.display = 'none';
}

document.getElementById('jarvis-approve-yes').addEventListener('click', async () => {
  if (!pendingApprovalAction) return;
  const step = pendingApprovalAction;
  const tabId = pendingApprovalTabId;
  hideApprovalGate();

  const sys = appendMessage('system', `⚡ Running approved step: ${step.summary || step.title || ''}...`);
  chrome.runtime.sendMessage(
    {
      action: 'execute_browser_action',
      tabId,
      stepAction: step.args?.action || step.action || step,
      approved: true,
    },
    (res) => {
      sys.remove();
      if (res && res.success) {
        appendMessage('assistant', `✅ Done! ${res.message || 'Action completed.'}`);
      } else {
        appendMessage('assistant', `⚠️ Could not complete: ${(res && res.message) || 'unknown error'}`);
      }
      setTimeout(refreshHeaderContext, 400);
    }
  );
});

document.getElementById('jarvis-approve-no').addEventListener('click', () => {
  hideApprovalGate();
  appendMessage('system', '❌ Action cancelled. Nothing was sent.');
});

document.getElementById('jarvis-clear-btn').addEventListener('click', () => {
  messagesEl.innerHTML = '';
  hideApprovalGate();
  appendMessage('system', '🧹 History cleared.');
});

document.getElementById('jarvis-refresh-snapshot').addEventListener('click', async () => {
  const ctx = await refreshHeaderContext();
  if (ctx.a11yTree) {
    appendMessage('system', `🌳 Snapshot A11y (${ctx.elements?.length || 0} elementos interativos):\n${ctx.a11yTree.slice(0, 1500)}`);
  } else {
    appendMessage('system', '⚠️ Could not read the A11y tree of this page (internal Chrome page or no permission).');
  }
});

document.querySelectorAll('.mg-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cmd = btn.getAttribute('data-cmd');
    if (cmd === '/snapshot') {
      document.getElementById('jarvis-refresh-snapshot').click();
      return;
    }
    inputEl.value = cmd;
    send();
  });
});

document.getElementById('jarvis-vision').addEventListener('click', async () => {
  const ctx = await refreshHeaderContext();
  const tree = ctx.a11yTree || ctx.fullText?.slice(0, 1500) || '';
  inputEl.value = `[A11Y TREE]\n${tree.slice(0, 800)}\n\n` + (inputEl.value || 'What should we do on this page?');
  inputEl.focus();
});

document.getElementById('jarvis-photo').addEventListener('click', () => {
  const sys = appendMessage('system', '📸 Capturando foto da aba...');
  chrome.runtime.sendMessage({ action: 'screenshot' }, (response) => {
    if (chrome.runtime.lastError || !response || response.error) {
      sys.textContent = `❌ Error: ${(response && response.error) || chrome.runtime.lastError?.message}`;
      return;
    }
    sys.textContent = '📸 Screenshot attached to the next message.';
    inputEl.dataset.photo = response.dataUrl;
    if (!inputEl.value) inputEl.value = 'Analise esta tela:';
    inputEl.focus();
  });
});

async function send() {
  const message = inputEl.value.trim();
  if (!message) return;

  appendMessage('user', message);
  inputEl.value = '';
  inputEl.style.height = 'auto';
  sendBtn.disabled = true;
  hideTurnBar();
  hideContinueBar();

  const photo = inputEl.dataset.photo || null;
  delete inputEl.dataset.photo;

  const sysMsg = appendMessage('system', '🧠 Inspecting the page and planning...');

  try {
    const context = await getActiveTabContext();
    context.photo = photo;

    chrome.runtime.sendMessage(
      {
        action: 'chat',
        message,
        context,
      },
      (response) => {
        sysMsg.remove();
        sendBtn.disabled = false;
        inputEl.focus();

        if (chrome.runtime.lastError) {
          appendMessage('system', `Error: ${chrome.runtime.lastError.message}`);
          return;
        }
        if (!response) {
          appendMessage('system', 'Error: no response from the native host.');
          return;
        }

        const steps = Array.isArray(response.steps) ? response.steps : [];
        appendMessage('assistant', response.text || 'Done.', steps);

        if (response.paused && response.original_goal) {
          showContinueBar(response.original_goal);
        } else {
          hideTurnBar();
          hideContinueBar();
        }

        const approvalStep = steps.find((s) => s.status === 'awaiting_approval');
        if (approvalStep) {
          showApprovalGate(approvalStep, context.tabId);
        }
        setTimeout(refreshHeaderContext, 500);
      }
    );
  } catch (err) {
    sysMsg.textContent = `Error: ${err.message}`;
    sendBtn.disabled = false;
  }
}

sendBtn.addEventListener('click', send);
inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    send();
  }
  setTimeout(() => {
    inputEl.style.height = 'auto';
    inputEl.style.height = inputEl.scrollHeight + 'px';
  }, 0);
});

// Listen for live step progress and turn progress from background.js
chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.action === 'agent_step_progress' && msg.step) {
    const sysMessages = messagesEl.querySelectorAll('.jarvis-message.system');
    const lastSys = sysMessages[sysMessages.length - 1];
    if (lastSys) {
      lastSys.textContent = `⚡ [${msg.step.id || 'passo'}] ${msg.step.title || 'Executando no Chrome'}...`;
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }
  }
  if (msg && msg.action === 'turn_progress') {
    updateTurnBar(msg.turn, msg.max);
  }
});

// Listen for tab changes to keep header context live
if (chrome.tabs && chrome.tabs.onActivated) {
  chrome.tabs.onActivated.addListener(() => setTimeout(refreshHeaderContext, 150));
}
if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((_id, changeInfo) => {
    if (changeInfo.status === 'complete') setTimeout(refreshHeaderContext, 200);
  });
}

refreshHeaderContext();
