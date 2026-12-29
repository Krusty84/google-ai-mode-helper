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
  const restored = "The chat reappeared. Check your history.";
  class PageMismatch extends Error {}
  class MenuFailure extends Error {}
  const stopMenu = reason => { throw new MenuFailure(reason); };
  const mismatch = message => { throw new PageMismatch(message); };
  const rendered = el => el && el.isConnected &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible";
  const visible = el => rendered(el) && !el.closest(c.hidden);
  const ready = el => visible(el) && !el.closest(c.disabled);

  function errorText(error, step) {
    const detail = step ? step + ". " + error.message : error.message;
    // Only log our own fixed messages. A later scan can report a hidden panel instead.
    if (error instanceof PageMismatch || error instanceof MenuFailure ||
        (step === "Chat menu" && error.message === changed)) {
      console.warn("[Google AI Mode Helper] " + detail);
    }
    return error instanceof PageMismatch ? c.pageChanged : detail;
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

  function threadTitle(thread) {
    const heading = thread.querySelector(c.title);
    const plain = !thread.childElementCount && thread.textContent?.trim();
    // Keep line breaks inside a title together. A subtitle in the next block
    // must not enter the title. Do not infer a longer title from a popup.
    let source = heading;
    let text = (heading?.innerText || heading?.textContent || plain || "").trim();
    if (!text) {
      const lines = (thread.innerText || thread.textContent || "").trim();
      text = lines.split("\n")[0].trim();
      const first = thread.firstElementChild;
      const block = first?.innerText?.trim();
      if (block && (lines === block || lines.startsWith(block + "\n"))) {
        source = first;
        if (first.nextElementSibling || first.querySelector("br")) text = block;
      }
    }
    const ellipsis = /(?:…|\.\.\.)$/;
    const prefix = text.replace(ellipsis, "").trim();
    if (!prefix) return text;
    // Some rows omit the ellipsis but expose a full title in metadata.
    // Conflicting values cannot resolve an abbreviation.
    const titles = new Set();
    for (const el of [source, thread]) {
      for (const name of c.fullTitleAttributes) {
        const value = el?.getAttribute(name)?.trim();
        if (value?.startsWith(prefix) && !ellipsis.test(value)) titles.add(value);
      }
    }
    const [full] = titles;
    if (titles.size !== 1 || full.length <= prefix.length) return text;
    return full;
  }

  // The delete queue carries only identity and pin state. Reading titles is
  // reserved for the list and export.
  function identity(thread) {
    const id = threadId(thread);
    if (!id) return;
    const row = threadScope(thread);
    const pinned = row.matches(c.pin) || all(row, c.pin).some(el => !el.closest(c.pinExclude));
    return { id, pinned };
  }

  function readThread(thread) {
    const key = identity(thread);
    if (!key) return;
    const title = threadTitle(thread);
    return { ...key, title, thread };
  }

  function scan(root, read = readThread) {
    const rows = new Map();
    for (const thread of all(root, c.thread)) {
      if (!visible(thread)) continue;
      const entry = read(thread);
      if (!entry) continue;
      if (rows.has(entry.id)) mismatch("Duplicate chat ID. Reload the page.");
      rows.set(entry.id, entry);
    }
    return rows;
  }

  function selectedThread(root, id, job) {
    const threads = all(root, c.thread);
    if (job?.completed.size && checkReturns(job, threads)) fail(restored);
    return only(threads.filter(el => threadId(el) === id));
  }

  function snapshot(root = panel()) {
    return [...scan(root).values()].map(({ id, title, pinned }) => ({ id, title, pinned }));
  }

  function deleteSnapshot(root = panel(), retained = []) {
    const rows = scan(root, identity);
    for (const entry of retained) checkEntry(rows, entry);
    return [...rows.values()];
  }

  function checkEntry(entries, { id, pinned }) {
    if (!entries.has(id) || entries.get(id).pinned !== pinned) fail(changed);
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

  // The caption is a safety check against bulk or unknown commands.
  // Never substitute an accessible name for the visible action.
  const deleteCaptions = new Set(c.deleteLabels.map(norm));
  const bulkCaptions = new Set(c.blockedLabels.map(norm));
  function inspectDelete(el) {
    const text = actionText(el);
    const short = deleteCaptions.has(text);
    const denied = bulkCaptions.has(text);
    const enabled = ready(el);
    return { short, denied, enabled, match: enabled && short && !denied };
  }

  function moreCommand(el, includeDisabled = false) {
    const names = c.moreLabels.map(norm);
    const text = actionText(el);
    const label = norm(el.getAttribute(attr.label));
    return { match: (includeDisabled || ready(el)) && (text || label) && (!text || names.includes(text)) &&
      (!label || names.includes(label)) };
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
    control.click();
  }

  const dialogs = () => innermost(all(document, c.dialog).filter(visible));

  function diagnostics(items) {
    // Report match flags only. Accessible names can contain private chat titles.
    return items.slice(0, 10).map((el, index) => {
      const info = inspectDelete(el);
      const flags = [];
      if (el.closest(c.deleteMarker)) flags.push("deleteButton");
      if (!info.enabled) flags.push("unavailable");
      if (info.denied) flags.push("blocked");
      if (info.short) flags.push("text ✓");
      return (index + 1) + " " + (flags.join(", ") || "—");
    }).join(" · ");
  }

  function otherOwner(element, thread) {
    const owner = element.closest(c.thread);
    const row = element.closest(c.row);
    return !!((owner && owner !== thread) || (row && !row.contains(thread) && row.querySelector(c.thread)));
  }

  function checkOwner(element, thread) {
    if (otherOwner(element, thread)) fail(changed);
  }

  // Google can take a menu out of a row and reuse one confirmation dialog for
  // every chat. Collect evidence for this command only, before its click.
  function watchConfirmation(thread, host, menu, fromRow) {
    const panel = thread.closest(c.panel);
    const detached = fromRow && !panel.contains(menu);
    const hostId = host.id;
    const departures = new WeakSet();
    const conflicts = new WeakSet();
    const targetId = threadId(thread);
    function foreignOrigin(el) {
      const container = el.closest(c.actionHost);
      const session = el.closest(c.session);
      return otherOwner(el, thread) || (container && container !== host) ||
        (session && panel.contains(session) && session.getAttribute(attr.session).trim() !== targetId);
    }
    // A hidden dialog can lose its entire parent chain in a single redraw.
    for (const dialog of all(panel, c.dialog)) {
      if (foreignOrigin(dialog)) conflicts.add(dialog);
    }
    let returned = false, candidate;
    const owner = el => {
      const id = el.getAttribute("jsowner")?.trim();
      return id ? document.getElementById(id) : null;
    };
    let shared = detached && panel.contains(owner(menu));

    // Observe the exact host separately. A synchronous round trip through
    // the host may be over by the time the mutation callback runs.
    function additions(records) {
      for (const change of records) {
        for (const node of change.addedNodes) {
          if (node === menu || node.contains(menu)) returned = true;
        }
      }
    }
    function removals(records) {
      for (const change of records) {
        // The dialog already lives in the portal when this callback runs.
        // Keep evidence from its former parent, even across a neutral staging area.
        if (!change.removedNodes.length) continue;
        const conflict = conflicts.has(change.target) || foreignOrigin(change.target);
        for (const node of change.removedNodes) {
          if (node.nodeType !== 1) continue;
          for (const el of [node, ...all(node, c.dialog)]) {
            departures.add(el);
            if (conflict || foreignOrigin(el)) conflicts.add(el);
          }
        }
      }
    }
    const hostObserver = new window.MutationObserver(additions);
    const panelObserver = new window.MutationObserver(removals);
    if (detached) hostObserver.observe(host, { childList: true, subtree: true });
    panelObserver.observe(panel, { childList: true, subtree: true });

    function readyToConfirm(dialog) {
      if (candidate && candidate !== dialog) fail(changed);
      candidate = dialog;
      if (!panel.contains(host) || host.id !== hostId) fail(changed);
      checkOwner(host, thread);
      const ref = owner(dialog);
      // Only follow ID references. The heading usually belongs to the dialog
      // itself. Neither its presence nor its contents authorize a click.
      const ids = dialog.getAttribute("aria-labelledby")?.trim().split(/\s+/) || [];
      for (const el of [dialog, ref, ...ids.filter(Boolean).map(id => document.getElementById(id))]) {
        if (!el) continue;
        checkOwner(el, thread);
        const container = el.closest(c.actionHost);
        if (container && container !== host) fail(changed);
        const otherPanel = el.closest(c.panel);
        if (otherPanel && otherPanel !== panel && !otherPanel.contains(panel)) fail(changed);
      }
      for (const el of [dialog, ...all(dialog, c.thread + ", " + c.session)]) {
        if ([attr.id, attr.session].some(k => el.hasAttribute(k) &&
            el.getAttribute(k).trim() !== threadId(thread))) fail(changed);
      }
      removals(panelObserver.takeRecords());
      if (conflicts.has(dialog)) fail(changed);
      if (!detached) return true;
      additions(hostObserver.takeRecords());
      const moved = departures.has(dialog);
      // A jsowner in the history identifies a panel, never a chat. Once
      // this flow is detected, missing evidence must not select a fallback.
      shared ||= returned || moved || panel.contains(ref);
      if (!shared) return true;
      if (ref && !panel.contains(ref)) fail(changed);
      const state = !returned ? "menu-return-missing" :
        visible(menu) ? "menu-still-visible" :
        !moved ? "dialog-origin-missing" :
        !dialog.contains(document.activeElement) ? "dialog-focus-missing" :
        !panel.closest(c.hidden + ", [inert]") ? "panel-still-active" : "panel-dialog-ready";
      return state === "panel-dialog-ready";
    }

    return {
      readyToConfirm,
      stop() {
        hostObserver.disconnect();
        panelObserver.disconnect();
      }
    };
  }

  function menuButton(thread) {
    const id = c.actionPrefix + threadId(thread);
    const host = only(all(document, c.actionHost).filter(el => el.id === id));
    if (!host || !thread.closest(c.panel).contains(host)) return;
    checkOwner(host, thread);
    const controls = host.matches(c.control) ? [host] : all(host, c.control);
    const button = only(controls.filter(el => !el.closest(c.popupMenu)));
    if (!button || button.closest(c.actionHost) !== host) return;
    checkOwner(button, thread);
    return button;
  }

  // A portal can be created under the action host, then moved into <body>
  // within the same event. Keep the actual menu node as evidence of ownership.
  function watchHost(host) {
    const seen = new WeakSet(all(host, c.popupMenu));
    function record(records) {
      for (const change of records) {
        for (const el of [...change.addedNodes, ...change.removedNodes]) {
          if (el.nodeType !== 1) continue;
          if (el.matches(c.popupMenu)) seen.add(el);
          for (const menu of all(el, c.popupMenu)) seen.add(menu);
        }
      }
    }
    const observer = new window.MutationObserver(record);
    observer.observe(host, { childList: true, subtree: true });
    return {
      saw(menu) {
        record(observer.takeRecords());
        return seen.has(menu);
      },
      stop() { observer.disconnect(); }
    };
  }

  const links = el => [el.getAttribute(attr.controls), el.getAttribute("aria-owns")]
    .filter(value => value !== null).map(value => value.trim());

  // An entering menu can have its final markup before it accepts commands.
  function menuMoving(menu, item) {
    for (let el = item; el; el = el.parentElement) {
      if (el.matches('[aria-busy="true"]')) return true;
      if (el.getAnimations?.().some(animation => animation.playState === "running" &&
          Number.isFinite(animation.effect?.getComputedTiming().endTime))) return true;
      if (el === menu) break;
    }
    return false;
  }

  async function useChatMenu(thread, check, report, preview) {
    report("⋮ button");
    const button = () => menuButton(thread);
    // Hover styles can hide an explicit menu trigger even when its row has focus.
    const canOpen = el => el && !el.closest(c.hidden) && !el.closest(c.disabled) &&
      (el.matches(c.trigger) || rendered(el));
    if (!visible(button())) thread.focus({ preventScroll: true });
    let trigger = await wait(() => {
      check();
      const el = button();
      return canOpen(el) && el;
    }, c.ms.trigger, "Could not find the chat menu button.", mismatch);
    trigger.focus({ preventScroll: true });
    check();
    if (button() !== trigger || !canOpen(trigger) || dialogs().length || !rowInView(thread)) fail(changed);

    const opener = trigger;
    const popupType = opener.getAttribute("aria-haspopup");
    const host = trigger.closest(c.actionHost);
    const ownerLink = () => only([...new Set([...links(trigger), ...links(host)])]);
    let menuId = ownerLink();
    const expanded = () => trigger.getAttribute("aria-expanded") === "true" || host.getAttribute("aria-expanded") === "true";
    if (menuId === "" || /\s/.test(menuId || "")) mismatch("Could not verify the chat menu button.");
    if (expanded()) fail("Close the open menu first.");
    if (menuId && visible(document.getElementById(menuId))) fail("Close the open menu first.");
    const menuParts = c.menu + ", " + c.directItem;
    const existing = all(document, menuParts);
    const previous = new Set(existing.filter(visible));
    const fresh = el => !previous.has(el) && visible(el);
    report("Chat menu");
    const scope = threadScope(thread);
    const origin = watchHost(scope.contains(host) ? scope : host);
    let openedMenu, openedId, ownerKind, pendingOwner, items = [];
    function locateMenu() {
      thread = check(true, host);
      const current = button();
      // Keep the original action container as the anchor. Never follow a new row
      // or a new menu on the strength of a title, which need not be unique.
      if (current !== trigger) {
        if (!host?.isConnected || trigger.isConnected || !current ||
            current.tagName !== opener.tagName || current.closest(c.actionHost) !== host ||
            current.getAttribute("aria-haspopup") !== popupType) {
          stopMenu("The menu button changed. No command was sent.");
        }
        trigger = current;
      }
      const link = ownerLink();
      // Google may set the ID reference on the opening click. Never switch
      // targets or fall back to a portal when a previously seen link is lost.
      if (!openedMenu && !menuId && link && !/\s/.test(link)) menuId = link;
      if (link !== menuId || trigger.closest(c.actionHost) !== host) {
        stopMenu("The menu link changed. No command was sent.");
      }
      // A detached popup can make the whole background inert. A disabled
      // button or row is still a hard stop, and the command itself must be ready.
      const blocked = trigger.closest(c.disabled);
      if (blocked && (!blocked.hasAttribute("inert") || !blocked.contains(thread.closest(c.panel)) ||
          trigger.closest('[disabled], [aria-disabled="true"]'))) {
        stopMenu("The menu button was disabled. No command was sent.");
      }
      // Google can open a menu with no ID outside the history panel.
      const popup = only(all(document, c.popupMenu).filter(fresh));
      const menu = menuId ? document.getElementById(menuId) : popup;
      if (!fresh(menu)) return;
      checkOwner(menu, thread);
      if (openedMenu && (openedMenu !== menu || menu.id !== openedId)) stopMenu("The menu was replaced. No command was sent.");
      if ((popup && popup !== menu) || menu.contains(trigger) || menu.querySelector(c.thread)) fail(changed);
      const container = menu.closest(c.actionHost);
      if (container && container !== host) fail(changed);
      if (menu.id) {
        if (only(all(document, c.identified).filter(el => el.id === menu.id)) !== menu) fail(changed);
        const owners = all(document, c.linked).filter(el => links(el).some(ids => ids.split(/\s+/).includes(menu.id)));
        if (owners.some(el => el !== trigger && el !== host) || (menuId && !owners.length)) fail(changed);
      }
      if (dialogs().some(dialog => !dialog.contains(menu))) fail(changed);

      // aria-labelledby is an ID reference. Never compare the label's text.
      let labelled = false;
      for (const id of menu.getAttribute("aria-labelledby")?.trim().split(/\s+/) || []) {
        if (!id) continue;
        const ref = only(all(document, c.identified).filter(el => el.id === id));
        if (ref === trigger || ref === host) labelled = true;
        else if (ref?.closest(c.actionHost) || id.startsWith(c.actionPrefix)) fail(changed);
      }
      const openHosts = new Set(all(document, '[aria-expanded="true"]')
        .map(el => el.closest(c.actionHost)).filter(Boolean));
      if (!menuId && [...openHosts].some(el => el !== host)) fail(changed);
      const local = container === host || scope.contains(menu);
      const kind = menuId ? "linked" : labelled ? "labelled-by" :
        local || origin.saw(menu) ? "in-row" : expanded() ? "expanded" : null;
      // Expansion alone cannot bind a previously hidden, unrelated menu.
      if ((kind === "expanded" && existing.includes(menu)) || !kind || (ownerKind && ownerKind !== kind)) {
        if (openedMenu) stopMenu("The menu owner changed. No command was sent.");
        pendingOwner = true;
        return;
      }
      pendingOwner = false;
      ownerKind = kind;
      return menu;
    }

    function locate() {
      const menu = locateMenu();
      if (!menu) return;
      openedMenu = menu;
      openedId = menu.id;
      const candidates = all(menu, c.menuItem + ", " + c.deleteMarker).filter(fresh);
      items = innermost(candidates);

      // A marker can be the button or a boxless wrapper. Never walk upwards
      // from a decorative span into an unrelated command.
      const marker = only(all(menu, c.deleteMarker));
      if (!marker || previous.has(marker)) return;
      const item = only(items.filter(el => marker.contains(el) &&
        el.matches(c.control + ", " + c.popupItem)));
      if (!item || (!menuId && !item.matches(c.popupItem)) || !inspectDelete(item).match) return;
      checkOwner(item, thread);
      const parentMenu = item.closest(c.popupMenu);
      if ((parentMenu && parentMenu !== menu) || item.closest("[data-id]") !== marker ||
          item.closest(c.link)) fail(changed);
      if (candidates.some(el => el !== item && el.contains(item) && !inspectDelete(el).match)) return;
      if (items.some(el => el !== item && inspectDelete(el).match)) mismatch("Multiple elements match. Check the page.");
      return item;
    }

    let commandStarted = false;
    try {
      trigger.click();
      let item = await wait(locate, c.ms.menu, () => {
        if (pendingOwner) stopMenu("Could not verify the menu owner. Press Esc to close the menu.");
        return openedMenu ? "Could not identify the delete command. New items — " + items.length + ". " + diagnostics(items)
          : "Google did not open a menu after the click on ⋮.";
      }, mismatch);
      const signature = el => [el.tagName, el.getAttribute("role"), el.getAttribute("href"), actionText(el)];
      const originalItem = signature(item);
      let moving = menuMoving(openedMenu, item);
      const deadline = Date.now() + c.ms.menu;
      for (;;) {
        const owner = thread, control = trigger;
        await sleep(c.ms.menuReady);
        const current = locate();
        if (!current || (current !== item && item.isConnected) ||
            signature(current).some((value, i) => value !== originalItem[i])) {
          stopMenu("The delete command changed. No command was sent.");
        }
        // A finished animation can still have pending completion callbacks.
        // Require an idle sample on both sides of the readiness interval.
        const stillMoving = menuMoving(openedMenu, current);
        if (current === item && thread === owner && trigger === control && !moving && !stillMoving) break;
        moving = stillMoving;
        if (Date.now() >= deadline) stopMenu("The menu did not settle. No command was sent.");
        item = current;
      }
      if (preview) return;
      report("Delete command");
      const menuDialogs = new Set(dialogs());
      const guard = watchConfirmation(thread, host, openedMenu, origin.saw(openedMenu));
      commandStarted = true;
      try {
        press(item);
        return { menuDialogs, menu: openedMenu, guard };
      } catch (error) {
        guard.stop();
        throw error;
      }
    } finally {
      origin.stop();
      // An unrecognized command can leave the history aria-hidden during the next scan.
      // Never toggle a replacement menu or interfere with a pending deletion.
      const menuOpen = () => visible(openedMenu) || items.some(visible);
      if (!commandStarted && openedMenu && menuOpen() && locateMenu() === openedMenu) {
        // Do not click a replacement button or a control in an inert panel.
        if (trigger === opener && !trigger.closest(c.disabled)) {
          trigger.click();
          if (menuOpen()) await sleep(c.ms.menuReady);
        }
        if (menuOpen() && locateMenu() === openedMenu) {
          const target = items.find(el => openedMenu.contains(el) && visible(el)) || openedMenu;
          target.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true
          }));
        }
        // Google can render unrelated lists while the menu closes.
        const remaining = el => fresh(el) && (el.getAttribute("role") !== "list" ||
          all(el, c.menuItem).some(item => inspectDelete(item).match));
        await wait(() => visible(thread) && !menuOpen() && !(openedMenu.id && visible(document.getElementById(openedMenu.id))) &&
          !dialogs().length && !all(document, menuParts).some(remaining),
          c.ms.menu, "Close the Google menu and reopen the popup.");
        check();
      }
    }
  }

  // The outer container may appear before the list exists or while it is
  // collapsed. A visible list with zero chats is already open.
  function collapsedShell(root) {
    const outer = root.closest("#" + c.panelId);
    if (!outer || all(outer, [c.historyList, c.row, c.thread].join(", ")).some(visible)) return false;
    // A nested view can be mounted before its controlled panel opens.
    return !all(outer, c.panel).some(visible) || all(document, c.expand).some(el =>
      ready(el) && !el.closest(c.row) && el.getAttribute(attr.controls) === outer.id);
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
      return target ? target.matches(c.panel) && (!visible(target) || (opening && collapsedShell(target))) : id === c.panelId;
    }));
    if (!button) return false;
    press(button);
    return true;
  }

  function hasDraft(href) {
    const query = new URL(href).searchParams.get("q") || "";
    return all(document, 'textarea, input[name="q"], input[type="search"], [contenteditable]:not([contenteditable="false"])').some(el => {
      if (!rendered(el)) return false;
      const value = el.value ?? el.textContent ?? "";
      return el.getAttribute("name") === "q" ? value !== query : !!value.trim();
    });
  }

  function canLeavePage(href, draftSeen = false) {
    if (batch && (batch.running || batch.kind !== "load")) return false;
    if (document.hidden || dialogs().length || location.href !== href) return false;
    if (all(document, c.session + ", " + c.turn).some(visible) || activeIds().size) return false;
    if (draftSeen || hasDraft(href)) fail("Save or clear the text on the Google page before opening AI Mode.");
    return true;
  }

  function openingPanel() {
    const root = findPanel();
    if (!root) return;
    const loading = historyLoading(root.closest("#" + c.panelId) || root);
    if (loading || !collapsedShell(root)) return { root, loading };
  }

  async function waitForHistory() {
    let emptySince;
    await wait(() => {
      const current = openingPanel();
      // Loading another page must not block an already readable list.
      if (current && all(current.root, c.thread).some(thread => visible(thread) && threadId(thread))) return true;
      if (!current || current.loading) {
        emptySince = undefined;
        return false;
      }
      // The loader may disappear before the first rows are attached.
      emptySince ??= Date.now();
      return Date.now() - emptySince >= c.loading.quietMs;
    }, c.loading.timeoutMs, "History is still loading. Reopen the popup to try again.");
  }

  async function openHistory(allowEntry) {
    const href = location.href;
    let draftSeen = false;
    // Stop looking for a button after one click, even if the sidebar loads slowly.
    const found = await wait(() => {
      if (openingPanel()) return true;
      if (document.hidden || dialogs().length) return false;
      // Expanding the sidebar can hide or replace the editor. Retain only a flag.
      if (allowEntry) draftSeen ||= hasDraft(href);
      return expandHistory(true);
    }, c.ms.panel);
    if (!found || !await wait(openingPanel, c.ms.sidebar)) {
      if (allowEntry && canLeavePage(href, draftSeen)) return false;
      mismatch(found ? "Google did not show the AI Mode history panel." :
        "Could not find the Google AI Mode history panel or its button.");
    }
    await waitForHistory();
    return true;
  }

  function withoutThread(href) {
    const url = new URL(href);
    if (url.searchParams.getAll("mtid").length > 1) fail(changed);
    url.searchParams.delete("mtid");
    return url.href;
  }

  // getClientRects() also includes rows clipped by a scrolling history panel.
  function rowInView(thread) {
    const rect = thread.getBoundingClientRect();
    const y = rect.top + rect.height / 2;
    if (y < 0 || y >= window.innerHeight) return false;
    for (let parent = thread.parentElement; parent; parent = parent.parentElement) {
      if (!parent.clientHeight || parent.scrollHeight <= parent.clientHeight ||
          getComputedStyle(parent).overflowY === "visible") continue;
      const top = parent.getBoundingClientRect().top + parent.clientTop;
      if (y < top || y >= top + parent.clientHeight) return false;
    }
    return true;
  }

  async function processThread(expected, preview, report, job = null, history = null) {
    // Only physical input on the Google page interrupts deletion. Let the
    // page handle it, but never send another automated click afterwards.
    const interaction = "Page interaction stopped deletion. Check your history.";
    const events = preview ? [] : ["pointerdown", "touchstart", "click", "keydown", "wheel"];
    let interrupted = false;
    function interrupt(event) {
      if (!event.isTrusted || interrupted) return;
      interrupted = true;
      if (job) {
        job.stopping = true;
        job.error = interaction;
      }
    }
    for (const type of events) window.addEventListener(type, interrupt, { capture: true, passive: true });
    try {
      return await runThread(expected, preview, report, job, history, () => {
        if (interrupted) fail(interaction);
      });
    } finally {
      for (const type of events) window.removeEventListener(type, interrupt, true);
    }
  }

  async function runThread(expected, preview, report, job, history, checkInput) {
    const href = job ? job.href : location.href;
    const active = job?.activeId === expected.id;
    function context(verifying = false) {
      if (!verifying) checkInput();
      if (job ? job.invalidated : document.hidden) fail(changed);
      if (!isAimURL(href)) fail(changed);
      if (location.href === href) return;
      if (!verifying || !active || withoutThread(location.href) !== withoutThread(href)) fail(changed);
    }

    report("Find chat");
    let expanded = false;
    const containsAll = (ids, entries) => entries.every(entry => ids.has(entry.id));
    let settling = false, sample, settleTimer, moves = 0;
    function scroll(thread) {
      moves++;
      sample = null;
      thread.scrollIntoView({ block: rowInView(thread) ? "nearest" : "center", behavior: "instant" });
    }
    const locate = (required = null) => wait(() => {
      context();
      if (dialogs().length) fail("Close the Google dialog.");
      const root = findPanel();
      const thread = root && selectedThread(root, expected.id, job);
      if (visible(thread)) {
        verify(thread);
        if (moves && !rowInView(thread)) {
          // A redraw can restore scrollTop to zero. Only retry positioning, never a click.
          settling = true;
          if (moves < 3) {
            scroll(thread);
          }
          return;
        }
        if (settling) {
          const top = thread.getBoundingClientRect().top;
          if (root.matches(c.pending) || all(root, c.pending).some(visible)) {
            sample = null;
            return;
          }
          if (sample?.thread !== thread || sample.top !== top || sample.root !== root) {
            // Time spent in a blocked event loop is not a completed redraw.
            clearTimeout(settleTimer);
            sample = { root, thread, top, stable: false };
            const current = sample;
            settleTimer = setTimeout(() => { current.stable = true; }, c.ms.scroll);
            return;
          }
          if (!sample.stable) return;
        }
        if (required) {
          const ids = new Set(all(root, c.thread).map(threadId));
          if (!containsAll(ids, required)) return;
        }
        return { root, thread };
      }
      sample = null;
      if (!root && !expanded) expanded = expandHistory();
    }, c.ms.panel, () => {
      if (moves >= 3) return "The selected row did not settle in the history panel. Check your selection.";
      return required ? "The history is incomplete after scrolling. Refresh the list and check your selection."
        : "The selected chat is unavailable. Expand the history panel and reopen the popup.";
    });

    function verify(thread) {
      const current = identity(thread);
      if (!current || current.id !== expected.id || current.pinned !== expected.pinned) fail(changed);
    }

    // A long scroll can cause a delayed redraw after the first two frames.
    const initial = await locate();
    if (!preview && !history) history = deleteSnapshot(initial.root);
    const top = initial.thread.getBoundingClientRect().top;
    const moved = event => {
      if (event.target === document || event.target.contains?.(sample?.thread || initial.thread)) {
        settling = true;
        sample = null;
      }
    };
    let target;
    document.addEventListener("scroll", moved, true);
    try {
      scroll(initial.thread);
      settling = !initial.thread.isConnected || initial.thread.getBoundingClientRect().top !== top;
      // Give WebKit a chance to deliver scroll events before timing the quiet interval.
      if (!document.hidden && window.requestAnimationFrame) {
        const redraw = new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
        await Promise.race([redraw, sleep(c.ms.scroll)]);
      }
      target = await locate(history);
    } finally {
      clearTimeout(settleTimer);
      document.removeEventListener("scroll", moved, true);
    }
    const root = target.root;
    const row = threadScope(target.thread);
    let thread = target.thread;

    // A modal can hide the panel from assistive technology while the row stays on screen.
    function check(overlay = false, host = null) {
      context();
      if (!root.isConnected || !root.matches(c.panel)) fail(changed);
      const current = selectedThread(root, expected.id, job);
      if (!current || threadScope(current) !== row || (current !== thread &&
          (thread.isConnected || !host?.isConnected || !row.contains(host)))) {
        stopMenu("The selected row changed. Check your history.");
      }
      if (overlay ? !rendered(current) : !visible(current) || findPanel() !== root) fail(changed);
      verify(current);
      thread = current;
      return thread;
    }

    check();
    const command = await useChatMenu(thread, check, report, preview);
    if (preview) return;
    const { menuDialogs, menu, guard } = command;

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
        if (sawRemoval) fail(restored);
        return false;
      }
      if (!containsAll(ids, retained)) return false;
      sawRemoval = true;
      return true;
    }

    let sawDialog = false, waitingForPanel = false;
    function findConfirm() {
      const dialog = only(dialogs().filter(el => !menuDialogs.has(el)));
      if (!dialog) {
        if (removed()) return true;
        checkInput();
        return false;
      }
      sawDialog = true;
      check(true);
      waitingForPanel = !guard.readyToConfirm(dialog);
      if (waitingForPanel) return;
      const button = action(dialog, c.confirm, inspectDelete);
      if (button) checkOwner(button, thread);
      return button;
    }
    try {
      const confirm = await wait(findConfirm, c.ms.dialog, () => {
        if (waitingForPanel) fail("Could not verify the history confirmation. Check your history.");
        if (sawDialog) return "The dialog is open, but the confirmation button is unavailable.";
        if (visible(menu)) stopMenu("The menu stayed open after one click. Check your history before retrying.");
        return "Google did not open a dialog. Could not verify chat removal.";
      }, mismatch);
      if (confirm !== true) {
        report("Google confirmation");
        // The button can appear before Google attaches its click handler.
        await sleep(c.ms.confirmReady);
        if (findConfirm() !== confirm) fail(changed);
        press(confirm);
      }
    } finally {
      guard.stop();
    }
    report("Verify removal");
    // A redraw can interrupt the settling interval. Wait for a complete list again,
    // but never repeat a command or accept a restored target.
    // The last removal has no subsequent command to catch a delayed rollback.
    const final = !job || job.stopping || job.done + 1 === job.total;
    const settle = final ? 2 * c.ms.settle : c.ms.settle;
    let stableSince;
    return wait(() => {
      if (!removed()) {
        stableSince = undefined;
        return false;
      }
      stableSince ??= Date.now();
      if (Date.now() - stableSince >= settle) return deleteSnapshot(panel(), retained);
    }, c.ms.removal + settle, "Could not verify chat removal. Check your history before trying again.");
  }

  async function more() {
    const root = panel();
    const rows = [...scan(root).values()];
    const button = action(root, c.more, moreCommand);
    if (button) press(button);
    else rows.at(-1)?.thread.scrollIntoView({ block: "end", behavior: "instant" });
    await sleep(c.ms.load);
    return snapshot();
  }

  let busy = false;
  let last = null;
  let batch = null;
  let serial = 0;

  function record(step) {
    last.steps.push(step);
  }

  // Remember IDs only in the current job. A rollback is counted once, even
  // if several reports or scans observe the same restored row.
  function reconcile(job, ids) {
    const before = job.completed.size;
    for (const id of ids) job.completed.delete(id);
    job.done = job.completed.size;
    return job.done < before;
  }

  function checkReturns(job, threads) {
    // A modal can mask the panel while restored rows are already on screen.
    const returned = threads.filter(el => job.completed.has(threadId(el)) && rendered(el));
    return returned.length && reconcile(job, returned.map(threadId));
  }

  function progress() {
    if (!batch) return null;
    if (!batch.running && batch.completed?.size && isAimURL(location.href)) {
      const panels = innermost(all(document, c.panel).filter(visible));
      if (panels.length === 1 && checkReturns(batch, all(panels[0], c.thread))) {
        batch.error ||= restored;
        if (last && !last.preview) last.state = "stopped";
      }
    }
    const { id, kind, running, stopping, done, total, error, limited } = batch;
    const report = { id, kind, running, stopping, done, total, error, limited };
    if (kind === "export") report.skipped = batch.skipped;
    return report;
  }

  // Do not resume a batch when Firefox restores the page from its cache.
  window.addEventListener("pagehide", () => {
    if (batch?.running) batch.invalidated = true;
  });

  // The loader can itself be a list item. Ignore per-chat indicators
  // such as the progress bar in a share menu.
  function historyLoading(scope) {
    return scope.matches(c.pending) || all(scope, c.pending).some(el =>
      visible(el) && !el.closest(c.thread + ", " + c.actionHost + ", " + c.popupMenu) &&
      !el.closest(c.row)?.querySelector(c.thread));
  }

  // The last row can be above the lazy-load trigger. Only adjust scrollTop
  // inside the history, including its outer container on narrow layouts.
  function historyScroller(thread, scope) {
    for (let el = thread?.parentElement; el && scope.contains(el); el = el.parentElement) {
      if (el.clientHeight && el.scrollHeight > el.clientHeight &&
          ["auto", "scroll"].includes(getComputedStyle(el).overflowY)) return el;
    }
  }

  async function loadHistory(job) {
    const { quietMs, timeoutMs } = c.loading;
    let previous = new Map(), lastGrowth = Date.now(), quietSince = lastGrowth;
    let clicked = false, retried = false;
    job.limited = false;
    for (;;) {
      if (job.invalidated || job.href !== location.href) fail(changed);
      const root = panel();
      const scope = root.closest("#" + c.panelId) || root;
      const rows = scan(root, thread => {
        const id = threadId(thread);
        return id && { id, thread };
      });
      const now = Date.now();
      for (const id of previous.keys()) {
        if (!rows.has(id)) fail("Google replaced part of the list. Your selection was cleared.");
      }
      if (rows.size > previous.size) {
        lastGrowth = quietSince = now;
        clicked = retried = false;
      }
      previous = rows;
      job.done = rows.size;
      if (job.stopping) return;
      // Only new IDs extend this deadline. A stuck spinner must not run forever.
      if (now - lastGrowth >= timeoutMs) {
        job.limited = true;
        return;
      }
      const pending = historyLoading(scope);
      const button = !pending && action(root, c.more, el => moreCommand(el, true));
      if (pending || button) {
        quietSince = now;
        // A slow response can leave the same button enabled for several polls.
        if (button && !clicked && ready(button)) {
          press(button);
          clicked = true;
        }
      } else {
        if (now - quietSince >= quietMs) return;
        const thread = [...rows.values()].at(-1)?.thread;
        const scroller = historyScroller(thread, scope);
        if (scroller) {
          const end = scroller.scrollHeight - scroller.clientHeight;
          // Returning to the same offset emits no scroll event. Leave the edge
          // once per page, then recheck the panel before scrolling back down.
          if (!retried && now > quietSince && scroller.scrollTop >= end - 1) {
            retried = true;
            const step = Math.min(scroller.clientHeight, Math.max(50, end * 0.05));
            scroller.scrollTo({ top: Math.max(0, end - step), behavior: "instant" });
            await sleep(c.ms.poll);
            continue;
          }
          scroller.scrollTo({ top: end, behavior: "instant" });
        } else {
          thread?.scrollIntoView({ block: "end", behavior: "instant" });
        }
      }
      await sleep(c.ms.load);
    }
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
      const sessions = all(root, c.session);
      for (let el = root; el; el = el.parentElement) {
        if (el.matches(c.session)) sessions.push(el);
      }
      for (const el of sessions) {
        const id = el.getAttribute(attr.session);
        if (id && shown(el)) ids.add(id.trim());
      }
      if (ids.size === 1 && ids.has(expected.id)) return root;
      if (ids.size) reason = "Chat ID mismatch. The page still shows another chat.";
      else detail = "No active chat ID found.";
    }

    // The sidebar and URL can switch before Google replaces the old answer.
    let previous;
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
      previous = AIM_EXPORT.previousChat();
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
      if (pending) {
        reason = "The answer is still loading.";
        text = null;
        return;
      }
      const next = AIM_EXPORT.read(root, expected.title, (node, question, answer) => {
        if (!previous?.(node, question, answer, expected.id)) return false;
        reason = "The previous answer is still visible.";
        return true;
      });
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
    try {
      if (job.kind === "load") return await loadHistory(job);
      if (job.kind === "export") return await exportChats(job, items);
      if (job.kind !== "delete") fail("Unknown command.");
      job.completed = new Set();
      for (const thread of items) {
        if (job.stopping) break;
        if (job.invalidated || job.href !== location.href) fail(changed);
        last = { preview: false, steps: [], state: "running" };
        const rows = await processThread(thread, false, record, job, history);
        if (job.completed.size && reconcile(job, rows.map(row => row.id))) fail(restored);
        // deleteSnapshot verified every retained ID and pin. Allow lazy-loaded rows
        // unless the open chat was the only row and no old ID remains to verify the list.
        if (thread.id === job.activeId && history.length === 1 && rows.length) fail(changed);
        history = rows;
        job.completed.add(thread.id);
        job.done++;
        last.state = "done";
      }
    } catch (error) {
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
    return threads.map(entry => {
      const { id, pinned } = entry;
      if (!id || seen.has(id)) fail(changed);
      if (available) checkEntry(available, { id, pinned });
      seen.add(id);
      return available ? { id, pinned } : { id, title: entry.title, pinned };
    });
  }

  function startBatch(message) {
    if (!isAimURL(location.href) || document.hidden) fail("Switch to the Google AI Mode tab.");
    const kind = message.op === "start" ? "delete" : message.op;
    const history = kind === "delete" ? deleteSnapshot() : null;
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
    if (message.op === "report") return { report: last, batch: progress() };
    if (message.op === "stop") {
      if (batch?.running && batch.id === message.id) {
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
        return { error: errorText(error) };
      }
    }
    busy = true;
    const operation = message.op === "delete" || message.op === "preview";
    if (operation) {
      // An automatic menu check on popup reopen must not discard rollback checks.
      if (message.op !== "preview" || (batch?.kind !== "export" && !batch?.completed?.size)) batch = null;
      last = { preview: message.op === "preview", steps: [], state: "running" };
    }
    try {
      if (operation) {
        const rows = await processThread(message.thread, last.preview, record);
        last.state = "done";
        return last.preview ? { menuReady: true, report: last } : { rows, report: last };
      }
      if (message.op === "more") return { rows: await more() };
      if (message.op === "verifyEntry") {
        const retry = "The page changed. Reopen the popup.";
        if (location.href !== message.href || document.hidden || dialogs().length) fail(retry);
        if (!openingPanel()) {
          if (!canLeavePage(message.href)) fail(retry);
          return { needsEntry: true };
        }
        await waitForHistory();
      } else if (message.op === "scan") {
        if (message.opening && !document.hidden && !dialogs().length) {
          if (!await openHistory(message.allowEntry)) return { needsEntry: true };
        }
      } else fail("Unknown command.");
      const root = panel();
      const rows = snapshot(root);
      if (!rows.length && all(root, c.row + ", " + c.thread).some(visible)) mismatch("Could not read the history rows.");
      return { rows, activeId: activeChatId(), report: last, batch: progress() };
    } catch (error) {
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
