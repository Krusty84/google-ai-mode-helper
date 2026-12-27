/*
 * SPDX-License-Identifier: MIT
 */

// One recorder per content script. Never serialize nodes, raw attributes, messages or errors.
globalThis.createAimDebug = ({ c, visible, threadId, readThread }) => {
  const capacity = 256;
  let active = false, captured = false, started, dropped = 0, events = [];
  let target, refs, observer, previous, itemKey, step, ordinal, total;
  const nodes = (root, selector) => root ? [...root.querySelectorAll(selector)] : [];
  const count = (root, selector) => nodes(root, selector).filter(visible).length;
  const attributes = ["hidden", "aria-hidden", "aria-busy", "disabled", "aria-disabled", "inert",
    "aria-controls", "aria-expanded", "aria-label", "data-thread-id", "data-id", "role", "id"];
  const tags = new Set(["a", "button", "div", "span", "li", "ul", "section", "aside", "dialog"]);
  const roles = new Set(["button", "menu", "menuitem", "list", "listitem", "option", "dialog", "alertdialog"]);

  // Keep the shape of the control and its wrappers, never the source markup.
  function path(element) {
    const result = [];
    for (let el = element; el && result.length < 5; el = el.parentElement) {
      const role = el.getAttribute("role");
      const tag = tags.has(el.localName) ? el.localName : "other";
      result.push(roles.has(role) ? tag + "[" + role + "]" : tag);
      if (el.matches(c.panel) || el.matches(c.popupMenu) || el.matches(c.dialog)) break;
    }
    return result;
  }

  // This is a fixed vocabulary, not a redaction pass over a captured error string.
  const reasons = [
    ["Could not identify the delete command", "command-not-recognized"],
    ["Google did not open a menu", "menu-timeout"],
    ["Google did not open a dialog", "dialog-timeout"],
    ["The dialog is open", "confirmation-unavailable"],
    ["The menu stayed open", "command-no-response"],
    ["The menu was replaced", "menu-replaced"],
    ["The menu button changed", "trigger-replaced"],
    ["The menu link changed", "link-changed"],
    ["The menu button was disabled", "trigger-disabled"],
    ["The menu did not settle", "menu-unstable"],
    ["The delete command changed", "command-changed"],
    ["The selected row changed", "row-changed"],
    ["The history changed", "history-changed"],
    ["The history is incomplete", "incomplete-after-scroll"],
    ["The selected chat is unavailable", "target-missing"],
    ["The chat reappeared", "target-restored"],
    ["Could not verify chat removal", "removal-unverified"],
    ["Could not find the Google AI Mode history panel", "panel-missing"],
    ["Could not find the chat menu button", "trigger-missing"],
    ["Close the Google menu", "menu-not-closed"],
    ["Multiple elements", "ambiguous"],
    ["Duplicate chat ID", "duplicate-row"]
  ];

  function push(event, data) {
    if (events.length === capacity) {
      events.shift();
      dropped++;
    }
    events.push({ ms: Date.now() - started, event, step, ordinal, total, ...data });
  }

  function release() {
    observer?.disconnect();
    observer = target = refs = previous = itemKey = step = ordinal = total = undefined;
  }

  // This path runs on DOM changes. Compare only the small set of nodes involved in
  // the operation. Do not read layout or rescan the history in the observer.
  function changes() {
    if (!active || !refs) return;
    const state = {};
    for (const [name, el] of Object.entries(refs)) {
      if (!el) continue;
      state[name] = !el.isConnected ? "detached" : [
        el.closest(c.hidden) && "hidden", el.closest("[inert]") && "inert",
        el.closest('[disabled], [aria-disabled="true"]') && "disabled",
        el.closest('[aria-busy="true"]') && "busy"
      ].filter(Boolean).join(" ") || "connected";
    }
    const key = JSON.stringify(state);
    if (key !== previous) {
      previous = key;
      push("nodes", { state });
    }
  }

  function snapshot() {
    const panels = nodes(document, c.panel);
    const root = refs?.panel;
    const panel = root?.isConnected ? root : panels.filter(visible).at(-1);
    const rows = nodes(panel, c.thread);
    const matches = target ? rows.filter(el => threadId(el) === target.id) : [];
    const el = matches.length === 1 ? matches[0] : null;
    const entry = el && readThread(el);
    const button = refs?.trigger;
    const menu = refs?.menu;
    const link = button?.getAttribute(c.attributes.controls)?.trim();
    const markers = nodes(document, c.deleteMarker);
    return {
      tabHidden: !!document.hidden, panels: panels.length, visiblePanels: panels.filter(visible).length,
      rows: rows.length, menus: count(document, c.popupMenu), dialogs: count(document, c.dialog),
      deleteMarkers: markers.length, visibleMarkers: markers.filter(visible).length,
      ...(markers.length === 1 && !menu && { markerPath: path(markers[0]) }),
      panelBusy: !!panel && (panel.matches(c.pending) || count(panel, c.pending) > 0),
      ...(target && { matches: matches.length, rowIndex: el ? rows.indexOf(el) : -1,
        rowTop: el ? Math.round(el.getBoundingClientRect().top) : null,
        sameNode: refs && !!el && el === refs.row, visibleRow: !!visible(el),
        sameTitle: entry?.title === target.title, samePin: entry?.pinned === target.pinned }),
      ...(button && { triggerConnected: button.isConnected, linked: button.hasAttribute(c.attributes.controls),
        expanded: button.getAttribute("aria-expanded") === "true",
        linkResolves: !!link && !!document.getElementById(link),
        linkMatchesMenu: !!link && !!menu && document.getElementById(link) === menu,
        hostMatches: button.closest(c.actionHost)?.id === c.actionPrefix + target.id }),
      ...(menu && { menuVisible: !!visible(menu), menuConnected: menu.isConnected,
        activeAnimations: menu.getAnimations?.().filter(a => a.playState === "running").length })
    };
  }

  // Diagnostics must not change the result of a command, even during teardown.
  function safe(fn) {
    return (...args) => {
      if (!active) return;
      try { fn(...args); }
      catch { push("sample-unavailable"); }
    };
  }

  const mark = safe(event => {
    changes();
    push(event, snapshot());
  });

  function control(action) {
    if (action === "clear" || action === "pause") {
      active = false;
      release();
      if (action === "clear") {
        captured = false;
        events = [];
        dropped = 0;
      }
    } else if (action === "enable" && !active && !captured) {
      if (!events.length) started = Date.now();
      active = true;
      mark("enabled");
    }
    const status = { active, captured, count: events.length };
    if (action === "save") {
      if (active && target) mark("live-snapshot");
      const ua = globalThis.navigator?.userAgent || "";
      const browser = /\b(Edg|Firefox|FxiOS|CriOS)\/(\d{1,3})\b/.exec(ua) || /\b(Chrome|HeadlessChrome|Version)\/(\d{1,3})\b/.exec(ua);
      status.log = { format: "google-ai-mode-helper-debug-v1",
        browser: browser ? (browser[1] === "Version" ? "Safari" : browser[1]) + " " + browser[2] : "unknown",
        captured, dropped, events: events.slice() };
    }
    return status;
  }

  return {
    control, mark,
    begin: safe((kind, expected, job) => {
      release();
      step = kind;
      target = expected;
      ordinal = job ? job.done + 1 : 1;
      total = job?.total ?? 1;
      push("begin", { preview: kind === "preview" });
    }),
    stage: safe(name => {
      step = name;
      if (name === "Find chat" || name === "⋮ button") mark("stage");
      else push("stage");
    }),
    watch: safe((row, trigger) => {
      if (!target) return;
      refs = { panel: row.closest(c.panel), row, host: trigger.closest(c.actionHost), trigger };
      push("controls", { row: path(row), trigger: path(trigger) });
      mark("before-menu-click");
      observer = new window.MutationObserver(safe(records => {
        if (!refs) return;
        const changed = new Set();
        for (const record of records) {
          if (!attributes.includes(record.attributeName)) continue;
          for (const [name, el] of Object.entries(refs)) {
            if (el === record.target) changed.add(name + "." + record.attributeName);
          }
        }
        if (changed.size) push("attributes", { changed: [...changed] });
        changes();
      }));
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: attributes });
    }),
    candidates: safe((menu, items, inspect) => {
      if (!refs) return;
      const item = items.find(el => el.closest(c.deleteMarker));
      const flags = items.slice(0, 10).map(el => {
        const { enabled, denied, short, withTitle, hasLabel, match, containsTitle } = inspect(el);
        return { marked: !!el.closest(c.deleteMarker), menuItem: el.matches(c.popupItem),
          enabled, denied, short, withTitle, hasLabel, match, containsTitle };
      });
      const key = JSON.stringify(flags);
      if (refs.menu === menu && refs.command === item && itemKey === key) return;
      changes();
      push("candidates", { count: items.length, flags, command: path(item),
        replaced: !!refs.command && refs.command !== item,
        activeAnimations: menu.getAnimations?.().filter(a => a.playState === "running").length });
      refs.menu = menu;
      refs.command = item;
      itemKey = key;
      changes();
    }),
    click: safe((element, after) => {
      if (!refs) return;
      if (step === "Google confirmation") {
        refs.confirm = element;
        if (!after) push("confirmation", { control: path(element) });
      }
      mark(after ? "click-returned" : "before-click");
    }),
    finish: safe(() => {
      mark("complete");
      release();
    }),
    failure(error, operation) {
      if (!active) return;
      mark("failure-state");
      const reason = safeReason(error);
      push("failure", { operation, reason });
      active = false;
      captured = true;
      release();
    }
  };

  function safeReason(error) {
    try { return reasons.find(([prefix]) => error.message.startsWith(prefix))?.[1] || "other"; }
    catch { return "other"; }
  }
};
void 0;
