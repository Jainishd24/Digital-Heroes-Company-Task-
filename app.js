(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const input = $('input');
  const outputCode = $('outputCode');
  const lineNumbers = $('lineNumbers');
  const statusBar = $('statusBar');
  const statusMessage = $('statusMessage');
  const stats = $('stats');
  const statSize = $('statSize');
  const statKeys = $('statKeys');
  const statDepth = $('statDepth');
  const toast = $('toast');
  const dropOverlay = $('dropOverlay');

  const STORAGE_KEY = 'json-pretty-input';
  const THEME_KEY = 'json-pretty-theme';

  let toastTimer = null;

  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.add('toast--visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('toast--visible');
      setTimeout(() => { toast.hidden = true; }, 250);
    }, 2200);
  }

  function setStatus(type, message) {
    statusBar.classList.remove('status-bar--success', 'status-bar--error');
    if (type) statusBar.classList.add(`status-bar--${type}`);
    statusMessage.textContent = message;
  }

  function getIndent() {
    const val = $('indentSelect').value;
    if (val === 'tab') return '\t';
    return Number(val);
  }

  function sortKeys(obj) {
    if (Array.isArray(obj)) return obj.map(sortKeys);
    if (obj !== null && typeof obj === 'object') {
      return Object.keys(obj).sort().reduce((acc, key) => {
        acc[key] = sortKeys(obj[key]);
        return acc;
      }, {});
    }
    return obj;
  }

  function countKeys(obj) {
    if (obj === null || typeof obj !== 'object') return 0;
    let count = Object.keys(obj).length;
    for (const v of Object.values(obj)) {
      if (v !== null && typeof v === 'object') count += countKeys(v);
    }
    return count;
  }

  function maxDepth(obj, d = 0) {
    if (obj === null || typeof obj !== 'object') return d;
    if (Array.isArray(obj) && obj.length === 0) return d + 1;
    if (!Array.isArray(obj) && Object.keys(obj).length === 0) return d + 1;
    return Math.max(...Object.values(obj).map((v) => maxDepth(v, d + 1)), d + 1);
  }

  function formatBytes(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function updateStats(text, parsed) {
    const bytes = new TextEncoder().encode(text).length;
    statSize.textContent = formatBytes(bytes);
    statKeys.textContent = `${countKeys(parsed)} keys`;
    statDepth.textContent = `depth ${maxDepth(parsed)}`;
    stats.hidden = false;
  }

  function parseJson(text) {
    if (!text.trim()) throw new Error('Input is empty');
    return JSON.parse(text);
  }

  function formatError(err, text) {
    const msg = err.message || String(err);
    const posMatch = msg.match(/position\s+(\d+)/i);
    if (posMatch) {
      const pos = Number(posMatch[1]);
      const before = text.slice(0, pos);
      const line = before.split('\n').length;
      const col = before.length - before.lastIndexOf('\n');
      return `Invalid JSON at line ${line}, column ${col}: ${msg.replace(/in JSON at position \d+/i, '').trim()}`;
    }
    return `Invalid JSON: ${msg}`;
  }

  function highlightJson(json) {
    const escaped = json
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    return escaped.replace(
      /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (match, str, colon, bool, nil, num) => {
        if (str !== undefined) {
          return colon
            ? `<span class="json-key">${str}</span><span class="json-punct">${colon}</span>`
            : `<span class="json-string">${str}</span>`;
        }
        if (bool) return `<span class="json-bool">${bool}</span>`;
        if (nil) return `<span class="json-null">${nil}</span>`;
        if (num) return `<span class="json-number">${num}</span>`;
        return match;
      }
    );
  }

  function process(mode) {
    const text = input.value;
    if (!text.trim()) {
      outputCode.innerHTML = '';
      stats.hidden = true;
      setStatus(null, 'Paste JSON or drop a .json file to get started');
      return null;
    }

    try {
      let parsed = parseJson(text);
      if ($('sortKeysCheck').checked) parsed = sortKeys(parsed);

      let result;
      if (mode === 'minify') {
        result = JSON.stringify(parsed);
      } else {
        result = JSON.stringify(parsed, null, getIndent());
      }

      outputCode.innerHTML = highlightJson(result);
      updateStats(result, parsed);
      setStatus('success', mode === 'validate' ? 'Valid JSON' : mode === 'minify' ? 'Minified successfully' : 'Formatted successfully');
      localStorage.setItem(STORAGE_KEY, input.value);
      return result;
    } catch (err) {
      outputCode.innerHTML = '';
      stats.hidden = true;
      setStatus('error', formatError(err, text));
      return null;
    }
  }

  function updateLineNumbers() {
    const lines = input.value.split('\n').length;
    lineNumbers.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
  }

  function syncScroll() {
    lineNumbers.scrollTop = input.scrollTop;
  }

  // Event listeners
  $('formatBtn').addEventListener('click', () => {
    const result = process('format');
    if (result) input.value = result;
    updateLineNumbers();
  });

  $('minifyBtn').addEventListener('click', () => process('minify'));
  $('validateBtn').addEventListener('click', () => process('validate'));

  $('copyBtn').addEventListener('click', async () => {
    const result = process('format') || outputCode.textContent;
    if (!result) {
      showToast('Nothing to copy');
      return;
    }
    try {
      await navigator.clipboard.writeText(result);
      showToast('Copied to clipboard');
    } catch {
      showToast('Copy failed — check browser permissions');
    }
  });

  $('pasteBtn').addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      input.value = text;
      updateLineNumbers();
      process('format');
      showToast('Pasted from clipboard');
    } catch {
      showToast('Paste failed — check browser permissions');
    }
  });

  $('clearBtn').addEventListener('click', () => {
    input.value = '';
    outputCode.innerHTML = '';
    stats.hidden = true;
    setStatus(null, 'Paste JSON or drop a .json file to get started');
    updateLineNumbers();
    localStorage.removeItem(STORAGE_KEY);
  });

  $('fileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      input.value = ev.target.result;
      updateLineNumbers();
      process('format');
      showToast(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  $('indentSelect').addEventListener('change', () => {
    if (input.value.trim()) process('format');
  });

  $('sortKeysCheck').addEventListener('change', () => {
    if (input.value.trim()) process('format');
  });

  input.addEventListener('input', () => {
    updateLineNumbers();
    localStorage.setItem(STORAGE_KEY, input.value);
  });

  input.addEventListener('scroll', syncScroll);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const tab = getIndent() === '\t' ? '\t' : '  ';
      input.value = input.value.slice(0, start) + tab + input.value.slice(end);
      input.selectionStart = input.selectionEnd = start + tab.length;
      updateLineNumbers();
    }
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      $('formatBtn').click();
    }
    if (e.ctrlKey && e.shiftKey && e.key === 'C') {
      e.preventDefault();
      $('copyBtn').click();
    }
  });

  // Drag and drop
  let dragCounter = 0;

  document.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    dropOverlay.hidden = false;
  });

  document.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      dropOverlay.hidden = true;
    }
  });

  document.addEventListener('dragover', (e) => e.preventDefault());

  document.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropOverlay.hidden = true;
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      input.value = ev.target.result;
      updateLineNumbers();
      process('format');
      showToast(`Loaded ${file.name}`);
    };
    reader.readAsText(file);
  });

  // Theme
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }

  $('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Init
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (savedTheme) {
    applyTheme(savedTheme);
  } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    applyTheme('dark');
  }

  const savedInput = localStorage.getItem(STORAGE_KEY);
  if (savedInput) {
    input.value = savedInput;
    updateLineNumbers();
    process('format');
  } else {
    updateLineNumbers();
  }
})();
