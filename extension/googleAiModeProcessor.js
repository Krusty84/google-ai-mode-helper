/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

(() => {
  "use strict";
  if (globalThis.googleAiModeHelperInstalled || !isAimURL(location.href)) return;
  const c = AIM_CONFIG;
  const attr = c.attributes;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const all = (root, selector) => [...root.querySelectorAll(selector)];
  const norm = text => (text || "").normalize("NFC").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const fail = message => { throw new Error(message); };
  const changed = "The history changed. Refresh the list and check your selection.";
  class PageMismatch extends Error {}
  const mismatch = message => { throw new PageMismatch(message); };
  const rendered = el => el && el.isConnected &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible";
  const visible = el => rendered(el) && !el.closest(c.hidden);
  const ready = el => visible(el) && !el.closest(c.disabled);

  function errorText(error, step) {
    const detail = step ? step + ". " + error.message : error.message;
    if (!(error instanceof PageMismatch)) return detail;
    console.warn("[Google AI Mode Helper] " + detail);
    return c.pageChanged;
  }

  function only(nodes) {
    if (nodes.length > 1) mismatch("Multiple elements match. Check the page.");
    return nodes[0];
  }

  // Two nested elements can match the same panel or menu.
  function innermost(nodes) {
    return nodes.filter(a => !nodes.some(b => a !== b && a.contains(b)));
  }

  function findPanel() {
    if (!isAimURL(location.href)) fail(c.openAiMode);
    return only(innermost(all(document, c.panel).filter(visible)));
  }

  function panel() {
    return findPanel() || mismatch("Could not find the Google AI Mode history panel.");
  }

  const threadId = thread => thread.getAttribute(attr.id)?.trim();

  function threadScope(thread) {
    const root = thread.closest(c.panel);
    let scope = thread.closest(c.row);
    if (!scope) {
      // Without a list item, only group metadata with the matching action control.
      const host = document.getElementById(c.actionPrefix + threadId(thread));
      if (!host) return thread;
      scope = thread;
      while (scope !== root && !scope.contains(host)) scope = scope.parentElement;
    }
    if (scope === root || !root.contains(scope)) return thread;
    return scope === thread || all(scope, c.thread).length === 1 ? scope : thread;
  }

  function threadTitle(thread, row) {
    const heading = thread.querySelector(c.title);
    const text = heading?.textContent?.trim() || (!thread.childElementCount && thread.textContent?.trim()) ||
      (thread.innerText || thread.textContent || thread.getAttribute(attr.label) ||
        row.innerText || "").trim().split("\n")[0].trim();
    // Only expand a visibly abbreviated title from the same row, never from a menu.
    const ellipsis = /(?:…|\.\.\.)$/;
    if (!ellipsis.test(text)) return text;
    const prefix = text.replace(ellipsis, "").trim();
    if (!prefix) return text;
    const titles = new Set();
    for (const el of [heading, thread]) {
      for (const name of c.fullTitleAttributes) {
        const value = el?.getAttribute(name)?.trim();
        if (value?.startsWith(prefix) && value.length > prefix.length && !ellipsis.test(value)) titles.add(value);
      }
    }
    return titles.size === 1 ? [...titles][0] : text;
  }

  function readThread(thread) {
    const id = threadId(thread);
    if (!id) return;
    const row = threadScope(thread);
    const title = threadTitle(thread, row);
    if (!title) return;
    const pinned = row.matches(c.pin) || all(row, c.pin).some(el => !el.closest(c.pinExclude));
    return { id, title, pinned, thread };
  }

  function scan(root) {
    const rows = new Map();
    for (const thread of all(root, c.thread)) {
      if (!visible(thread)) continue;
      const entry = readThread(thread);
      if (!entry) continue;
      if (rows.has(entry.id)) mismatch("Duplicate chat ID. Reload the page.");
      rows.set(entry.id, entry);
    }
    return rows;
  }

  function selectedThread(root, id) {
    return only(all(root, c.thread).filter(el => threadId(el) === id));
  }

  function snapshot(root = panel(), retained = []) {
    const rows = scan(root);
    for (const entry of retained) checkEntry(rows, entry);
    return [...rows.values()].map(({ id, title, pinned }) => ({ id, title, pinned }));
  }

  function checkEntry(entries, { id, title, pinned }) {
    const current = entries.get(id);
    if (!current || current.title !== title || current.pinned !== pinned) fail(changed);
  }

  function activeIds() {
    const threads = all(document, c.thread).filter(el => el.closest(c.panel) && visible(el));
    const active = threads.filter(el => el.matches(c.activeThread) || threadScope(el).matches(c.activeThread));
    if (active.length) return new Set(active.map(threadId));
    const route = new URL(location.href).searchParams.get("mtid");
    return new Set(route ? [route] : []);
  }

  function activeChatId() {
    const ids = activeIds();
    if (!ids.size) {
      for (const el of all(document, c.session).filter(visible)) {
        const id = el.getAttribute(attr.session).trim();
        if (id) ids.add(id);
      }
    }
    return ids.size === 1 ? [...ids][0] : null;
  }

  function actionText(el) {
    let text = norm(el.innerText || el.textContent);
    // Icon text can be part of the button's textContent.
    if (el.querySelector(c.icon) || el.querySelector(c.decorative)) {
      const copy = el.cloneNode(true);
      for (const icon of all(copy, c.decorative)) icon.remove();
      for (const icon of all(copy, c.icon)) {
        if (c.iconWords.includes(norm(icon.textContent))) icon.remove();
      }
      text = norm(copy.textContent);
    }
    return text;
  }

  // The accessible name can include the full title before or after the action.
  function actionMatcher(labels, title) {
    const names = new Set(labels.map(norm));
    const blocked = new Set(c.blockedLabels.map(norm));
    const fullTitle = norm(title);
    function matchesTitle(label) {
      if (!fullTitle || !label.includes(fullTitle)) return false;
      const actions = [...names].filter(name => label.includes(name));
      return c.titleLabels.some(pattern => {
        const matches = name => norm(pattern.replace("{action}", name).replace("{title}", () => fullTitle)) === label;
        return pattern.includes("{action}") ? actions.some(matches) : matches("");
      });
    }
    return el => {
      const text = actionText(el);
      const label = norm(el.getAttribute(attr.label));
      const short = names.has(text);
      const withTitle = matchesTitle(label);
      const denied = blocked.has(label) || blocked.has(text);
      const enabled = ready(el);
      const match = enabled && !denied && (
        (short && (!label || names.has(label) || withTitle)) ||
        (!text && names.has(label))
      );
      return { match, enabled, denied, short, withTitle, hasLabel: !!label,
        containsTitle: !!fullTitle && label.includes(fullTitle) };
    };
  }

  function action(root, selector, inspect) {
    const controls = all(root, selector).filter(el => !el.closest(c.row) && visible(el));
    return only(innermost(controls).filter(el => inspect(el).match));
  }

  // DOM changes wake the check immediately. The timer also covers CSS transitions.
  function waitForChange() {
    return new Promise(resolve => {
      const observer = new window.MutationObserver(finish);
      const timer = setTimeout(finish, c.ms.poll);
      function finish() {
        clearTimeout(timer);
        observer.disconnect();
        resolve();
      }
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    });
  }

  async function wait(check, timeout, message, onTimeout = fail) {
    let remaining = timeout;
    const background = () => document.hidden && batch?.running && !batch.stopping;
    for (;;) {
      const result = check();
      if (result) return result;
      if (remaining <= 0 && !message) return;
      if (remaining <= 0) onTimeout(typeof message === "function" ? message() : message);
      const hidden = background();
      const start = Date.now();
      await waitForChange();
      if (!hidden && !background()) {
        // A sleep cycle can delay one poll beyond the full timeout.
        remaining -= Math.max(1, Math.min(Date.now() - start, c.ms.poll * 3));
      }
    }
  }

  function press(control) {
    if (!ready(control)) fail(changed);
    debug.click(control, false);
    control.click();
    debug.click(control, true);
  }

  const dialogs = () => innermost(all(document, c.dialog).filter(visible));

  function diagnostics(items, inspect) {
    // Report match flags only. Accessible names can contain private chat titles.
    return items.slice(0, 10).map((el, index) => {
      const info = inspect(el);
      const flags = [];
      if (el.closest(c.deleteMarker)) flags.push("deleteButton");
      if (!info.enabled) flags.push("unavailable");
      if (info.denied) flags.push("blocked");
      if (info.short) flags.push("text ✓");
      if (info.withTitle) flags.push("title ✓");
      if (info.hasLabel && !info.withTitle && !info.match) {
        flags.push("aria ≠");
        if (info.short) flags.push(info.containsTitle ? "title present" : "title absent");
      }
      return (index + 1) + " " + (flags.join(", ") || "—");
    }).join(" · ");
  }

  function checkOwner(element, thread) {
    const owner = element.closest(c.thread);
    const row = element.closest(c.row);
    if ((owner && owner !== thread) || (row && !row.contains(thread) && row.querySelector(c.thread))) fail(changed);
  }

  function menuButton(thread) {
    const root = thread.closest(c.panel);
    const scope = threadScope(thread);
    const id = c.actionPrefix + threadId(thread);
    const host = only(all(root, c.actionHost).filter(el => el.id === id));
    const controls = new Set(all(scope, c.trigger));
    if (host) {
      if (host.matches(c.control)) controls.add(host);
      else for (const el of all(host, c.control)) controls.add(el);
    }
    // Google first renders the menu inside the action button container.
    const button = only([...controls].filter(el => !el.closest(c.popupMenu)));
    if (!button) return;
    checkOwner(button, thread);
    const action = button.closest(c.actionHost);
    if (action && action !== host) fail(changed);
    return button;
  }

  async function useChatMenu(thread, check, inspect, report, preview) {
    report("⋮ button");
    const button = () => menuButton(thread);
    // Hover styles can hide an explicit menu trigger even when its row has focus.
    const canOpen = el => el && !el.closest(c.hidden) && !el.closest(c.disabled) &&
      (el.matches(c.trigger) || rendered(el));
    if (!visible(button())) thread.focus({ preventScroll: true });
    const trigger = await wait(() => {
      check();
      const el = button();
      return canOpen(el) && el;
    }, c.ms.trigger, "Could not find the chat menu button.", mismatch);
    trigger.focus({ preventScroll: true });
    check();
    if (button() !== trigger || !canOpen(trigger) || dialogs().length) fail(changed);

    const controls = () => trigger.getAttribute(attr.controls)?.trim();
    const original = controls();
    const host = trigger.closest(c.actionHost);
    if (original === "" || (!original && !host)) mismatch("Could not verify the chat menu button.");
    if (original && visible(document.getElementById(original))) fail("Close the open menu first.");
    const menuParts = c.menu + ", " + c.directItem;
    const previous = new Set(all(document, menuParts).filter(visible));
    const fresh = el => !previous.has(el) && visible(el);
    report("Chat menu");
    debug.watch(thread, trigger);
    trigger.click();
    debug.mark("menu-click-returned");

    let openedMenu, items;
    function locateMenu() {
      check(true);
      if (button() !== trigger || trigger.closest(c.disabled) || controls() !== original ||
          trigger.closest(c.actionHost) !== host) fail(changed);
      // Google can open a menu with no ID outside the history panel.
      const popup = only(all(document, c.popupMenu).filter(fresh));
      const menu = original ? document.getElementById(original) : popup;
      if (!fresh(menu)) return;
      checkOwner(menu, thread);
      if ((popup && popup !== menu) || (openedMenu && openedMenu !== menu) ||
          menu.contains(trigger) || menu.querySelector(c.thread)) fail(changed);
      if (menu.id) {
        const owner = only(all(document, c.linked).filter(el => el.getAttribute(attr.controls).split(/\s+/).includes(menu.id)));
        if (only(all(document, c.identified).filter(el => el.id === menu.id)) !== menu ||
            owner !== (original ? trigger : undefined)) fail(changed);
      }
      if (dialogs().some(dialog => !dialog.contains(menu))) fail(changed);
      return menu;
    }

    function locate() {
      const menu = locateMenu();
      if (!menu) return;
      openedMenu = menu;
      // Check the whole command, even when a nested label matches the delete text.
      const candidates = all(menu, c.menuItem + ", " + c.deleteMarker).filter(fresh);
      items = innermost(candidates);
      debug.candidates(menu, items, inspect);
      const item = only(items.filter(el => {
        const info = inspect(el);
        return info.match && info.short;
      }));
      const marker = item?.closest(c.deleteMarker);
      if (!marker || marker === menu || !menu.contains(marker)) return;
      if (!original && (!item.matches(c.popupItem) || previous.has(marker) || !inspect(item).withTitle ||
          only(items.filter(el => el.closest(c.deleteMarker))) !== item)) return;
      if (candidates.some(el => el !== item && el.contains(item) && !inspect(el).match)) return;
      return item;
    }

    let commandStarted = false;
    try {
      const item = await wait(locate, c.ms.menu, () => items
        ? "Could not identify the delete command. New items — " + items.length + ". " + diagnostics(items, inspect)
        : "Google did not open a menu after the click on ⋮.", mismatch);
      await sleep(c.ms.menuReady);
      if (locate() !== item) fail(changed);
      if (preview) return;
      report("Delete command");
      const menuDialogs = new Set(dialogs());
      commandStarted = true;
      press(item);
      return menuDialogs;
    } finally {
      // An unrecognized command can leave the history aria-hidden during the next scan.
      // Never toggle a replacement menu or interfere with a pending deletion.
      if (!commandStarted) debug.mark("before-menu-cleanup");
      const menuOpen = () => visible(openedMenu) || items.some(visible);
      if (!commandStarted && openedMenu && menuOpen() && locateMenu() === openedMenu) {
        trigger.click();
        if (menuOpen()) await sleep(c.ms.menuReady);
        if (menuOpen() && locateMenu() === openedMenu) {
          const target = items.find(el => openedMenu.contains(el) && visible(el)) || openedMenu;
          target.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true
          }));
        }
        // Google can render unrelated lists while the menu closes.
        const remaining = el => fresh(el) && (el.getAttribute("role") !== "list" ||
          all(el, c.menuItem).some(item => inspect(item).match));
        await wait(() => visible(thread) && !menuOpen() && !(openedMenu.id && visible(document.getElementById(openedMenu.id))) &&
          !dialogs().length && !all(document, menuParts).some(remaining),
          c.ms.menu, "Close the Google menu and reopen the popup.");
        check();
      }
    }
  }

  function expandHistory(opening = false) {
    // At popup startup Google may create the history panel only after the click.
    const button = only(all(document, c.historyButtons(opening)).filter(el => {
      if (!ready(el) || el.closest(c.row)) return false;
      const id = el.getAttribute(attr.controls);
      if (id === null) {
        return el.getAttribute("aria-expanded") !== "true" && (opening || document.querySelector(c.panel));
      }
      const target = document.getElementById(id);
      return target ? target.matches(c.panel) && !visible(target) : id === c.panelId;
    }));
    if (!button) return false;
    press(button);
    return true;
  }

  function withoutThread(href) {
    const url = new URL(href);
    if (url.searchParams.getAll("mtid").length > 1) fail(changed);
    url.searchParams.delete("mtid");
    return url.href;
  }

  async function processThread(expected, preview, report, job = null, history = null) {
    const href = job ? job.href : location.href;
    const active = job?.activeId === expected.id;
    function context(verifying = false) {
      if (job ? job.invalidated : document.hidden) fail(changed);
      if (!isAimURL(href)) fail(changed);
      if (location.href === href) return;
      if (!verifying || !active || withoutThread(location.href) !== withoutThread(href)) fail(changed);
    }

    debug.begin(preview ? "preview" : "delete", expected, job);
    report("Find chat");
    let expanded = false;
    const containsAll = (ids, entries) => entries.every(entry => ids.has(entry.id));
    const locate = (required = null) => wait(() => {
      context();
      if (dialogs().length) fail("Close the Google dialog.");
      const root = findPanel();
      const thread = root && selectedThread(root, expected.id);
      if (visible(thread)) {
        verify(thread);
        if (required) {
          const ids = new Set(all(root, c.thread).map(threadId));
          if (!containsAll(ids, required)) return;
        }
        return { root, thread };
      }
      if (!root && !expanded) expanded = expandHistory();
    }, c.ms.panel, required
      ? "The history is incomplete after scrolling. Refresh the list and check your selection."
      : "The selected chat is unavailable. Expand the history panel and reopen the popup.");

    function verify(thread) {
      const current = readThread(thread);
      if (current?.id !== expected.id || current.title !== expected.title || current.pinned !== expected.pinned) fail(changed);
    }

    // Scrolling can replace the link or the entire sidebar. Rebind only before opening a menu.
    const initial = await locate();
    if (!preview && !history) history = snapshot(initial.root);
    initial.thread.scrollIntoView({ block: "nearest", behavior: "instant" });
    // Allow a scroll handler and its next-frame redraw to run. Frames can pause in hidden tabs.
    if (!document.hidden && window.requestAnimationFrame) {
      const redraw = new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      await Promise.race([redraw, sleep(c.ms.scroll)]);
    }
    const { root, thread } = await locate(history);

    // A modal can hide the panel from assistive technology while the row stays on screen.
    function check(overlay = false) {
      context();
      if (!root.isConnected || !root.matches(c.panel) || selectedThread(root, expected.id) !== thread) fail(changed);
      if (overlay ? !rendered(thread) : !visible(thread) || findPanel() !== root) fail(changed);
      verify(thread);
    }

    check();
    const inspect = actionMatcher(c.deleteLabels, expected.title);
    const menuDialogs = await useChatMenu(thread, check, inspect, report, preview);
    if (preview) return;

    // A detached node alone cannot distinguish deletion from an unloaded page.
    const retained = history.filter(entry => entry.id !== expected.id);
    let sawRemoval = false;
    function removed() {
      context(true);
      if (dialogs().length) return false;
      const current = findPanel();
      if (!current || current.matches(c.pending) || all(current, c.pending).some(visible)) return false;
      // Do not mistake the outer container of a hidden panel for a replacement.
      if (current !== root && (root.isConnected || (!active && !retained.length))) return false;
      const ids = new Set(all(current, c.thread).map(threadId));
      if (thread.isConnected || ids.has(expected.id)) {
        if (sawRemoval) fail("The chat reappeared. Check your history.");
        return false;
      }
      if (!containsAll(ids, retained)) return false;
      sawRemoval = true;
      return true;
    }

    let sawDialog = false;
    function findConfirm() {
      const dialog = only(dialogs().filter(el => !menuDialogs.has(el)));
      if (!dialog) return removed();
      sawDialog = true;
      check(true);
      return action(dialog, c.confirm, inspect);
    }
    const confirm = await wait(findConfirm, c.ms.dialog, () => sawDialog
      ? "The dialog is open, but the confirmation button is unavailable."
      : "Google did not open a dialog. Could not verify chat removal.", mismatch);
    if (confirm !== true) {
      report("Google confirmation");
      // The button can appear before Google attaches its click handler.
      await sleep(c.ms.confirmReady);
      if (findConfirm() !== confirm) fail(changed);
      press(confirm);
    }
    report("Verify removal");
    // A redraw can interrupt the settling interval. Wait for a complete list again,
    // but never repeat a command or accept a restored target.
    let stableSince;
    return wait(() => {
      if (!removed()) {
        stableSince = undefined;
        return false;
      }
      stableSince ??= Date.now();
      if (Date.now() - stableSince >= c.ms.settle) return snapshot(panel(), retained);
    }, c.ms.removal + c.ms.settle, "Could not verify chat removal. Check your history before trying again.");
  }

  async function more() {
    const root = panel();
    const rows = [...scan(root).values()];
    const button = action(root, c.more, actionMatcher(c.moreLabels));
    if (button) press(button);
    else rows.at(-1)?.thread.scrollIntoView({ block: "end", behavior: "instant" });
    await sleep(c.ms.load);
    return snapshot();
  }

  let busy = false;
  let last = null;
  let batch = null;
  let serial = 0;

  const debug = globalThis.createAimDebug({ c, visible, threadId, readThread });

  function record(step) {
    last.steps.push(step);
    debug.stage(step);
  }

  function progress() {
    if (!batch) return null;
    const { id, kind, running, stopping, done, total, error, limited } = batch;
    const report = { id, kind, running, stopping, done, total, error, limited };
    if (kind === "export") report.skipped = batch.skipped;
    return report;
  }

  // Do not resume a batch when Firefox restores the page from its cache.
  window.addEventListener("pagehide", () => {
    if (batch?.running) batch.invalidated = true;
  });

  async function loadHistory(job) {
    const { maxSteps, idleSteps } = c.loading;
    let previous = snapshot();
    let idle = 0;
    job.done = previous.length;
    for (let i = 0; i < maxSteps && idle < idleSteps && !job.stopping; i++) {
      if (job.invalidated || job.href !== location.href) fail(changed);
      const next = await more();
      if (job.invalidated || job.href !== location.href) fail(changed);
      const ids = new Set(next.map(t => t.id));
      if (previous.some(t => !ids.has(t.id))) fail("Google replaced part of the list. Your selection was cleared.");
      idle = next.length === previous.length ? idle + 1 : 0;
      previous = next;
      job.done = next.length;
    }
    job.limited = !job.stopping && idle < idleSteps;
  }

  async function readChat(job, expected) {
    const root = findPanel();
    let thread = root && selectedThread(root, expected.id);
    // Narrow layouts can close the history panel when a chat opens.
    if (!root && !dialogs().length && expandHistory()) {
      thread = await wait(() => {
        if (job.invalidated || !isAimURL(location.href)) fail(changed);
        const current = findPanel();
        const match = current && selectedThread(current, expected.id);
        if (visible(match)) return match;
      }, c.ms.panel);
    }
    const entry = thread && readThread(thread);
    if (!entry || entry.id !== expected.id) fail("Chat not in the history panel. Refresh the list.");
    if (norm(entry.title) !== norm(expected.title)) fail("Chat title changed. Refresh the list.");

    const { shown } = AIM_EXPORT;
    let reason, detail;
    function current() {
      reason = null;
      const answers = all(document, c.answer).filter(shown);
      // One conversation may have a separate turn root for each question.
      const hosts = all(document, c.conversation).filter(el => answers.length && answers.every(a => el.contains(a)));
      const session = answers[0]?.closest(c.session);
      const root = only(innermost(hosts)) || (session && answers.every(a => session.contains(a)) ? session : null);
      if (!root) {
        detail = (answers.length ? "No common chat container." : "No answer found.") + " Turns " + all(document, c.turn).length +
          ", prompts " + all(document, c.prompt).length + ", answers " + all(document, c.answer).length + ".";
        return;
      }
      const ids = activeIds();
      const sessions = [root, ...all(root, c.session)];
      for (const el of sessions) {
        const id = el.getAttribute(attr.session);
        if (id && shown(el)) ids.add(id.trim());
      }
      if (ids.size === 1 && ids.has(expected.id)) return root;
      if (ids.size) reason = "Chat ID mismatch. The page still shows another chat.";
      else detail = "No active chat ID found.";
    }

    // The sidebar and URL can switch before Google replaces the old answer.
    const previous = new Set();
    const active = activeIds();
    if (!(active.size === 1 && active.has(expected.id)) && !current()) {
      if (dialogs().length) fail("Close the Google dialog.");
      if (!ready(entry.thread)) fail("The chat button is unavailable.");
      if (entry.thread.closest([c.trigger, c.actionHost, c.directItem].join(", "))) {
        mismatch("The chat button matches a menu control.");
      }
      const link = entry.thread.closest(c.link);
      if (link) {
        const url = new URL(link.getAttribute("href"), location.href);
        if (!isAimURL(url.href) || !c.paths.includes(url.pathname) ||
            url.origin !== new URL(location.href).origin || link.target === "_blank") {
          fail("The link does not open in this Google AI Mode tab.");
        }
      }
      for (const el of all(document, c.answer).filter(shown)) {
        if (el.textContent.trim()) previous.add(el.textContent);
      }
      press(entry.thread);
    }
    let text, since;
    return wait(() => {
      if (job.invalidated || !isAimURL(location.href)) fail(changed);
      const root = current();
      if (!root) {
        text = null;
        return;
      }
      const pending = root.matches(c.pending) || all(root, c.pending).some(el =>
        shown(el) && (el.closest(c.turn) || el.closest(c.answer) || el.querySelector(c.answer)));
      if (pending || all(root, c.answer).some(el => shown(el) && previous.has(el.textContent) &&
          el.closest(c.session)?.getAttribute(attr.session) !== expected.id)) {
        reason = pending ? "The answer is still loading." : "The previous answer is still visible.";
        text = null;
        return;
      }
      const next = AIM_EXPORT.read(root, expected.title);
      if (next) reason = "The chat is still changing.";
      if (!next || next !== text) {
        if (!next) detail = "Incomplete conversation. Prompts " +
          all(root, c.prompt).length + ", answers " + all(root, c.answer).length + ".";
        text = next;
        since = Date.now();
      } else if (Date.now() - since >= c.ms.chatReady) return next;
    }, c.ms.chat, () => reason || mismatch(detail));
  }

  async function exportChats(job, items) {
    const files = [];
    for (const thread of items) {
      if (job.stopping) break;
      if (job.invalidated || !isAimURL(location.href)) fail(changed);
      const number = job.done + 1;
      try {
        const text = await readChat(job, thread);
        const name = AIM_EXPORT.filename(thread.title, job.total > 1 ? number : 0);
        files.push({ name, text });
      } catch (error) {
        if (job.invalidated || !isAimURL(location.href)) fail(changed);
        job.skipped.push("#" + number + " — " + errorText(error));
      }
      job.done++;
    }
    if (files.length) await AIM_EXPORT.download(files, job.total > 1);
  }

  async function executeBatch(job, items, history) {
    const completed = new Set();
    try {
      if (job.kind === "load") return await loadHistory(job);
      if (job.kind === "export") return await exportChats(job, items);
      if (job.kind !== "delete") fail("Unknown command.");
      for (const thread of items) {
        if (job.stopping) break;
        if (job.invalidated || job.href !== location.href) fail(changed);
        last = { preview: false, steps: [], state: "running" };
        const rows = await processThread(thread, false, record, job, history);
        const returned = rows.filter(t => completed.has(t.id));
        if (returned.length) {
          job.done -= returned.length;
          fail("The chat reappeared. Check your history.");
        }
        if (thread.id === job.activeId && rows.length !== history.length - 1) fail(changed);
        history = rows;
        completed.add(thread.id);
        job.done++;
        debug.finish();
        last.state = "done";
      }
    } catch (error) {
      if (job.kind !== "export") debug.failure(error, job.kind);
      if (last && job.kind === "delete") last.state = "stopped";
      const step = job.kind === "delete" && last?.steps.at(-1);
      job.error = errorText(error, step);
    } finally {
      job.running = false;
      job.href = null;
      job.activeId = null;
      busy = false;
    }
  }

  function selection(threads, history) {
    if (!Array.isArray(threads) || !threads.length) fail("Select at least one chat.");
    // Export checks each row when it opens, so one missing chat does not cancel the rest.
    const available = history && new Map(history.map(entry => [entry.id, entry]));
    const seen = new Set();
    return threads.map(({ id, title, pinned }) => {
      if (!id || seen.has(id)) fail(changed);
      if (available) checkEntry(available, { id, title, pinned });
      seen.add(id);
      return { id, title, pinned };
    });
  }

  function startBatch(message) {
    if (!isAimURL(location.href) || document.hidden) fail("Switch to the Google AI Mode tab.");
    const kind = message.op === "start" ? "delete" : message.op;
    const history = kind === "delete" ? snapshot() : null;
    const items = kind === "load" ? [] : selection(message.threads, history);
    const activeId = kind === "delete" ? activeChatId() : null;
    if (kind === "delete" && message.activeId !== undefined && message.activeId !== activeId) fail(changed);
    if (activeId) items.sort((a, b) => (a.id === activeId) - (b.id === activeId));
    if (kind !== "export") last = null;
    batch = {
      id: ++serial, kind, href: location.href, activeId, running: true, stopping: false,
      invalidated: false, done: 0, total: items.length, error: ""
    };
    if (kind === "export") batch.skipped = [];
    busy = true;
    void executeBatch(batch, items, history);
    return { batch: progress(), report: last };
  }

  async function run(message) {
    // The popup must be able to save a log while a batch is running or the panel is hidden.
    if (message.op === "debug") return debug.control(message.action);
    if (message.op === "report") return { report: last, batch: progress() };
    if (message.op === "stop") {
      if (batch?.running && batch.id === message.id) {
        if (batch.kind !== "export") debug.mark("stop-requested");
        batch.stopping = true;
      }
      return { batch: progress(), report: last };
    }
    if (message.op === "scan" && batch?.running) return { batch: progress(), report: last };
    if (busy) return { error: "Wait for the current operation to finish.", report: last };
    if ((message.op === "start" || message.op === "delete") && last?.preview && last.state === "stopped") {
      return { error: "Reopen the popup to check the Google AI Mode page." };
    }
    if (message.op === "start" || message.op === "load" || message.op === "export") {
      try { return startBatch(message); }
      catch (error) {
        if (message.op !== "export") debug.failure(error, "start");
        return { error: errorText(error) };
      }
    }
    busy = true;
    const operation = message.op === "delete" || message.op === "preview";
    if (operation) {
      if (message.op !== "preview" || batch?.kind !== "export") batch = null;
      last = { preview: message.op === "preview", steps: [], state: "running" };
    }
    try {
      if (operation) {
        const rows = await processThread(message.thread, last.preview, record);
        debug.finish();
        last.state = "done";
        return last.preview ? { menuReady: true, report: last } : { rows, report: last };
      }
      if (message.op === "more") return { rows: await more() };
      if (message.op !== "scan") fail("Unknown command.");
      if (message.opening && !document.hidden && !dialogs().length) {
        // Stop looking for a button after one click, even if the sidebar loads slowly.
        await wait(() => findPanel() || (!document.hidden && !dialogs().length && expandHistory(true)),
          c.ms.panel, "Could not find the Google AI Mode history panel or its button.", mismatch);
        await wait(findPanel, c.ms.sidebar, "Google did not show the AI Mode history panel.", mismatch);
        await wait(() => {
          const root = findPanel();
          if (root) return all(root, c.thread).some(thread => visible(thread) && readThread(thread));
        }, c.ms.panel);
      }
      const root = panel();
      const rows = snapshot(root);
      if (!rows.length && all(root, c.row + ", " + c.thread).some(visible)) mismatch("Could not read the history rows.");
      return { rows, activeId: activeChatId(), report: last, batch: progress() };
    } catch (error) {
      if (operation || message.op === "scan" || message.op === "more") debug.failure(error, message.op);
      if (operation) last.state = "stopped";
      const step = operation && last.steps.at(-1);
      return { error: errorText(error, step), report: last, batch: progress() };
    } finally {
      busy = false;
    }
  }

  browser.runtime.onMessage.addListener(message => {
    if (message?.channel === "google-ai-mode-helper-v1") return run(message);
    return undefined;
  });
  globalThis.googleAiModeHelperInstalled = true;
})();
