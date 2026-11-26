// mindgrift — Content Script
// Provides:
// 1. Semantic Accessibility & Interactive Element Snapshot ([ref=e1], [ref=e2]...)
// 2. Low-overhead DOM Action Executor (click, type/set_text, select, scroll, press, hover) with visual highlight
// 3. Fallback in-page sidebar if sidePanel API is unavailable

(() => {
  if (window.__mindgriftContentLoaded) {
    // Clean up any stale in-page sidebar from an extension reload
    const existing = document.getElementById('jarvis-sidebar');
    if (existing) existing.remove();
  }
  window.__mindgriftContentLoaded = true;

  const HIGH_RISK_RE = /\b(submit|enviar|pagar|pay|buy|comprar|checkout|confirmar|confirm|delete|excluir|apagar|transfer|transferir|assinar|subscribe)\b/i;
  const SENSITIVE_FIELD_RE = /\b(password|senha|cvv|cvc|card.?number|numero.?cartao|otp|2fa|codigo.?verificacao|pin|token)\b/i;

  // Map of ref -> DOM Element for the latest snapshot
  const refMap = new Map();

  function isElementVisible(el) {
    if (!el || !(el instanceof Element)) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    return true;
  }

  function getElementLabel(el) {
    const aria = el.getAttribute('aria-label') || el.getAttribute('title') || '';
    if (aria.trim()) return aria.trim();

    if (el.id) {
      try {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl && lbl.innerText.trim()) return lbl.innerText.trim();
      } catch {}
    }

    const parentLabel = el.closest('label');
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true);
      clone.querySelectorAll('input,select,textarea,button').forEach((n) => n.remove());
      const t = (clone.textContent || '').trim();
      if (t) return t;
    }

    const placeholder = el.getAttribute('placeholder') || '';
    if (placeholder.trim()) return placeholder.trim();

    const text = (el.innerText || el.textContent || el.value || '').replace(/\s+/g, ' ').trim();
    if (text) return text.slice(0, 80);

    const name = el.getAttribute('name') || el.id || '';
    return name.trim();
  }

  function isSensitiveElement(el, label) {
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (type === 'password') return true;
    const autocomplete = (el.getAttribute('autocomplete') || '').toLowerCase();
    if (autocomplete.includes('cc-') || autocomplete.includes('password') || autocomplete === 'one-time-code') {
      return true;
    }
    const combined = `${label} ${el.name || ''} ${el.id || ''} ${el.placeholder || ''}`;
    return SENSITIVE_FIELD_RE.test(combined);
  }

  function isHighRiskElement(el, label) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const role = (el.getAttribute('role') || '').toLowerCase();
    const isBtn = tag === 'button' || type === 'submit' || role === 'button' || (tag === 'a' && el.className.toString().toLowerCase().includes('btn'));
    if (!isBtn && type !== 'submit') return false;
    const combined = `${label} ${el.value || ''} ${el.id || ''} ${el.name || ''}`;
    return type === 'submit' || HIGH_RISK_RE.test(combined);
  }

  const CONTENT_SCRIPT_VERSION = 3;

  /**
   * Builds a compact semantic snapshot of interactive elements on the page.
   * Assigns data-mg-ref="e1", "e2", ... to each element.
   * Prioritizes active dialogs, modals, dropdowns, and autocomplete options so they never get crowded out!
   */
  function buildSemanticSnapshot(maxElements = 150) {
    refMap.clear();
    document.querySelectorAll('[data-mg-ref]').forEach((el) => el.removeAttribute('data-mg-ref'));

    const selector = [
      'input:not([type="hidden"])',
      'textarea',
      'select',
      'button',
      'a[href]',
      '[role="button"]',
      '[role="link"]',
      '[role="checkbox"]',
      '[role="combobox"]',
      '[role="option"]',
      '[role="listbox"]',
      '[role="menuitem"]',
      '[role="tab"]',
      '[role="radio"]',
      '[role="switch"]',
      '[contenteditable="true"]',
      'option',
      'summary',
      'tp-yt-paper-radio-button',
      'ytcp-radio-button',
      'tp-yt-paper-button',
      'ytcp-button',
    ].join(',');

    const rawCandidates = Array.from(document.querySelectorAll(selector));

    // Prioritization: active dialogs, listboxes, menus, and option items must come FIRST
    // so open autocompletes/calendars are immediately visible at the top of the A11y tree!
    const prioritized = [];
    const regular = [];

    for (const el of rawCandidates) {
      if (el.closest('#jarvis-sidebar') || el.closest('.mg-highlight-overlay')) continue;
      if (!isElementVisible(el)) continue;

      const isPopup =
        el.closest('[role="dialog"]') ||
        el.closest('tp-yt-paper-dialog') ||
        el.closest('ytcp-dialog') ||
        el.closest('[role="listbox"]') ||
        el.closest('[role="menu"]') ||
        el.closest('[aria-modal="true"]') ||
        el.closest('.modal') ||
        el.getAttribute('role') === 'option' ||
        el.getAttribute('role') === 'radio' ||
        el.tagName.toLowerCase().includes('radio') ||
        el.tagName.toLowerCase() === 'option';

      if (isPopup) {
        prioritized.push(el);
      } else {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < -200 || rect.top > window.innerHeight * 3) continue;
        regular.push(el);
      }
    }

    const candidates = [...prioritized, ...regular];
    const elements = [];
    const lines = [];
    let idx = 1;

    for (const el of candidates) {
      if (idx > maxElements) break;
      if (el.closest('#jarvis-sidebar') || el.closest('.mg-highlight-overlay')) continue;
      if (!isElementVisible(el)) continue;

      const rect = el.getBoundingClientRect();
      // Prioritize elements near or within the viewport or main document flow
      if (rect.bottom < -200 || rect.top > window.innerHeight * 3) continue;

      const ref = `e${idx++}`;
      el.setAttribute('data-mg-ref', ref);
      refMap.set(ref, el);

      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute('type') || tag).toLowerCase();
      const role = (el.getAttribute('role') || '').toLowerCase();
      const label = getElementLabel(el).replace(/\s+/g, ' ').slice(0, 75);
      const sensitive = isSensitiveElement(el, label);
      const highRisk = isHighRiskElement(el, label);
      const isRadio = role === 'radio' || type === 'radio' || tag.includes('radio');
      const isCheckbox = role === 'checkbox' || type === 'checkbox' || tag.includes('checkbox');
      const isDisabled = Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('disabled'));

      let val = '';
      if (!sensitive) {
        if (tag === 'select') {
          const opt = el.options && el.options[el.selectedIndex];
          val = opt ? opt.text : el.value || '';
        } else if (isRadio || isCheckbox) {
          const isChecked = Boolean(el.checked || el.getAttribute('aria-checked') === 'true' || el.classList.contains('checked'));
          val = isChecked ? 'checked' : 'unchecked';
        } else if ('value' in el && typeof el.value === 'string') {
          val = el.value.slice(0, 50);
        }
      } else {
        val = '[PROTECTED]';
      }

      let options = [];
      if (tag === 'select' && el.options) {
        options = Array.from(el.options)
          .slice(0, 8)
          .map((o) => o.text.trim() || o.value)
          .filter(Boolean);
      }

      const cx = Math.round(rect.left + rect.width / 2);
      const cy = Math.round(rect.top + rect.height / 2);

      const item = {
        ref,
        tag,
        type,
        role,
        label,
        name: el.getAttribute('name') || '',
        id: el.id || '',
        value: val,
        options,
        sensitive,
        highRisk,
        disabled: isDisabled,
        x: cx,
        y: cy,
        rect: {
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      };
      elements.push(item);

      let kind = tag;
      if (isRadio) kind = 'radio';
      else if (isCheckbox) kind = 'checkbox';
      else if (tag === 'input') kind = `input(${type})`;

      let line = `[${ref}] ${kind}`;
      if (label) line += ` "${label}"`;
      if (el.name) line += ` name=${el.name}`;
      if (val) line += ` val="${val}"`;
      if (options.length) line += ` opts=[${options.join('|')}]`;
      if (isDisabled) line += ` [disabled]`;
      if (sensitive) line += ` [SENSITIVE_BLOCKED]`;
      else if (highRisk) line += ` [HIGH_RISK_SUBMIT]`;
      lines.push(line);
    }

    return {
      url: window.location.href,
      title: document.title,
      elements,
      a11yTree: lines.join('\n'),
    };
  }

  function showVisualHighlight(el, labelText, highRisk = false, durationMs = 1100) {
    if (!el) return;
    try {
      const rect = el.getBoundingClientRect();
      const overlay = document.createElement('div');
      overlay.className = `mg-highlight-overlay${highRisk ? ' mg-high-risk' : ''}`;
      overlay.style.left = `${Math.max(0, rect.left - 3)}px`;
      overlay.style.top = `${Math.max(0, rect.top - 3)}px`;
      overlay.style.width = `${rect.width + 6}px`;
      overlay.style.height = `${rect.height + 6}px`;

      const lbl = document.createElement('div');
      lbl.className = 'mg-highlight-label';
      lbl.textContent = labelText || 'mindgrift';
      overlay.appendChild(lbl);

      document.body.appendChild(overlay);
      setTimeout(() => overlay.remove(), durationMs);
    } catch {}
  }

  function resolveTargetElement(actionObj) {
    if (!actionObj) return null;
    const ref = String(actionObj.ref || actionObj.locator || '').replace(/^aria-ref=/, '').trim();
    if (ref) {
      if (refMap.has(ref)) {
        const cached = refMap.get(ref);
        if (document.contains(cached)) return cached;
      }
      const byAttr = document.querySelector(`[data-mg-ref="${CSS.escape(ref)}"]`);
      if (byAttr) return byAttr;
    }

    if (actionObj.selector) {
      try {
        const bySel = document.querySelector(actionObj.selector);
        if (bySel) return bySel;
      } catch {}
    }

    if (actionObj.id) {
      const byId = document.getElementById(actionObj.id) || document.querySelector(`[name="${CSS.escape(actionObj.id)}"]`);
      if (byId) return byId;
    }

    if (actionObj.text || actionObj.label) {
      const needle = String(actionObj.text || actionObj.label).toLowerCase().trim();
      const snap = buildSemanticSnapshot(100);
      const found = snap.elements.find(
        (e) =>
          (e.label && e.label.toLowerCase().includes(needle)) ||
          (e.name && e.name.toLowerCase() === needle) ||
          (e.id && e.id.toLowerCase() === needle)
      );
      if (found) {
        return document.querySelector(`[data-mg-ref="${CSS.escape(found.ref)}"]`);
      }
    }

    return null;
  }

  /**
   * Executes a DOM action on the resolved target element, returning coordinates so
   * background.js can also dispatch low-level CDP events if needed.
   */
  function executeDomAction(actionObj, approved = false) {
    const act = String(actionObj.action || actionObj.type || '').toLowerCase();

    if (act === 'scroll') {
      const dir = String(actionObj.direction || 'down').toLowerCase();
      const deltaY = Number(actionObj.deltaY) || (dir === 'up' || dir === 'backward' ? -500 : 500);
      window.scrollBy({ top: deltaY, behavior: 'smooth' });
      return { success: true, action: 'scroll', message: `Rolagem (${dir}) executada` };
    }

    const el = resolveTargetElement(actionObj);
    if (!el) {
      return {
        success: false,
        action: act,
        message: `Element not found (${actionObj.ref || actionObj.selector || actionObj.text || actionObj.id || '?'})`,
      };
    }

    el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
    const rect = el.getBoundingClientRect();
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height / 2);
    const label = getElementLabel(el);

    if (isSensitiveElement(el, label)) {
      showVisualHighlight(el, '⛔ BLOCKED (PASSWORD/CARD)', true, 2000);
      return {
        success: false,
        blocked: true,
        action: act,
        message: `Protected field ("${label}"): mindgrift never fills passwords, codes or card numbers.`,
      };
    }

    if ((act === 'click' || act === 'press') && isHighRiskElement(el, label) && !approved) {
      showVisualHighlight(el, `🛡️ APPROVAL: ${label.slice(0, 22)}`, true, 3500);
      return {
        success: false,
        needs_approval: true,
        action: act,
        x: cx,
        y: cy,
        summary: `Click final button "${label}" on ${window.location.hostname}`,
        message: `Waiting for your confirmation to click "${label}".`,
      };
    }

    showVisualHighlight(el, `⚡ ${act.toUpperCase()}: ${actionObj.ref || label.slice(0, 18)}`, false, 1000);

    if ((act === 'click' || act === 'click_coords' || act === 'double_click' || act === 'triple_click' || act === 'press') &&
        (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('disabled'))) {
      showVisualHighlight(el, `⚠️ DESABILITADO: ${label.slice(0, 18)}`, true, 1800);
      return {
        success: false,
        action: act,
        message: `Element "${label || actionObj.ref}" is disabled and cannot be clicked. Check whether another option must be selected first, or wait for the page to update.`,
      };
    }

    if (act === 'click' || act === 'click_coords' || act === 'double_click' || act === 'triple_click') {
      el.focus();
      el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
      el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
      el.click();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      try {
        el.dispatchEvent(new CustomEvent('tap', { bubbles: true }));
      } catch {}
      if (act === 'double_click') {
        el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
      }
      if (act === 'triple_click') {
        if ('select' in el && typeof el.select === 'function') {
          el.select();
        }
      }
      return {
        success: true,
        action: act,
        x: cx,
        y: cy,
        tag: el.tagName.toLowerCase(),
        message: `Clicked (${act}) on "${label || actionObj.ref}"`,
      };
    }

    if (act === 'clear') {
      el.focus();
      const proto =
        el instanceof HTMLTextAreaElement
          ? window.HTMLTextAreaElement.prototype
          : el instanceof HTMLInputElement
          ? window.HTMLInputElement.prototype
          : null;
      const nativeSetter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
      if (nativeSetter) {
        nativeSetter.call(el, '');
      } else if (el.isContentEditable) {
        el.textContent = '';
      } else {
        el.value = '';
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return {
        success: true,
        action: 'clear',
        x: cx,
        y: cy,
        message: `Campo "${label || actionObj.ref}" limpo.`,
      };
    }

    if (act === 'set_text' || act === 'type' || act === 'fill') {
      const text = String(actionObj.text ?? actionObj.value ?? '');
      el.focus();

      // Use native HTMLInputElement/HTMLTextAreaElement setter so React/Vue/Next.js state updates
      const proto =
        el instanceof HTMLTextAreaElement
          ? window.HTMLTextAreaElement.prototype
          : el instanceof HTMLInputElement
          ? window.HTMLInputElement.prototype
          : null;
      const nativeSetter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;

      if (nativeSetter) {
        nativeSetter.call(el, text);
      } else if (el.isContentEditable) {
        el.textContent = text;
      } else {
        el.value = text;
      }

      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return {
        success: true,
        action: 'set_text',
        x: cx,
        y: cy,
        message: `Filled "${label || actionObj.ref}" with "${text.slice(0, 40)}"`,
      };
    }

    if (act === 'select') {
      const desired = String(actionObj.value ?? actionObj.text ?? '').toLowerCase().trim();
      if (el.tagName.toLowerCase() === 'select' && el.options) {
        let matched = false;
        for (const opt of Array.from(el.options)) {
          if (opt.value.toLowerCase() === desired || opt.text.toLowerCase().includes(desired)) {
            el.value = opt.value;
            matched = true;
            break;
          }
        }
        if (!matched) {
          return { success: false, action: 'select', message: `Option "${desired}" not found in "${label}"` };
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return { success: true, action: 'select', x: cx, y: cy, message: `Selected "${desired}" in "${label}"` };
      }
      return { success: false, action: 'select', message: `Element "${label}" is not a <select>` };
    }

    if (act === 'hover') {
      el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: cx, clientY: cy }));
      el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: cx, clientY: cy }));
      return { success: true, action: 'hover', x: cx, y: cy, message: `Hover em "${label}"` };
    }

    if (act === 'press') {
      const key = String(actionObj.key || actionObj.text || 'Enter');
      el.focus();
      const codeMap = {
        'Enter': 13,
        'Tab': 9,
        'Escape': 27,
        'ArrowDown': 40,
        'ArrowUp': 38,
        'ArrowLeft': 37,
        'ArrowRight': 39,
        'Backspace': 8,
        'Space': 32,
      };
      const keyCode = codeMap[key] || 0;
      const evInit = { key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true };
      el.dispatchEvent(new KeyboardEvent('keydown', evInit));
      el.dispatchEvent(new KeyboardEvent('keypress', evInit));
      el.dispatchEvent(new KeyboardEvent('keyup', evInit));
      return { success: true, action: 'press', x: cx, y: cy, key, message: `Tecla ${key} enviada para "${label}"` };
    }

    if (act === 'upload') {
      return {
        success: true,
        needs_cdp_upload: true,
        action: 'upload',
        ref: el.getAttribute('data-mg-ref'),
        selector: el.id ? `#${CSS.escape(el.id)}` : `[data-mg-ref="${el.getAttribute('data-mg-ref')}"]`,
        x: cx,
        y: cy,
        message: `Alvo de upload localizado para "${label}"`,
      };
    }

    return { success: false, action: act, message: `Unknown DOM action: ${act}` };
  }

  function extractStructuredFeed(maxItems = 20) {
    const selectors = [
      '[role="article"]',
      'article',
      '[data-ad-preview="message"]',
      '[data-testid="tweetText"]',
      '.feed-shared-update-v2',
      'main p, main h1, main h2, main h3',
    ];
    const items = [];
    const seen = new Set();
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (items.length >= maxItems) break;
        if (!isElementVisible(node)) continue;
        const text = (node.innerText || '').replace(/\s+/g, ' ').trim();
        if (text.length < 35) continue;
        const key = text.slice(0, 80);
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(`• ${text.slice(0, 420)}`);
      }
      if (items.length >= 10) break;
    }
    return items.join('\n');
  }

  // Listen for messages from background.js / sidepanel.js
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.action) return false;

    if (msg.action === 'ping_check') {
      sendResponse({ ok: true, version: CONTENT_SCRIPT_VERSION });
      return true;
    }

    if (msg.action === 'snapshot' || msg.action === 'get_page_context') {
      const snap = buildSemanticSnapshot(msg.maxElements || 80);
      const selection = (window.getSelection()?.toString() || '').trim();
      const feedPosts = extractStructuredFeed(20);
      const rawBody = (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 15000);
      const fullText = feedPosts ? `[VISIBLE FEED / POSTS]:\n${feedPosts}\n\n[PAGE TEXT]:\n${rawBody}` : rawBody;
      sendResponse({
        url: snap.url,
        title: snap.title,
        selection,
        fullText: fullText.slice(0, 16000),
        a11yTree: snap.a11yTree,
        elements: snap.elements,
      });
      return true;
    }

    if (msg.action === 'scroll_and_extract') {
      (async () => {
        const scrolls = Math.min(Number(msg.scrolls) || 3, 6);
        const collected = [];
        const seen = new Set();
        for (let i = 0; i < scrolls; i++) {
          const feed = extractStructuredFeed(25);
          for (const line of feed.split('\n')) {
            if (line && !seen.has(line.slice(0, 80))) {
              seen.add(line.slice(0, 80));
              collected.push(line);
            }
          }
          window.scrollBy({ top: Math.round(window.innerHeight * 0.85), behavior: 'smooth' });
          await new Promise((r) => setTimeout(r, 650));
        }
        const snap = buildSemanticSnapshot(80);
        const rawBody = (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 15000);
        sendResponse({
          success: true,
          url: snap.url,
          title: snap.title,
          feedText: collected.join('\n').slice(0, 15000),
          fullText: rawBody,
          a11yTree: snap.a11yTree,
          elements: snap.elements,
          message: `Rolou ${scrolls}x e extraiu ${collected.length} itens do feed`,
        });
      })();
      return true;
    }

    if (msg.action === 'act') {
      const result = executeDomAction(msg.stepAction || msg, Boolean(msg.approved));
      sendResponse(result);
      return true;
    }

    if (msg.action === 'highlight') {
      const el = resolveTargetElement(msg.target || msg);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showVisualHighlight(el, msg.label || '🛡️ Confira aqui', Boolean(msg.highRisk), msg.durationMs || 3000);
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false });
      }
      return true;
    }

    return false;
  });
})();
