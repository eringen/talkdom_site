(function () {
  'use strict';

  var browsers = new Map();
  var selectedClasses = ['bg-amber-400/10', 'text-amber-400'];
  function select(root, selector, current) {
    root.querySelectorAll(selector).forEach(function (button) {
      var active = button === current;
      button.setAttribute('aria-pressed', String(active));
      selectedClasses.forEach(function (cls) { button.classList.toggle(cls, active); });
      button.classList.toggle(selector === '[data-item]' ? 'text-gray-300' : 'text-gray-400', !active);
      if (selector === '[data-item]') {
        button.classList.toggle('border-l-2', active);
        button.classList.toggle('border-l-amber-400', active);
      }
    });
  }
  function status(panel, message, failed) {
    panel.replaceChildren();
    var text = document.createElement('p');
    text.className = 'p-6 text-sm text-gray-400';
    text.textContent = message;
    text.setAttribute('role', failed ? 'alert' : 'status');
    panel.appendChild(text);
    panel.setAttribute('aria-busy', String(!failed));
  }
  async function fragment(url, signal) {
    var response = await fetch(url, {signal:signal});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  }
  function cancel(state, key) {
    if (state[key]) state[key].abort();
    state[key] = null;
  }
  async function loadItem(root, button) {
    var state = browsers.get(root);
    cancel(state, 'detailRequest');
    var request = state.detailRequest = new AbortController();
    var panel = root.querySelector('[data-api-detail]');
    root.dataset.selectedItem = button.dataset.item;
    select(root, '[data-item]', button);
    status(panel, 'Loading ' + button.textContent.trim() + '…');
    try {
      var html = await fragment(button.dataset.item, request.signal);
      if (!root.isConnected || state.detailRequest !== request) return;
      panel.innerHTML = html;
      panel.setAttribute('aria-busy', 'false');
    } catch (error) {
      if (request.signal.aborted || !root.isConnected || state.detailRequest !== request) return;
      status(panel, 'Could not load this reference. Select the item again to retry.', true);
    }
  }
  async function loadCategory(root, button, preferredItem) {
    var state = browsers.get(root);
    cancel(state, 'categoryRequest');
    cancel(state, 'detailRequest');
    var request = state.categoryRequest = new AbortController();
    root.dataset.selectedCategory = button.dataset.category;
    delete root.dataset.selectedItem;
    select(root, '[data-category]', button);
    var items = root.querySelector('[data-api-items]');
    var detail = root.querySelector('[data-api-detail]');
    status(items, 'Loading ' + button.textContent.trim() + '…');
    status(detail, 'Loading reference…');
    try {
      var html = await fragment(button.dataset.category, request.signal);
      if (!root.isConnected || state.categoryRequest !== request) return;
      items.innerHTML = html;
      items.setAttribute('aria-busy', 'false');
      var buttons = Array.from(items.querySelectorAll('[data-item]'));
      var first = buttons.find(function (item) { return item.dataset.item === preferredItem; }) || buttons[0];
      if (first) await loadItem(root, first);
      else status(detail, 'No reference entries in this category.', true);
    } catch (error) {
      if (request.signal.aborted || !root.isConnected || state.categoryRequest !== request) return;
      status(items, 'Could not load this category. Select it again to retry.', true);
      status(detail, 'Select a category to load its reference.', true);
    }
  }
  function reconcile() {
    browsers.forEach(function (state, root) {
      if (root.isConnected) return;
      cancel(state, 'categoryRequest'); cancel(state, 'detailRequest');
      browsers.delete(root);
    });
    document.querySelectorAll('[data-api-browser]').forEach(function (root) {
      if (browsers.has(root)) return;
      browsers.set(root, {});
      var categories = Array.from(root.querySelectorAll('[data-category]'));
      var first = categories.find(function (button) { return button.dataset.category === root.dataset.selectedCategory; }) || categories[0];
      if (first) loadCategory(root, first, root.dataset.selectedItem);
    });
  }
  function appendEventLog(type, detail) {
    if (!detail || !detail.receiver) return;
    var receiver = String(detail.receiver);
    document.querySelectorAll('[data-event-log]').forEach(function (list) {
      var targets = (list.getAttribute('data-event-log') || '').trim().split(/\s+/);
      if (targets.indexOf(receiver) === -1) return;
      var empty = list.querySelector('[data-event-empty]');
      if (empty) empty.remove();
      var item = document.createElement('li');
      item.className = 'flex flex-wrap items-center gap-2 rounded border border-gray-800 bg-gray-950/70 px-2.5 py-1.5 font-mono text-xs';
      var badge = document.createElement('span');
      var tone = type === 'talkdom:error'
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : type === 'talkdom:start'
          ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      badge.className = 'rounded border px-1.5 py-0.5 text-[11px] ' + tone;
      badge.textContent = type;
      var meta = document.createElement('span');
      meta.className = 'text-gray-300';
      var summary = detail.receiver + (detail.selector ? ' ' + detail.selector : '');
      if (detail.reason) summary += ' (' + detail.reason + ')';
      meta.textContent = summary;
      item.appendChild(badge);
      item.appendChild(meta);
      list.insertBefore(item, list.firstChild);
      while (list.children.length > 6) list.removeChild(list.lastChild);
    });
  }
  ['talkdom:start', 'talkdom:done', 'talkdom:error'].forEach(function (name) {
    document.addEventListener(name, function (event) {
      appendEventLog(name, event.detail);
    });
  });
  document.addEventListener('click', function (event) {
    var clearLog = event.target.closest('[data-clear-log]');
    if (clearLog) {
      var target = clearLog.getAttribute('data-clear-log');
      document.querySelectorAll('[data-event-log]').forEach(function (list) {
        if ((list.getAttribute('data-event-log') || '').trim() !== target) return;
        list.replaceChildren();
        var empty = document.createElement('li');
        empty.setAttribute('data-event-empty', '');
        empty.className = 'text-xs text-gray-500';
        empty.textContent = 'Trigger an action above to watch talkdom:start, talkdom:done, and talkdom:error fire live.';
        list.appendChild(empty);
      });
      return;
    }
    var clearPersist = event.target.closest('[data-clear-persist]');
    if (clearPersist) {
      var name = clearPersist.getAttribute('data-clear-persist');
      try { window.localStorage.removeItem('talkDOM:' + name); } catch (_) {}
      var el = document.querySelector('[receiver="' + name + '"]');
      if (el) el.textContent = clearPersist.getAttribute('data-reset-text') || 'No preference selected yet.';
      return;
    }
    var copyBtn = event.target.closest('[data-copy-source]');
    if (copyBtn) {
      var box = copyBtn.closest('details, .quick-demo, .install-line');
      var pre = box && box.querySelector('pre');
      if (!pre) return;
      if (copyBtn.disabled) return;
      copyBtn.disabled = true;
      var original = copyBtn.textContent;
      var finish = function (label) {
        copyBtn.textContent = label;
        setTimeout(function () {
          copyBtn.disabled = false;
          copyBtn.textContent = original;
        }, 1600);
      };
      var selectCode = function () {
        if (!pre.isConnected) return;
        window.getSelection().selectAllChildren(pre);
        finish('Selected');
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(pre.textContent).then(function () { finish('Copied'); }, selectCode);
      } else selectCode();
      return;
    }
    var button = event.target.closest('[data-category], [data-item]');
    if (!button) return;
    var root = button.closest('[data-api-browser]');
    if (!root) return;
    event.preventDefault();
    reconcile();
    if (button.hasAttribute('data-category')) loadCategory(root, button);
    else loadItem(root, button);
  });
  function syncPage() {
    var current = document.querySelector('#content > div');
    if (!current) return;
    var path = current.matches('.manual') ? '/docs.html' :
      current.matches('.reference') ? '/browser.html' :
      current.matches('.examples') ? '/examples.html' : '/';
    var heading = current.querySelector('h1');
    if (heading) document.title = path === '/' ?
      'talkDOM - Smalltalk-inspired message passing for the DOM' : heading.textContent + ' - talkDOM';
    document.querySelectorAll('.topnav a').forEach(function (link) {
      if (link.getAttribute('href') === path) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    var jump = current.querySelector('[data-jump]');
    if (jump) jump.value = location.hash || jump.options[0].value;
    current.querySelectorAll('.toc a').forEach(function (link) {
      if (link.hash === location.hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  document.addEventListener('change', function (event) {
    if (event.target.matches('select[data-jump]')) location.hash = event.target.value;
  });
  document.addEventListener('talkdom:done', function (event) {
    if (event.target !== document.getElementById('content')) return;
    event.target.focus({preventScroll:true});
    document.documentElement.scrollTop = 0;
  });
  window.addEventListener('hashchange', syncPage);
  new MutationObserver(syncPage).observe(document.getElementById('content'), {childList:true});
  syncPage();
  new MutationObserver(reconcile).observe(document, {childList:true, subtree:true});
  reconcile();
}());
