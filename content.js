(() => {
  let lastFocusedElement = null;

  function isTextEditable(el) {
    if (!el) return false;

    if (el.isContentEditable) return true;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.tagName === 'INPUT') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      return [
        'text', 'search', 'url', 'tel', 'email', 'password', 'number'
      ].includes(type);
    }
    return false;
  }

  // Track focus changes
  document.addEventListener('focusin', (e) => {
    const target = e.target;
    if (isTextEditable(target)) {
      lastFocusedElement = target;
    }
  }, true);

  // Also update on click (covers some custom inputs)
  document.addEventListener('mousedown', (e) => {
    const target = e.target;
    if (isTextEditable(target)) {
      lastFocusedElement = target;
    }
  }, true);

  function insertTextAtCursor(el, text) {
    if (!el) return false;
    if (el.isContentEditable) {
      // Use execCommand as a fallback for contentEditable
      const selection = window.getSelection();
      if (!selection) return false;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
      return true;
    }
    if (typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const value = el.value;
      el.value = value.slice(0, start) + text + value.slice(end);
      const newPos = start + text.length;
      el.selectionStart = el.selectionEnd = newPos;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    // Fallback: append
    if ('value' in el) {
      el.value += text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'INSERT_TEXT') {
      const text = msg.text || '';
      // Try currently focused first, else last tracked
      const active = document.activeElement;

      const target = isTextEditable(active) ? active : lastFocusedElement;
      let ok = insertTextAtCursor(target, text);
      if (!ok && target) {
        try {
          target.focus();
          ok = insertTextAtCursor(target, text);
        } catch { }
      }
      sendResponse({ ok, targetTag: target ? target.tagName : null });
      return true;
    }
  });
})();

