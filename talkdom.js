(function () {

  var WS = /\s+/;
  var config = Object.assign({
    trustedOrigins: [],
    includeCurrentURL: true,
    allowServerTriggers: true,
    strictApply: false,
    csrfMeta: "csrf-token",
    csrfHeader: "X-CSRF-Token",
  }, window.talkDOMConfig);

  // Parse "receiver keyword: arg keyword: arg" into structured message object.
  // Tokens ending with ":" are keywords, everything else fills args.
  function parseMessage(str) {
    var trimmed = str.trim();
    var tokens = trimmed.split(WS);
    var receiver = tokens[0];
    var body = trimmed.substring(receiver.length).trim();
    var rest = tokens.slice(1);
    var keywords = [];
    var args = [];
    var currentArg = [];

    for (var i = 0; i < rest.length; i++) {
      var token = rest[i];
      if (token.endsWith(":")) {
        if (keywords.length > 0 && currentArg.length > 0) {
          args.push(currentArg.join(" "));
          currentArg = [];
        } else if (keywords.length > 0) {
          args.push("");
        }
        keywords.push(token);
      } else {
        currentArg.push(token);
      }
    }
    if (keywords.length > 0) {
      args.push(currentArg.join(" "));
    }

    return { receiver: receiver, selector: keywords.join(""), keywords: keywords, args: args, body: body };
  }

  // Extract the first word from the receiver attribute (the name).
  function receiverName(el) {
    return (el.getAttribute("receiver") || "").trim().split(WS)[0];
  }

  // Receiver cache: names before the first keyword are aliases, never arguments.
  var receiverCache = Object.create(null);
  var cacheValid = false;

  var receiverObserver = new MutationObserver(function () { cacheValid = false; });
  receiverObserver.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["receiver"] });

  // Index literal names without interpolating user input into CSS selectors.
  function findReceivers(name) {
    if (receiverObserver.takeRecords().length) cacheValid = false;
    if (!cacheValid) {
      receiverCache = Object.create(null);
      document.querySelectorAll("[receiver]").forEach(function (el) {
        var tokens = el.getAttribute("receiver").trim().split(WS);
        for (var i = 0; i < tokens.length && !tokens[i].endsWith(":"); i++) {
          var key = tokens[i];
          if (!key) continue;
          var matches = receiverCache[key] || (receiverCache[key] = []);
          if (matches.indexOf(el) === -1) matches.push(el);
        }
      });
      cacheValid = true;
    }
    return receiverCache[name] || [];
  }

  // Check if a receiver allows a given apply operation (inner, text, append, outer).
  // No "accepts" attribute means everything is allowed.
  function accepts(el, op) {
    var attr = el.getAttribute("accepts");
    if (!attr) return true;
    return attr.trim().split(WS).indexOf(op) !== -1;
  }

  // Save receiver content to localStorage after apply, keyed by receiver name.
  function persist(el, op, content) {
    if (!el.hasAttribute("receiver") || !el.hasAttribute("persist")) return;
    var name = receiverName(el);
    var key = "talkDOM:" + name;
    if (op === "outer") {
      storage("setItem", key, JSON.stringify({ op: op, content: String(content) }));
    } else {
      storage("setItem", key, JSON.stringify({ op: op, content: el.innerHTML }));
    }
  }

  function storage(action, key, value) {
    try { return localStorage[action](key, value); }
    catch (err) { console.warn("talkDOM: storage " + action + " failed for " + key, err); }
  }

  // On page load, restore persisted receiver content from localStorage.
  var restored = new WeakSet();
  function restore() {
    document.querySelectorAll("[persist]").forEach(function (el) {
      if (!el.hasAttribute("receiver") || restored.has(el)) return;
      restored.add(el);
      var name = receiverName(el);
      var key = "talkDOM:" + name;
      var raw = storage("getItem", key);
      if (raw === null || raw === undefined) return;
      var state;
      try {
        state = JSON.parse(raw);
        if (!state || typeof state !== "object" || Array.isArray(state) ||
            ["inner", "text", "append", "outer"].indexOf(state.op) === -1 || typeof state.content !== "string") {
          storage("removeItem", key);
          return;
        }
        if (state.op === "outer") el.outerHTML = state.content;
        else el.innerHTML = state.content;
      } catch (err) {
        console.warn("talkDOM: cannot restore " + key, err);
        storage("removeItem", key);
      }
    });
  }

  var replacements = new WeakMap();
  var applyFailures = new WeakMap();

  // Apply content to an element using the specified operation (inner, text, append, outer).
  function apply(el, op, content) {
    applyFailures.delete(el);
    var supported = ["inner", "text", "append", "outer"].indexOf(op) !== -1;
    if (!supported || !accepts(el, op)) {
      var error = new TypeError(!supported ? "unknown apply operation: " + op : receiverName(el) + " does not accept " + op);
      applyFailures.set(el, error);
      if (config.strictApply) throw error;
      console.error(error.message);
      return;
    }
    switch (op) {
      case "inner": el.innerHTML = content; break;
      case "text": el.textContent = content; break;
      case "append": el.insertAdjacentHTML("beforeend", content); break;
      case "outer": {
        var parent = el.parentNode;
        if (!parent) { el.outerHTML = content; break; }
        var before = el.previousSibling;
        var after = el.nextSibling;
        el.outerHTML = content;
        var nodes = [];
        var node = before ? before.nextSibling : parent.firstChild;
        while (node && node !== after) { nodes.push(node); node = node.nextSibling; }
        replacements.set(el, { nodes: nodes, parent: parent });
        break;
      }
    }
    persist(el, op, content);
    return content;
  }

  var csrfMeta = null;
  var csrfMetaName = "";
  var reads = new WeakMap();
  var inflight = new WeakMap();
  var pendingReads = new Set();

  function abortReads() {
    pendingReads.forEach(function (controller) { controller.abort(); });
    pendingReads.clear();
  }

  function csrfToken() {
    var metaName = config.csrfMeta || "csrf-token";
    // Cache the element reference; re-query if config changed, not found yet, or removed.
    if (!csrfMeta || !csrfMeta.isConnected || csrfMetaName !== metaName) {
      csrfMeta = null;
      csrfMetaName = metaName;
      var metas = document.getElementsByTagName("meta");
      for (var i = 0; i < metas.length; i++) {
        if (metas[i].getAttribute("name") === metaName) {
          csrfMeta = metas[i];
          break;
        }
      }
    }
    return csrfMeta ? csrfMeta.getAttribute("content") : "";
  }

  function serializeForm(ref, submitter) {
    var form = document.getElementById(ref);
    if (!(form instanceof window.HTMLFormElement)) {
      form = findReceivers(ref).find(function (el) { return el instanceof window.HTMLFormElement; });
    }
    if (!form) throw new TypeError("form not found: " + ref);

    var fields = new FormData(form, submitter && submitter.form === form ? submitter : undefined);
    var params = new URLSearchParams();
    var lineBreaks = /\r\n|\r|\n/g;
    fields.forEach(function (value, name) {
      var text = typeof value === "string" ? value : value.name;
      params.append(name.replace(lineBreaks, "\r\n"), text.replace(lineBreaks, "\r\n"));
    });
    return params.toString();
  }

  // Perform a fetch with talkDOM headers. Returns a promise resolving to response text.
  // Fires server-triggered messages from X-TalkDOM-Trigger header if present.
  function request(method, url, receiver, el, body, contentType) {
    var origin = new URL(url, document.baseURI).origin;
    var trusted = origin === location.origin || config.trustedOrigins.indexOf(origin) !== -1;
    var headers = {
      "X-TalkDOM-Request": "true",
    };
    if (contentType) headers["Content-Type"] = contentType;
    if (trusted && config.includeCurrentURL) headers["X-TalkDOM-Current-URL"] = location.href;
    if (receiver) {
      headers["X-TalkDOM-Receiver"] = receiver;
    }
    if (method !== "GET" && trusted) {
      var token = csrfToken();
      if (token) headers[config.csrfHeader || "X-CSRF-Token"] = token;
      else console.warn("talkDOM: no CSRF token found for " + method + " " + url);
    }
    // Supersede reads per element, not per name: aliases and receiver groups
    // must remain independent. Mutations are never cancelled by a later read.
    var controller = method === "GET" ? new AbortController() : null;
    if (controller) {
      var previous = reads.get(el);
      if (previous) previous.abort();
      reads.set(el, controller);
      pendingReads.add(controller);
    }
    if (el) {
      var count = (inflight.get(el) || 0) + 1;
      inflight.set(el, count);
      if (el.classList) el.classList.add("talkdom-loading");
      el.dispatchEvent(new CustomEvent("talkdom:start", {
        bubbles: true,
        detail: { receiver: receiver, method: method, url: url },
      }));
    }
    function cleanup() {
      if (el) {
        var remaining = (inflight.get(el) || 1) - 1;
        if (remaining <= 0) {
          inflight.delete(el);
          if (el.classList) el.classList.remove("talkdom-loading");
        } else {
          inflight.set(el, remaining);
        }
      }
      if (!controller) return;
      pendingReads.delete(controller);
      if (reads.get(el) === controller) reads.delete(el);
    }
    var opts = { method: method, headers: headers, signal: controller ? controller.signal : undefined };
    if (body !== undefined) opts.body = body;
    var result;
    try { result = fetch(url, opts); }
    catch (err) { cleanup(); return Promise.reject(err); }
    return Promise.resolve(result).then(function (r) {
      if (!r.ok) {
        console.error("talkDOM: " + method + " " + url + " " + r.status);
        return Promise.reject(r.status);
      }
      var trigger = r.headers.get("X-TalkDOM-Trigger");
      return r.text().then(function (text) {
        // Fetch implementations can finish despite abort (or while reading the
        // body). Check again before either applying content or firing triggers.
        if (controller && (controller.signal.aborted || reads.get(el) !== controller)) {
          throw new DOMException("Superseded request", "AbortError");
        }
        if (trigger && config.allowServerTriggers) dispatchRaw(trigger);
        return text;
      });
    }, function (err) {
      console.error("talkDOM: " + method + " " + url + " failed", err);
      return Promise.reject(err);
    }).finally(cleanup);
  }

  function recName(el) {
    return el.hasAttribute("receiver") ? receiverName(el) : "";
  }

  var FORM_CT = "application/x-www-form-urlencoded;charset=UTF-8";
  // Only built-in form methods receive the submitter. Extensions keep their usual arguments.
  var submitMethods = new WeakMap();
  function formMethod(verb, applyResponse) {
    function submit(submitter, el, url, ref, op) {
      var result = request(verb, url, recName(el), el, serializeForm(ref, submitter), FORM_CT);
      if (!applyResponse) return result;
      return result.then(function (text) { return apply(el, op, text); });
    }
    var method = submit.bind(null, null);
    submitMethods.set(method, submit);
    return method;
  }

  // Built-in method table. Each method receives (el, ...args) from the parsed message.
  // Extensible via talkDOM.methods at runtime.
  const methods = {
    "get:": function (el, url) { return request("GET", url, recName(el), el); },
    "post:": function (el, url) { return request("POST", url, recName(el), el); },
    "put:": function (el, url) { return request("PUT", url, recName(el), el); },
    "delete:": function (el, url) { return request("DELETE", url, recName(el), el); },
    "post:with:": formMethod("POST", false),
    "put:with:": formMethod("PUT", false),
    "confirm:": function (el, message) { if (!confirm(message)) return Promise.reject("cancelled"); },
    "apply:": function (el, content, op) { return apply(el, op, content); },
    "text:": function (el, content) { return apply(el, "text", content); },
    "clear:": function (el) { return apply(el, "inner", ""); },
    "remove:": function (el) { el.remove(); },
    "toggle:": function (el, cls) { if (cls) el.classList.toggle(cls); },
    "add-class:": function (el, cls) { if (cls) el.classList.add(cls); },
    "remove-class:": function (el, cls) { if (cls) el.classList.remove(cls); },
    "get:apply:": function (el, url, op) { return request("GET", url, recName(el), el).then(function (t) { return apply(el, op, t); }); },
    "post:apply:": function (el, url, op) { return request("POST", url, recName(el), el).then(function (t) { return apply(el, op, t); }); },
    "put:apply:": function (el, url, op) { return request("PUT", url, recName(el), el).then(function (t) { return apply(el, op, t); }); },
    "delete:apply:": function (el, url, op) { return request("DELETE", url, recName(el), el).then(function (t) { return apply(el, op, t); }); },
    "post:with:apply:": formMethod("POST", true),
    "put:with:apply:": formMethod("PUT", true),
  };

  var historyRegions = [];
  var navigation = 0;
  var initialHistory = history.state;

  // Boundaries survive receiver outer swaps, including empty replacements.
  function ensureHistoryRegions() {
    document.querySelectorAll("[receiver]").forEach(function (el) {
      if (el.parentElement && el.parentElement.closest("[receiver]")) return;
      if (historyRegions.some(function (region) {
        if (!region.start.isConnected || !region.end.isConnected) return false;
        var range = document.createRange();
        range.setStartAfter(region.start);
        range.setEndBefore(region.end);
        return range.intersectsNode(el);
      })) return;
      var id = historyRegions.length;
      var start = document.createComment("talkDOM history " + id);
      var end = document.createComment("/talkDOM history " + id);
      el.before(start);
      el.after(end);
      historyRegions.push({ start: start, end: end });
    });
  }

  function clearHistoryLoading(fragment) {
    fragment.querySelectorAll(".talkdom-loading").forEach(function (el) { el.classList.remove("talkdom-loading"); });
  }

  function historySnapshot() {
    ensureHistoryRegions();
    return historyRegions.map(function (region) {
      if (!region.start.isConnected || !region.end.isConnected) return null;
      var range = document.createRange();
      range.setStartAfter(region.start);
      range.setEndBefore(region.end);
      var box = document.createElement("div");
      box.appendChild(range.cloneContents());
      clearHistoryLoading(box);
      // Restoring navigation must not execute scripts from earlier responses.
      box.querySelectorAll("script").forEach(function (script) { script.remove(); });
      return box.innerHTML;
    });
  }

  function historyState() {
    var state = history.state;
    return Object.assign({}, state && typeof state === "object" ? state : {}, {
      talkDOM: { version: 1, regions: historySnapshot() }
    });
  }

  function restoreHistory(state) {
    var saved = state && state.talkDOM;
    if (!saved || saved.version !== 1 || !Array.isArray(saved.regions)) return;
    ensureHistoryRegions();
    saved.regions.forEach(function (html, i) {
      var region = historyRegions[i];
      if (typeof html !== "string" || !region || !region.start.isConnected || !region.end.isConnected) return;
      var range = document.createRange();
      range.setStartAfter(region.start);
      range.setEndBefore(region.end);
      range.deleteContents();
      var fragment = range.createContextualFragment(html);
      clearHistoryLoading(fragment);
      range.insertNode(fragment);
    });
  }

  function navigationURL(senderEl, raw) {
    var url = senderEl.getAttribute("push-url");
    if (!url) {
      var first = parseMessage(raw.split(";")[0].split("|")[0]);
      url = first.args[0];
    }
    if (!url) return null;
    var resolved = new URL(url, document.baseURI);
    if (resolved.origin !== location.origin || !/^https?:$/.test(resolved.protocol)) {
      throw new TypeError("push-url must use the page origin");
    }
    return resolved.href;
  }

  window.addEventListener("popstate", function (e) {
    navigation++;
    abortReads();
    restoreHistory(e.state);
  });

  // Use actual inserted nodes; text/removal events bubble from the old parent.
  function eventTarget(el, previous, parent) {
    if (el.isConnected) return el;
    var replacement = replacements.get(el);
    if (replacement && replacement !== previous) {
      for (var i = 0; i < replacement.nodes.length; i++) {
        var node = replacement.nodes[i];
        if (node.nodeType === 1 && node.isConnected) return node;
      }
      parent = replacement.parent;
    }
    return parent && parent.isConnected ? parent : document;
  }

  // Shared delivery path for messages, polling, and plugin applies.
  function deliver(el, selector, args, name, detailArgs, submitter) {
    var method = methods[selector];
    var detail = { receiver: name || receiverName(el), selector: selector, args: detailArgs || args, originalReceiver: el };
    var parent = el.parentNode;
    var previous = replacements.get(el);
    var previousFailure = applyFailures.get(el);
    function done(value) {
      var error = applyFailures.get(el);
      if (error && error !== previousFailure) detail.error = error;
      eventTarget(el, previous, parent).dispatchEvent(new CustomEvent(detail.error ? "talkdom:error" : "talkdom:done", { bubbles: true, detail: detail }));
      return value;
    }
    function failed(err) {
      detail.error = err;
      eventTarget(el, previous, parent).dispatchEvent(new CustomEvent("talkdom:error", { bubbles: true, detail: detail }));
      throw err;
    }
    var result;
    try {
      var submit = submitter && submitMethods.get(method);
      result = submit ? submit(submitter, el, ...args) : method(el, ...args);
      if (result && typeof result.then === "function") return Promise.resolve(result).then(done, failed);
      return done(result);
    } catch (err) { return Promise.reject(err).catch(failed); }
  }

  function send(msg, piped, submitter) {
    var els = findReceivers(msg.receiver);
    if (els.length === 0) {
      console.error(msg.receiver + " not found");
      return;
    }
    if (!methods[msg.selector]) {
      console.error(msg.receiver + " does not understand " + msg.selector);
      return;
    }
    var args = piped !== undefined ? [piped].concat(msg.args) : msg.args;
    var results = els.map(function (el) { return deliver(el, msg.selector, args, msg.receiver, msg.args, submitter); });
    return Promise.all(results).then(function (values) { return values[values.length - 1]; });
  }

  function execute(raw, piped, submitter) {
    try { return Promise.resolve(send(parseMessage(raw), piped, submitter)); }
    catch (err) { return Promise.reject(err); }
  }

  // Programmatic API: parse and execute a raw message string (supports pipes and semicolons).
  // Returns a promise that resolves when all chains complete.
  function run(raw, submitter) {
    var trimmed;
    try { trimmed = raw.trim(); }
    catch (err) { return Promise.reject(err); }
    // Fast path: no pipes or semicolons (most common case).
    if (trimmed.indexOf(";") === -1 && trimmed.indexOf("|") === -1) {
      return execute(trimmed, undefined, submitter).then(function (r) { return [r]; });
    }
    // Semicolons split into independent chains that run in parallel.
    var chains = trimmed.split(";").map(function (chain) {
      var step = chain.trim();
      if (!step) return Promise.resolve();
      // Pipes split a chain into sequential steps where each step's return
      // value is fed as the first argument to the next step.
      var steps = step.split("|").map(function (s) { return s.trim(); }).filter(Boolean);
      if (steps.length === 1) {
        return execute(steps[0], undefined, submitter);
      }
      // Reduce builds a promise chain: each step waits for the previous one,
      // then passes its resolved value (piped) into send().
      return steps.reduce(function (prev, step) {
        return Promise.resolve(prev).then(function (piped) {
          return execute(step, piped, submitter);
        });
      }, undefined);
    });
    // All independent chains resolve together.
    return Promise.all(chains);
  }

  // Fire-and-forget dispatch used by declarative senders and server triggers.
  function dispatchRaw(raw, submitter) {
    run(raw, submitter).catch(function (err) { console.warn("talkDOM:", err); });
  }

  // Entry point for a sender trigger: dispatch its message and optionally push URL.
  function dispatch(senderEl, attr, submitter) {
    var raw = senderEl.getAttribute(attr || "sender");
    if (!raw) return;
    if (!senderEl.hasAttribute("push-url")) { dispatchRaw(raw, submitter); return; }
    var url;
    var current = ++navigation;
    abortReads();
    try {
      url = navigationURL(senderEl, raw);
      history.replaceState(historyState(), "", location.href);
    } catch (err) { console.warn("talkDOM: history", err); }
    run(raw, submitter).then(function () {
      if (current !== navigation || !url) return;
      if (url === location.href) history.replaceState(historyState(), "", url);
      else history.pushState(historyState(), "", url);
    }).catch(function (err) { console.warn("talkDOM:", err); });
  }

  function parseInterval(str) {
    var match = str.match(/^(\d+)(s|ms)$/);
    if (!match) return null;
    var n = parseInt(match[1], 10);
    return match[2] === "s" ? n * 1000 : n;
  }

  // Identical declarations share a poller; each tick resolves the live group.
  var pollers = new Map();
  var maxPollers = 64;

  function pollingDeclarations() {
    var declarations = new Map();
    document.querySelectorAll("[receiver]").forEach(function (el) {
      var msg = parseMessage(el.getAttribute("receiver"));
      if (msg.keywords[msg.keywords.length - 1] !== "poll:") return;
      var interval = parseInterval(msg.args.pop());
      msg.keywords.pop();
      msg.selector = msg.keywords.join("");
      if (!interval || !Number.isSafeInteger(interval) || interval > 2147483647) return;
      var key = JSON.stringify([msg.receiver, msg.selector, msg.args, interval]);
      declarations.set(key, { msg: msg, interval: interval });
    });
    return declarations;
  }

  function reconcilePolling() {
    var declarations = pollingDeclarations();
    pollers.forEach(function (poller, key) {
      if (!declarations.has(key)) {
        clearInterval(poller.id);
        pollers.delete(key);
      }
    });
    declarations.forEach(function (declaration, key) {
      if (pollers.has(key)) return;
      if (pollers.size >= maxPollers) {
        console.warn("talkDOM: max pollers (" + maxPollers + ") reached");
        return;
      }
      var poller = { pending: false, id: null };
      poller.id = setInterval(function () {
        // Account for same-turn removal/configuration changes before delivery.
        reconcilePolling();
        if (pollers.get(key) !== poller || poller.pending) return;
        var msg = declaration.msg;
        if (!methods[msg.selector]) return;
        poller.pending = true;
        var results = findReceivers(msg.receiver).map(function (target) {
          return Promise.resolve(deliver(target, msg.selector, msg.args, msg.receiver)).catch(function (err) {
            console.warn("talkDOM: poll failed", err);
          });
        });
        Promise.all(results).then(function () { poller.pending = false; });
      }, declaration.interval);
      pollers.set(key, poller);
    });
  }

  new MutationObserver(reconcilePolling).observe(document, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["receiver"]
  });

  // Global click handler: delegate to any element with a sender attribute.
  document.addEventListener("click", function (e) {
    const sender = e.target.closest("[sender]");
    if (sender && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey &&
        e.button === 0 && !sender.hasAttribute("download") &&
        (!sender.getAttribute("target") || sender.getAttribute("target") === "_self")) {
      e.preventDefault();
      dispatch(sender, "sender");
    }
  });

  // Event-specific sender delegation (dblclick, submit, change, input).
  ["dblclick", "submit", "change", "input"].forEach(function (evName) {
    var attr = "sender-" + evName;
    document.addEventListener(evName, function (e) {
      if (e.defaultPrevented) return;
      var sender = e.target && e.target.closest ? e.target.closest("[" + attr + "]") : null;
      if (!sender) return;
      if (evName === "submit") e.preventDefault();
      dispatch(sender, attr, evName === "submit" ? e.submitter : undefined);
    });
  });

  restore();
  restoreHistory(history.state);
  reconcilePolling();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () {
    restore();
    if (navigation === 0) restoreHistory(initialHistory);
    reconcilePolling();
  }, { once: true });

  window.talkDOM = {
    config: config,
    methods: methods,
    send: function (raw) { return run(raw); },
    deliver: function (el, selector, args) {
      try { return Promise.resolve(deliver(el, selector, args)); }
      catch (err) { return Promise.reject(err); }
    },
    receivers: function (name) { return findReceivers(name).slice(); },
    get maxPollers() { return maxPollers; },
    set maxPollers(n) {
      if (!Number.isInteger(n) || n < 0) throw new TypeError("maxPollers must be a nonnegative integer");
      maxPollers = n;
      reconcilePolling();
    },
  };

}());
