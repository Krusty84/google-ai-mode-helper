/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { parseHTML } from "linkedom/worker";
import JSZip from "jszip";

const file = name => readFileSync(new URL("../extension/" + name, import.meta.url), "utf8");
const config = file("googleAiModeConfig.js");
const commands = file("googleAiModeCommands.js");
const driver = file("googleAiModeProcessor.js");
const url = "https://www.google.com/search?q=radio&udm=50";
const pageChanged = "Google AI Mode may have changed. Please check for extension updates.";
const historyWarning = "Chat history is unavailable.\n" + pageChanged;
const deletionWarning = "Chat deletion is disabled.\n" + pageChanged;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const row = (id, pin = false) => `<div role="listitem">
  <a data-thread-id="${id}">Одинаковое название</a>
  ${pin ? '<svg role="img" aria-label="Закреплено"></svg>' : ""}
  <div id="actions-button-${id}"><button aria-controls="menu-${id}">⋮</button></div>
</div>`;

function fixture(opts = {}) {
  const { document, Element, Event } = parseHTML(`<!doctype html><html><body>
    <div id="aim-lhs-panel-threads-view-container">
      <aside data-xid="aim-threads-view">
        <section data-xid="threads-list-root" role="list">${row("a")}${row("b", true)}${row("c")}</section>
      </aside>
    </div>
    <div role="menu" id="unrelated"><button>Удалить</button></div>
    <main>${row("outside")}</main></body></html>`);
  const log = [];
  const warnings = [];
  const list = document.querySelector("section");
  Element.prototype.getClientRects = function () { return this.hidden ? [] : [{}]; };
  Element.prototype.scrollIntoView = () => {};
  const location = { href: opts.href || url };
  let handle;
  const context = vm.createContext({
    URL, document, location, window: document.defaultView, setTimeout, clearTimeout,
    console: { warn: (...args) => warnings.push(args.join(" ")) },
    KeyboardEvent: class extends Event {
      constructor(type, init) { super(type, init); this.key = init.key; }
    },
    getComputedStyle: () => ({ visibility: "visible" }),
    browser: { runtime: { onMessage: { addListener(fn) { assert.ok(!handle); handle = fn; } } } }
  });
  vm.runInContext(config, context);
  vm.runInContext(commands, context);
  Object.assign(context.AIM_CONFIG.ms, { poll: 1, scroll: 1, panel: 55, sidebar: 100, trigger: 35, menu: 35, dialog: 40, removal: 55, menuReady: 1, confirmReady: 1, settle: 1 });
  if (!opts.loadClock) {
    context.AIM_CONFIG.ms.load = 1;
    Object.assign(context.AIM_CONFIG.loading, { quietMs: 20, timeoutMs: 100 });
  }
  vm.runInContext(driver, context);
  vm.runInContext(driver, context);
  const call = (op, thread, opening) => handle({ channel: "google-ai-mode-helper-v1", op, opening,
    ...(op === "start" || op === "export" ? { threads: thread } : op === "stop" ? { id: thread } : { thread }) });
  document.getElementById("unrelated").onclick = () => log.push("wrong");
  function bind(node) {
    const id = node.querySelector("a").getAttribute("data-thread-id");
    const trigger = node.querySelector("button");
    if (opts.unlinked) {
      trigger.removeAttribute("aria-controls");
      if (!opts.noOwner) trigger.setAttribute("aria-expanded", "false");
    }
    trigger.addEventListener("focus", () => { trigger.focused = true; });
    let openMenu;
    trigger.onclick = () => {
      if (openMenu?.isConnected) {
        log.push("close:" + id);
        if (opts.stuckMenu) return;
        openMenu.remove();
        if (opts.unlinked && !opts.noOwner) trigger.setAttribute("aria-expanded", "false");
        if (opts.maskMenu) list.parentElement.parentElement.removeAttribute("aria-hidden");
        return;
      }
      log.push("menu:" + id);
      if (opts.unlinked && !opts.noOwner) trigger.setAttribute("aria-expanded", "true");
      if (opts.focusRequired && !trigger.focused) return;
      const menu = document.createElement("div");
      menu.setAttribute("role", "menu");
      if (!opts.unlinked) menu.id = "menu-" + id;
      menu.innerHTML = '<button>Удалить все</button><button role="menuitem" data-id="deleteButton"></button>';
      menu.lastElementChild.textContent = opts.label || "Удалить";
      if (opts.unlinked) menu.lastElementChild.setAttribute("aria-label", 'Удалить цепочку "Одинаковое название"');
      if (opts.duplicate) menu.insertAdjacentHTML("beforeend", "<button>Удалить</button>");
      document.body.append(menu);
      openMenu = menu;
      if (opts.maskMenu) list.parentElement.parentElement.setAttribute("aria-hidden", "true");
      opts.onOpen?.({ node, document, location, menu });
      menu.firstElementChild.onclick = () => log.push("wrong");
      const deleteItem = menu.querySelector('[data-id="deleteButton"] button') || menu.lastElementChild;
      deleteItem.onclick = () => {
        log.push("item:" + id);
        menu.remove();
        if (opts.maskMenu) list.parentElement.parentElement.removeAttribute("aria-hidden");
        if (opts.immediate) {
          node.remove();
          return opts.onRemoved?.({ id, list, location, document });
        }
        if (opts.dialogLag) {
          list.parentElement.setAttribute("aria-hidden", "true");
          setTimeout(openDialog, 6);
        } else openDialog();
      };
      function openDialog() {
        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        dialog.innerHTML = '<button>Cancel</button><button>Delete</button>';
        document.body.append(dialog);
        if (opts.modal) list.parentElement.setAttribute("aria-hidden", "true");
        const confirm = dialog.lastElementChild;
        opts.onDialog?.({ dialog, confirm, document, node });
        confirm.onclick = () => {
          log.push("confirm:" + id);
          if (opts.animate && !confirm.hasAttribute("data-ready")) return;
          setTimeout(() => {
            dialog.remove();
            if (opts.closeLag) setTimeout(() => list.parentElement.removeAttribute("aria-hidden"), 7);
            else if (opts.modal || opts.dialogLag) list.parentElement.removeAttribute("aria-hidden");
            if (opts.hidePanel) list.parentElement.hidden = true;
            else if (!opts.stuck) {
              node.remove();
              opts.onRemoved?.({ id, list, location, document });
              if (opts.restore) setTimeout(() => list.append(node), 5);
            }
          }, opts.delay ?? 1);
        };
      };
    };
  }
  for (const node of list.children) bind(node);
  return { document, list, log, warnings, call, handle, context, location };
}

test("The popup checks the first menu once per opening without a log or manual test", async () => {
  const f = fixture();
  const view = await popup({}, f);
  for (const id of ["debug", "saveDebug", "testMenu", "debugReport"]) assert.equal(view.get(id), null);
  assert.match((await f.call("debug")).error, /Unknown command/);
  await popup({}, f);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "close:a"]);
});

test("An unrecognized command stops the queue without exposing private data", async () => {
  const secret = "PRIVATE-4207";
  const f = fixture({ maskMenu: true, unlinked: true, onOpen({menu}) {
    menu.lastElementChild.setAttribute("aria-label", "Delete https://private.test/" + secret);
    menu.lastElementChild.className = secret;
    menu.lastElementChild.setAttribute("role", secret);
  } });
  const a = f.list.querySelector("a");
  a.textContent = secret;
  a.setAttribute("data-thread-id", secret);
  f.list.querySelector("div[id]").id = "actions-button-" + secret;
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.doesNotMatch(JSON.stringify([job, f.warnings]), /PRIVATE|Одинаковое|private.test|https:|actions-button|Удалить|<button/);
});

test("Stop when a trigger is detached and the panel is hidden", async () => {
  const f = fixture({ maskMenu: true, onOpen({node}) {
    node.querySelector("button").remove();
  } });
  await f.call("start", (await f.call("scan")).rows);
  await waitForJob(f);
  assert.ok((await f.call("scan")).error);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("A progress report does not replay a click or expose chat data", async () => {
  const f = fixture({ delay: 20 });
  await f.call("start", [(await f.call("scan")).rows[0]]);
  assert.ok(!("log" in (await f.call("report"))));
  assert.equal((await waitForJob(f)).done, 1);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("The popup identifies the extension and the search field", () => {
  const { document } = parseHTML(file("main.html"));
  assert.equal(document.documentElement.lang, "en");
  assert.equal(document.getElementById("filter").getAttribute("aria-label"), "Search by title");
  assert.ok(!document.getElementById("clear"));
  assert.equal(document.querySelector("footer button:first-child").id, "load");
  assert.equal(document.title, "Google AI Mode Helper");
  assert.equal(document.querySelector("h1").textContent, document.title);
});

test("Google Search accepts regional domains with and without www", () => {
  const { isAimURL } = fixture().context;
  for (const domain of ["google.com", "google.dk", "google.de", "google.ru", "google.co.uk", "google.com.br", "google.co.jp"]) {
    assert.ok(isAimURL(`https://${domain}/search?udm=50`), domain);
    assert.ok(isAimURL(`https://www.${domain}/search/?udm=50`), domain);
  }
});

test("допустимые адреса, защита от подмены домена и обычного поиска", async () => {
  const f = fixture();
  for (const href of [url, "https://www.google.dk/search?udm=50", "https://www.google.com/search"]) {
    assert.equal(f.context.isAimURL(href), true);
  }
  for (const href of ["https://www.google.com.evil.example/search?udm=50", "https://gemini.google.com/search",
    "https://www.google.co.uk.example/search?udm=50", "https://www.google.zz/search?udm=50",
    "https://mail.google.de/search?udm=50", "https://google.de:8443/search?udm=50",
    "http://www.google.co.jp/search?udm=50", "https://notgoogle.de/search?udm=50",
    "https://www.google.com/search?udm=14", "https://google.com/?udm=2", "https://www.google.com/webhp?udm=50&udm=50",
    "https://google.com/webhp-more", "https://google.com.evil.example/", url + "&udm=2", url.replace("https:", "http:"),
    url.replace("search", "searching"), "about:debugging"]) assert.equal(f.context.isAimURL(href), false);
  f.location.href = "https://www.google.com/search?q=cat";
  f.list.parentElement.parentElement.remove();
  assert.ok((await f.call("scan")).error);
});

test("идентификаторы, одинаковые названия, закрепление и посторонняя строка", async () => {
  const f = fixture();
  const { rows } = await f.call("scan");
  assert.deepEqual(Array.from(rows, t => [t.id, t.pinned]), [["a", false], ["b", true], ["c", false]]);
  const r = await f.call("delete", rows[2]);
  assert.equal(r.error, undefined);
  assert.deepEqual(Array.from(r.rows, t => t.id), ["a", "b"]);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("Google moves the menu out of the action button container after opening it", async () => {
  const f = fixture({ unlinked: true, noOwner: true, onOpen({ node, menu, document }) {
    fiveActions({ node, menu }, { label: 'Удалить цепочку "Одинаковое название"' });
    menu.firstElementChild.insertAdjacentHTML("afterend", '<button aria-haspopup="menu">More</button>');
    node.querySelector('[id^="actions-button-"]').append(menu);
    queueMicrotask(() => document.body.append(menu));
  } });
  const picked = (await f.call("scan")).rows[0];
  const preview = await f.call("preview", picked);
  assert.equal(preview.menuReady, true, f.warnings[0]);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  assert.equal((await f.call("delete", picked)).error, undefined);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "item:a", "confirm:a"]);
});

test("A unique new Google menu works without aria-controls or a menu ID", async () => {
  const f = fixture({ unlinked: true, maskMenu: true, onOpen(info) {
    fiveActions(info, { label: 'Удалить цепочку "Одинаковое название"' });
    // The marker can be a boxless wrapper around the visible menu item.
    info.menu.lastElementChild.getClientRects = () => [];
  } });
  const picked = (await f.call("scan")).rows[2];
  assert.equal((await f.call("preview", picked)).menuReady, true);
  assert.deepEqual(f.log, ["menu:c", "close:c"]);
  assert.equal((await f.call("delete", picked)).error, undefined);
  assert.deepEqual(f.log, ["menu:c", "close:c", "menu:c", "item:c", "confirm:c"]);
});

for (const [name, change, closeMenu = false] of [
  ["a list instead of a menu", ({menu}) => menu.setAttribute("role", "list")],
  ["no menu item role", ({menu}) => menu.lastElementChild.removeAttribute("role"), true],
  ["no delete marker", ({menu}) => menu.lastElementChild.removeAttribute("data-id"), true],
  ["a second menu", ({menu}) => menu.insertAdjacentHTML("afterend", '<div role="menu"></div>')],
  ["a second trigger outside the menu", ({node}) => {
    const trigger = node.querySelector("button");
    trigger.after(trigger.cloneNode(true));
  }],
  ["two marked items", ({menu}) => menu.append(menu.lastElementChild.cloneNode(true)), true],
  ["another marked action with different text", ({menu}) => menu.firstElementChild.setAttribute("data-id", "deleteButton"), true],
  ["a foreign row", ({node, menu}) => node.nextElementSibling.append(menu)],
  ["a menu linked to a different button", ({node, menu}) => {
    menu.id = "other-menu";
    node.nextElementSibling.querySelector("button").setAttribute("aria-controls", menu.id);
  }],
  ["a changed action ID", ({node}) => node.querySelector("div").id = "actions-button-b"],
  ["a reused visible menu", ({menu, document}) => {
    document.getElementById("unrelated").replaceChildren(menu.lastElementChild);
    menu.remove();
  }]
]) test("Without aria-controls, block " + name, async () => {
  const f = fixture({ unlinked: true, onOpen: change });
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, closeMenu ? ["menu:a", "close:a"] : ["menu:a"]);
});

test("Without aria-controls, a generic menu button is insufficient", async () => {
  const f = fixture({ unlinked: true });
  const first = f.list.firstElementChild;
  first.querySelector("div").removeAttribute("id");
  first.querySelector("button").setAttribute("aria-haspopup", "menu");
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, []);
});

test("A second menu that appears before the click stops the batch", async () => {
  const f = fixture({ unlinked: true, onOpen({menu}) {
    setTimeout(() => menu.after(menu.cloneNode(true)), 3);
  } });
  f.context.AIM_CONFIG.ms.menuReady = 15;
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.ok(job.error);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("Chat IDs find the same controls without list items or fixed nesting", async () => {
  const f = fixture();
  for (const node of f.list.children) {
    node.removeAttribute("role");
    const link = node.querySelector("a");
    const wrapper = f.document.createElement("section");
    wrapper.innerHTML = "<div><div></div></div>";
    wrapper.firstElementChild.firstElementChild.append(link);
    node.append(wrapper);
  }
  const rows = (await f.call("scan")).rows;
  assert.deepEqual(Array.from(rows, t => [t.id, t.pinned]), [["a", false], ["b", true], ["c", false]]);
  assert.equal((await f.call("delete", rows[2])).error, undefined);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("An action button associated with another chat is never clicked", async () => {
  const f = fixture();
  f.list.firstElementChild.querySelector("div").id = "actions-button-b";
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, []);
});

test("A generated class alone cannot identify the active chat", async () => {
  const f = fixture();
  f.list.querySelector("a").className = "qqMZif gkM3Zc";
  assert.equal((await f.call("scan")).activeId, null);
});

test("A linked menu can open inside the selected thread container", async () => {
  const f = fixture({onOpen({node, menu}) { node.append(menu); }});
  const container = f.list.firstElementChild;
  const title = container.querySelector("a");
  title.removeAttribute("data-thread-id");
  title.setAttribute("data-thread-title", "");
  container.setAttribute("data-thread-id", "a");
  const [picked] = (await f.call("scan")).rows;
  assert.equal((await f.call("delete", picked)).error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("отсутствующий ID пропускается, повторяющийся ID блокирует операцию", async () => {
  const f = fixture();
  f.list.insertAdjacentHTML("beforeend", row(""));
  assert.equal((await f.call("scan")).rows.length, 3);
  f.list.insertAdjacentHTML("beforeend", row("a"));
  assert.ok((await f.call("scan")).error);
});

test("Изменение статуса закрепления или ID отменяет выбор", async () => {
  const f = fixture();
  const t = (await f.call("scan")).rows[0];
  for (const patch of [{ id: "a1" }, { pinned: true }]) {
    assert.ok((await f.call("delete", { ...t, ...patch })).error);
  }
  assert.deepEqual(f.log, []);
});

for (const [name, opts, closeMenu = false] of [
  ["a marker inside a bulk command", { onOpen({menu}) {
    const item = menu.lastElementChild;
    item.removeAttribute("data-id");
    item.innerHTML = '<span data-id="deleteButton">Удалить</span> все';
  } }, true],
  ["a nested label inside a marked bulk command", { onOpen({menu}) {
    menu.lastElementChild.innerHTML = '<span data-value="delete">Удалить</span> все';
  } }, true],
  ["a command without text", { onOpen({menu}) {
    menu.lastElementChild.textContent = "";
    menu.lastElementChild.setAttribute("aria-label", "Удалить");
  } }, true],
  ["no marker on the linked command", { onOpen: ({menu}) => menu.lastElementChild.removeAttribute("data-id") }, true],
  ["a marker outside the menu", { onOpen({menu}) {
    menu.lastElementChild.removeAttribute("data-id");
    menu.parentElement.setAttribute("data-id", "deleteButton");
  } }, true],
  ["duplicate menu IDs", { onOpen: ({menu}) => menu.after(menu.cloneNode(true)) }],
  ["two triggers for one menu", { onOpen: ({node}) => node.nextElementSibling.querySelector("button").setAttribute("aria-controls", "menu-a") }],
  ["пункт удаления всей истории", { label: "Delete all" }, true],
  ["два пункта удаления", { duplicate: true }, true],
  ["смена URL", { onOpen: f => { f.location.href = url.replace("50", "14"); } }],
  ["повторное использование строки", { onOpen: f => f.node.querySelector("a").setAttribute("data-thread-id", "x") }],
  ["вкладка скрыта при одиночной команде вне очереди", { onOpen: f => { f.document.hidden = true; } }]
]) test(name + " — остановка до удаления", async () => {
  const f = fixture(opts);
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, closeMenu ? ["menu:a", "close:a"] : ["menu:a"]);
});

test("уже открытый диалог не подтверждается", async () => {
  const f = fixture();
  f.document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><button>Delete</button></div>');
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, []);
});

test("параллельное удаление запрещено", async () => {
  const f = fixture({ delay: 10 });
  const { rows } = await f.call("scan");
  const pending = f.call("delete", rows[0]);
  assert.ok((await f.call("delete", rows[1])).error);
  assert.equal((await pending).error, undefined);
  assert.equal(f.log.length, 3);
});

test("нет ложного успеха и повторного клика при тайм-ауте или скрытии панели", async () => {
  for (const opts of [{ stuck: true }, { hidePanel: true }]) {
    const f = fixture(opts);
    assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
    assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
  }
});

for (const [command, label, more] of [
  ["حذف", "حذف Radio", "عرض المزيد"],
  ["मिटाएं", "Radio को मिटाएं", "और दिखाएं"],
  ["মুছুন", "Radio মুছুন", "আরও দেখুন"],
  ["Hapus", "Hapus Radio", "Tampilkan lainnya"],
  ["Xoá", "Xoá Radio", "Xem thêm"],
  ["Löschen", "Radio löschen", "Mehr anzeigen"],
  ["Eliminar", "Eliminar Radio", "Mostrar más"],
  ["删除", "删除“Radio”", "显示更多"],
  ["削除", "「Radio」を削除", "もっと見る"],
  ["삭제", "Radio 삭제", "더보기"]
]) test(`Localized menu, confirmation and history loading: ${command}`, async () => {
  const f = fixture({
    label: command,
    onOpen({menu}) { menu.lastElementChild.setAttribute("aria-label", label); },
    onDialog({confirm}) { confirm.textContent = command; }
  });
  f.list.querySelector("a").textContent = "Radio";
  const button = f.document.createElement("button");
  button.textContent = more;
  button.onclick = () => f.list.insertAdjacentHTML("beforeend", row("d"));
  f.list.parentElement.append(button);
  const { rows } = await f.call("more");
  assert.equal(rows.length, 4);
  assert.equal((await f.call("delete", rows[0])).error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("подгрузка и работа после изменения конфигурации", async () => {
  const f = fixture();
  f.context.AIM_CONFIG.moreLabels = ["Ещё чаты"];
  const button = f.document.createElement("button");
  button.textContent = "Ещё чаты";
  button.onclick = () => f.list.insertAdjacentHTML("beforeend", row("d"));
  f.list.parentElement.append(button);
  assert.equal((await f.call("more")).rows.length, 4);
  f.context.AIM_CONFIG.row = "aside section > div";
  assert.equal((await f.call("scan")).rows.length, 4);
});

async function popup(opts = {}, f = fixture(opts)) {
  const { document, Event } = parseHTML(file("main.html"));
  const copy = opts.json ? value => JSON.parse(JSON.stringify(value)) : structuredClone;
  const browser = {
    tabs: {
      query: async () => [opts.activeTab?.() ?? { id: 12, url: f.location.href, status: "complete" }],
      update: async (id, { url }) => {
        assert.equal(id, 12);
        assert.ok(opts.navigate, "Unexpected navigation");
        return opts.navigate(url);
      },
      sendMessage: async (id, msg, options) => {
        assert.equal(id, 12);
        assert.equal(options.frameId, 0);
        return copy(await (opts.currentPage?.() || f).handle(copy(msg)));
      }
    },
    scripting: {
      executeScript: async ({ files }) => {
        if (opts.denied) throw new Error("Access denied");
        if (files.includes("googleAiModeExport.js")) {
          for (const name of files) vm.runInContext(file(name), f.context);
          return;
        }
        assert.deepEqual(Array.from(files), ["googleAiModeConfig.js", "googleAiModeCommands.js", "googleAiModeProcessor.js"]);
        opts.onInstall?.();
      }
    }
  };
  const storage = opts.storage || new Map();
  const localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const ctx = vm.createContext({ document, browser, URL, setTimeout, localStorage });
  vm.runInContext(config, ctx);
  ctx.AIM_CONFIG.ms.progress = 2;
  ctx.AIM_CONFIG.ms.poll = 1;
  ctx.AIM_CONFIG.ms.navigation = 90;
  const opened = vm.runInContext(file("main.js"), ctx);
  if (!opts.observe) await opened;
  const get = id => document.getElementById(id);
  const boxes = () => [...get("list").querySelectorAll("input")];
  const choose = (index, shiftKey = false) => {
    const box = boxes()[index];
    box.checked = !box.checked;
    box.dispatchEvent(Object.assign(new Event("click"), { shiftKey }));
  };
  const selectAll = (checked = true) => {
    get("all").checked = checked;
    get("all").onchange();
  };
  return { ...f, get, choose, boxes, selectAll, opened };
}

test("An unsupported tab shows a link to Google AI Mode in a new tab", async () => {
  const { get, log } = await popup({ href: "https://example.org/" });
  const status = get("status");
  assert.equal(status.textContent, "Open Google AI Mode");
  const link = status.querySelector("a");
  assert.equal(link.href, "https://www.google.com/search?udm=50");
  assert.equal(link.target, "_blank");
  assert.equal(get("review").disabled, true);
  assert.deepEqual(log, []);
});

test("Refresh replaces the AI Mode link when the history is available again", async () => {
  const { get, location } = await popup();
  location.href = "https://www.google.com/search?udm=14";
  await get("refresh").onclick();
  assert.equal(get("status").querySelector("a")?.textContent, "Open Google AI Mode");
  location.href = url;
  await get("refresh").onclick();
  assert.equal(get("status").textContent, "");
});

test("Denied tab access leaves the history unchanged", async () => {
  const f = await popup({ denied: true });
  assert.match(f.get("status").textContent, /Access denied/);
  assert.equal(f.get("load").disabled, true);
  assert.equal(f.get("status").classList.contains("loading"), false);
  assert.equal(f.get("review").disabled, true);
  assert.equal(f.get("export").disabled, true);
  assert.deepEqual(f.log, []);
});

function exportFixture(opts = {}) {
  const f = fixture(opts);
  const { document, list, context } = f;
  const downloads = [];
  const main = document.querySelector("main");
  main.setAttribute("jsname", "coFSxe");
  const create = document.createElement.bind(document);
  document.createElement = name => {
    const element = create(name);
    if (name === "a") element.click = () => downloads.push({ name: element.getAttribute("download"), blob: context.blob });
    return element;
  };
  Object.assign(context, { Blob, TextEncoder, setImmediate, Uint8Array, ArrayBuffer,
    setTimeout: (fn, ms) => setTimeout(fn, ms === 60000 ? 0 : ms),
    URL: class extends URL {
      static createObjectURL(blob) { context.blob = blob; return "blob:test"; }
      static revokeObjectURL() {}
    }
  });
  Object.assign(context.AIM_CONFIG.ms, { chat: 180, chatReady: 8 });
  for (const link of list.querySelectorAll("a")) {
    const id = link.getAttribute("data-thread-id");
    link.onclick = () => {
      f.log.push("open:" + id);
      list.querySelector("[aria-current]")?.removeAttribute("aria-current");
      link.setAttribute("aria-current", "page");
      f.location.href = url + "&mtid=" + id;
      if (opts.open) return opts.open(main, id);
      main.innerHTML = turn(id);
    };
  }
  return { ...f, downloads, main };
}

function turn(id, body = "Answer " + id) {
  return '<div data-xid="aim-mars-turn-root" data-session-thread-id="' + id + '">' +
    '<div data-message-author-role="user"><span role="heading">Question ' + id + '</span><button>Copy</button></div>' +
    '<div data-xid="VpUvz">' + body + '</div></div>';
}

test("Export MD works without Delete and preserves turns, formatting and per-answer sources", async () => {
  const opts = { label: "Delete all", open(main, id) {
    main.innerHTML = turn(id, '<h2>План</h2><ol><li><b>Запуск</b></li><li>Проверка</li></ol>' +
      '<pre><code class="language-js">  a();\n  b();</code></pre>' +
      '<table><tr><th>A</th><th>B</th></tr><tr><td>1|2</td><td>3</td></tr></table>' +
      '<a href="https://example.org/help">Help</a><button>Copy</button><span hidden>secret</span>' +
      '<span data-citation><a href="https://example.org/doc">Doc</a></span>') +
      turn(id, '<p>Next <code>step</code></p><aside data-xid="aim-aside-initial-corroboration-container">' +
      '<a href="https://example.org/next">Next source</a></aside>');
  } };
  const f = await popup(opts, exportFixture(opts));
  assert.equal(f.get("export").disabled, true);
  f.choose(0);
  assert.equal(f.get("review").disabled, true);
  await f.get("export").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:a"]);
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  assert.equal(f.downloads[0].name, "Одинаковое название.md");
  const md = await f.downloads[0].blob.text();
  assert.deepEqual(md.trim().split(/\n+/), [
    "# Одинаковое название", "## User", "Question a", "## Google AI", "### План",
    "1. **Запуск**", "2. Проверка", "```js", "  a();", "  b();", "```",
    "| A | B |", "| --- | --- |", "| 1\\|2 | 3 |", "[Help](https://example.org/help)",
    "### Sources", "- [Doc](https://example.org/doc)", "## User", "Question a",
    "## Google AI", "Next `step`", "### Sources", "- [Next source](https://example.org/next)"
  ]);
});

for (const json of [false, true]) test("Reopened ZIP export skips stale content and keeps duplicate titles, JSON=" + json, async () => {
  const opts = { json, open(main, id) {
    if (id === "b") return;
    main.innerHTML = turn(id, "Loading");
    main.setAttribute("aria-busy", "true");
    setTimeout(() => {
      main.innerHTML = turn(id);
      main.removeAttribute("aria-busy");
    }, 22);
  } };
  const f = await popup(opts, exportFixture(opts));
  f.choose(0); f.choose(1); f.choose(2);
  f.get("filter").value = "missing";
  f.get("filter").oninput();
  const pending = f.get("export").onclick();
  assert.equal(f.get("load").hidden, true);
  assert.equal(f.get("status").classList.contains("loading"), false);
  assert.equal(f.get("progress").hidden, false);
  await wait(12);
  const reopened = await popup(opts, f);
  await pending;
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer(), { checkCRC32: true });
  const files = Object.values(zip.files);
  assert.equal(files.length, 2);
  for (const [i, id] of ["a", "c"].entries()) {
    assert.match(files[i].name, /Одинаковое название.*\.md$/);
    assert.match(await files[i].async("string"), new RegExp("Answer " + id));
  }
  assert.match(reopened.get("status").textContent, /2 of 3.*#2/s);
  assert.equal(f.log.filter(v => v.startsWith("open:")).length, 3);
  assert.ok(!f.log.some(v => /item:|confirm:/.test(v)));
  assert.doesNotMatch(JSON.stringify(await f.call("report")), /Одинаковое|Answer|Question|google.com/);
});

test("Export reopens a collapsed history panel between chats", async () => {
  const f = await popup({}, exportFixture());
  const panel = f.list.parentElement.parentElement;
  const toggle = f.document.createElement("button");
  toggle.setAttribute("aria-controls", panel.id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.onclick = () => {
    const last = f.list.lastElementChild;
    last.remove();
    panel.hidden = false;
    setTimeout(() => f.list.append(last), 5);
  };
  f.document.body.append(toggle);
  f.list.querySelector("a").addEventListener("click", () => { panel.hidden = true; });
  f.selectAll();
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 2 of 2/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:a", "open:c"]);
});

test("Export does not click an unrelated control when the history panel closes", async () => {
  const f = await popup({}, exportFixture());
  const toggle = f.document.createElement("button");
  toggle.setAttribute("aria-controls", "unrelated");
  toggle.setAttribute("aria-expanded", "false");
  toggle.onclick = () => f.log.push("wrong");
  f.document.body.append(toggle);
  f.list.querySelector("a").addEventListener("click", () => { f.list.parentElement.hidden = true; });
  f.selectAll();
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 1 of 2/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:a"]);
});

for (const successes of [0, 1]) test("Two selections with " + successes + " successful exports", async () => {
  const opts = { open(main, id) {
    if (successes && id === "a") main.innerHTML = turn(id);
  } };
  const f = await popup(opts, exportFixture(opts));
  f.selectAll();
  await f.get("export").onclick();
  assert.equal(f.downloads.length, successes);
  assert.match(f.get("status").textContent, new RegExp(successes + " of 2"));
  if (successes) {
    assert.match(f.downloads[0].name, /\.zip$/);
    const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer());
    assert.equal(Object.keys(zip.files).length, 1);
  }
});

test("Export skips a missing selection and keeps the original numbering", async () => {
  const f = await popup({}, exportFixture());
  f.selectAll();
  f.list.firstElementChild.remove();
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /1 of 2.*#1/s);
  const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files), ["2 - Одинаковое название.md"]);
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:c"]);
});

test("Stop during export finishes one chat and keeps the ZIP format", async () => {
  const f = await popup({}, exportFixture());
  f.selectAll();
  const pending = f.get("export").onclick();
  await f.get("stop").onclick();
  await pending;
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  assert.match(f.downloads[0].name, /\.zip$/);
  assert.match(f.get("status").textContent, /Stopped.*1 of 2/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:a"]);
});

test("Export uses the current chat, preserves code and collects only its cited URLs", async () => {
  const f = await popup({}, exportFixture());
  f.main.innerHTML = turn("a", '<p>Run</p><pre><code>foo\n\n\n  ```\nbar</code></pre>' +
    '<span data-citation><button data-icl-uuid="p">Source</button></span>' +
    '<!--TgQPHd|||[["p","https://example.org/a"],["q","https://example.org/b"]]-->' +
    '<a href="javascript:alert(0)">ignored</a>');
  f.choose(0);
  await f.get("export").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  const text = await f.downloads[0].blob.text();
  assert.match(text, /````\nfoo\n\n\n  ```\nbar\n````/);
  assert.match(text, /### Sources\n\n- \[example.org\]\(https:\/\/example.org\/a\)/);
  assert.doesNotMatch(text, /javascript:|example.org\/b/);
});

test("Export checks session identity and does not save a partial last turn", async () => {
  const opts = { open(main, id) {
    main.innerHTML = id === "a" ? turn("other") : turn(id) + '<div data-message-author-role="user">Still loading</div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.selectAll();
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 0);
  assert.match(f.get("status").textContent, /0 of 2.*#1.*#2/s);
});

test("Export cannot append an answer from an unrecognized turn to the previous question", async () => {
  const opts = { open(main, id) {
    main.innerHTML = turn(id) + '<div data-xid="aim-mars-turn-root">' +
      '<div>Unknown question</div><div data-message-author-role="assistant">Second answer</div></div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 0);
  assert.match(f.get("status").textContent, /0 of 1/);
});

test("Export does not click a menu command or leave Google AI Mode", async () => {
  const f = await popup({}, exportFixture());
  f.selectAll();
  f.list.firstElementChild.querySelector("a").setAttribute("href", "https://example.org/");
  f.list.lastElementChild.querySelector("a").setAttribute("data-id", "deleteButton");
  await f.get("export").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  assert.equal(f.downloads.length, 0);
});

test("Export does not follow a home page link as a chat link", async () => {
  const f = await popup({}, exportFixture());
  f.list.firstElementChild.querySelector("a").setAttribute("href", "/");
  f.list.lastElementChild.querySelector("a").setAttribute("href", "/webhp?aep=11");
  f.selectAll();
  await f.get("export").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  assert.equal(f.downloads.length, 0);
});

test("Export waits for a new answer if Google copies the old turn before the next one loads", async () => {
  const opts = { open(main, id) {
    main.innerHTML = main.innerHTML;
    setTimeout(() => { main.innerHTML = turn(id); }, 45);
  } };
  const f = await popup(opts, exportFixture(opts));
  f.main.innerHTML = turn("old").replace('data-session-thread-id="old"', "");
  f.choose(0);
  await f.get("export").onclick();
  const md = await f.downloads[0].blob.text();
  assert.match(md, /Answer a/);
  assert.doesNotMatch(md, /Answer old/);
});

for (const copy of [false, true]) test("Export waits through an early session ID change, copy=" + copy, async () => {
  const opts = { open(main, id) {
    if (copy) main.innerHTML = main.innerHTML;
    main.firstElementChild.setAttribute("data-session-thread-id", id);
    main.querySelector("button").textContent = "Copied";
    if (!copy) main.querySelector('[role="heading"]').textContent = "Question " + id;
    setTimeout(() => {
      main.querySelector('[role="heading"]').textContent = "Question " + id;
      main.querySelector('[data-xid="VpUvz"]').textContent = "Answer " + id;
    }, 45);
  } };
  const f = await popup(opts, exportFixture(opts));
  f.main.innerHTML = turn("old");
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  const md = await f.downloads[0].blob.text();
  assert.match(md, /Question a.*Answer a/s);
  assert.doesNotMatch(md, /old/);
});

test("Export skips unchanged content under a new ID and continues with the next chat", async () => {
  const opts = { open(main, id) {
    if (id === "a") main.firstElementChild.setAttribute("data-session-thread-id", id);
    else main.innerHTML = turn(id);
  } };
  const f = await popup(opts, exportFixture(opts));
  f.main.innerHTML = turn("old");
  f.choose(0);
  f.choose(2);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /1 of 2.*previous answer/is);
  const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer());
  assert.equal(Object.keys(zip.files).length, 1);
  assert.match(await Object.values(zip.files)[0].async("string"), /Answer c/);
  assert.doesNotMatch(JSON.stringify(await f.call("report")), /Question old|Answer old/);
});

test("Export allows a rebuilt turn with a different prompt and the same short answer", async () => {
  const opts = { open(main, id) { main.innerHTML = turn(id, "Yes"); } };
  const f = await popup(opts, exportFixture(opts));
  f.main.innerHTML = turn("old", "Yes");
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  assert.match(await f.downloads[0].blob.text(), /Question a.*Yes/s);
});

test("Export skips a different session above the chat container even when the sidebar and URL agree", async () => {
  const f = await popup({}, exportFixture());
  f.list.querySelector("a").setAttribute("aria-current", "page");
  f.location.href = url + "&mtid=a";
  const wrapper = f.document.createElement("div");
  wrapper.setAttribute("data-session-thread-id", "b");
  f.main.replaceWith(wrapper);
  wrapper.append(f.main);
  f.main.innerHTML = turn("b").replace('data-session-thread-id="b"', "");
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 0);
  assert.match(f.get("status").textContent, /Exported 0 of 1.*ID mismatch/s);
});

test("Export reads citation records from the matching turn outside the answer", async () => {
  const f = await popup({}, exportFixture());
  f.main.innerHTML = turn("a", '<p>One</p><button data-icl-uuid="x">Source</button>')
    .replace("</div></div>", '</div><!--TgQPHd|||[["x","https://example.org/a"]]--></div>') +
    turn("a", "Two");
  f.choose(0);
  await f.get("export").onclick();
  const md = await f.downloads[0].blob.text();
  assert.match(md, /One.*https:\/\/example.org\/a.*Two/s);
});

const spanQuestion = text => '<span jsname="eFVkfb"><span jsname="example">' + text + '</span></span>';
const markedAnswer = text => '<div data-xid="VpUvz" jsname="KFl8ub">' + text +
  '<span role="heading">Details</span><span role="heading">Notes</span><span role="heading">End</span></div>';

test("Export removes status and feedback UI without filtering answer words or URLs", async () => {
  const page = exportFixture();
  page.main.innerHTML = turn("a", '<p aria-live="polite">Скопировано в буфер обмена</p>' +
    '<a href="https://policies.google.com/privacy">Privacy</a>' +
    '<button>Copy</button><div role="status">Скопировано в буфер обмена<span>Copy failed</span></div>' +
    '<span role="tooltip">コピー</span><div role="alert">Fehler</div>' +
    '<div role="dialog">Спасибо, что сообщили нам.<a href="https://policies.google.com/privacy">Policy</a>' +
    '<span data-citation><a href="https://example.org/ui">Terms</a></span>' +
    '<button data-icl-uuid="ui">Feedback</button></div>' +
    '<!--TgQPHd|||[["ui","https://example.org/feedback"]]-->' +
    '<span data-citation><a href="https://example.org/doc">Doc<span role="tooltip">Info</span></a></span>');
  const f = await popup({}, page);
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  const md = await f.downloads[0].blob.text();
  assert.equal(md.split("## Google AI\n\n")[1], [
    "Скопировано в буфер обмена", "[Privacy](https://policies.google.com/privacy)",
    "### Sources", "- [Doc](https://example.org/doc)\n"
  ].join("\n\n"));
});

test("Export skips hidden feedback ancestors and copy announcements but keeps visible regions", () => {
  const { main, context } = exportFixture();
  context.getComputedStyle = node => ({
    display: node.classList.contains("off") ? "none" : node.style.display || "block", visibility: "visible"
  });
  vm.runInContext(file("googleAiModeExport.js"), context);
  main.innerHTML = '<div data-xid="aim-mars-turn-root">' + spanQuestion("Question") +
    '<div data-xid="VpUvz" jsname="KFl8ub"><div style="display:contents">' +
    '<div role="region">Answer</div><div role="status" aria-live="polite">' +
    '<span class="off">Copied</span><span class="off">Copy failed</span></div>' +
    '<div class="off"><div role="region" class="off"><div class="off"><div><div>Feedback</div></div>' +
    '<div><div class="off"><div><span>Shared content</span></div></div></div></div></div></div>' +
    '<div class="off"><div class="off"><div>Thanks</div><div style="display:flex"><div>' +
    '<a href="https://policies.google.com/terms">Terms</a></div></div></div></div></div></div>' +
    '<aside data-xid="aim-aside-initial-corroboration-container" class="off">' +
    '<a href="https://example.org/ref">Ref</a></aside></div>';
  const expected = "# Test\n\n## User\n\nQuestion\n\n## Google AI\n\nAnswer\n\n### Sources\n\n- [Ref](https://example.org/ref)\n";
  assert.equal(context.AIM_EXPORT.read(main, "Test"), expected);
  main.querySelector('[role="status"] span').classList.remove("off");
  assert.equal(context.AIM_EXPORT.read(main, "Test"), expected);
});

test("Export checks styles on the original elements including code, lists, tables and sources", () => {
  const { main, context } = exportFixture();
  context.getComputedStyle = node => ({
    display: node.style.display || "block", visibility: node.style.visibility || "visible", opacity: node.style.opacity
  });
  vm.runInContext(file("googleAiModeExport.js"), context);
  main.innerHTML = turn("a", '<div style="display:contents">Keep<span style="display:none">UI</span></div>' +
    '<div style="opacity:0"><a href="https://example.org/ui">UI</a></div>' +
    '<pre><code class="language-js">a<br>  b<span style="visibility:hidden">UI</span><button>UI</button></code></pre>' +
    '<ul><li style="display:none">UI</li><li>Item</li></ul>' +
    '<table><tbody hidden><tr><td>UI</td></tr></tbody><tbody><tr><td>Cell</td><td hidden>UI</td></tr></tbody></table>' +
    '<div style="display:none"><span data-citation><a href="https://example.org/ui">UI</a></span></div>');
  const before = main.innerHTML;
  const md = context.AIM_EXPORT.read(main, "Test");
  assert.match(md, /Keep.*```js\na\n  b\n```.*- Item.*\| Cell \|/s);
  assert.doesNotMatch(md, /UI|example\.org|Sources/);
  assert.equal(main.innerHTML, before);
});

test("Export ignores a feedback heading when looking for span questions in a shared turn", () => {
  const { main, context } = exportFixture();
  vm.runInContext(file("googleAiModeExport.js"), context);
  main.innerHTML = '<div data-xid="aim-mars-turn-root">' + spanQuestion("First") + markedAnswer("One") +
    '<div role="dialog"><span role="heading">Feedback</span></div>' +
    spanQuestion("Second") + markedAnswer("Two") + '</div>';
  const md = context.AIM_EXPORT.read(main, "Test");
  assert.match(md, /First.*One.*Second.*Two/s);
  assert.doesNotMatch(md, /Feedback/);
});

test("Export pairs unlabelled prompt spans and answers within one turn root", async () => {
  const page = exportFixture();
  page.list.querySelector("a").click();
  page.main.innerHTML = '<div data-xid="aim-mars-turn-root">' +
    '<div><div>' + spanQuestion("First question") + '</div></div>' + markedAnswer("First answer") +
    spanQuestion("Follow up") + markedAnswer("Second answer") + '</div>';
  const f = await popup({}, page);
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  const md = await f.downloads[0].blob.text();
  assert.deepEqual(md.split("\n").filter(line => /^## /.test(line)), ["## User", "## Google AI", "## User", "## Google AI"]);
  assert.match(md, /First question.*First answer.*### Details.*Follow up.*Second answer.*### End/s);
  assert.deepEqual(f.log, ["open:a", "menu:a", "close:a"]);
});

test("Export ignores matching spans in controls, sources and hidden content and prefers existing prompts", async () => {
  const opts = { open(main, id) {
    const question = id === "a" ? spanQuestion("Question a") :
      '<div data-message-author-role="user">Question c</div>' + spanQuestion("Unrelated");
    main.innerHTML = '<div data-xid="aim-mars-turn-root">' +
      '<button>' + spanQuestion("Control") + '</button>' +
      '<div hidden>' + spanQuestion("Hidden") + '</div>' +
      '<div data-citation>' + spanQuestion("Citation") + '</div>' +
      question + markedAnswer("Answer " + id + spanQuestion(" body")) + '</div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.selectAll();
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer());
  assert.equal(Object.keys(zip.files).length, 2);
  for (const [i, file] of Object.values(zip.files).entries()) {
    const md = await file.async("string");
    const id = i ? "c" : "a";
    assert.ok(md.includes("## User\n\nQuestion " + id + "\n\n## Google AI\n\nAnswer " + id + " body"));
    assert.doesNotMatch(md, /Control|Hidden|Citation|Unrelated/);
  }
});

test("Export does not guess missing or ambiguous questions from prompt spans", async () => {
  const page = exportFixture();
  vm.runInContext(file("googleAiModeExport.js"), page.context);
  const q = spanQuestion("Question"), a = markedAnswer("Answer");
  for (const html of [q + q + a, q + a + a, a + q, q + a + q, a, '<button>' + q + '</button>' + a]) {
    page.main.innerHTML = '<div data-xid="aim-mars-turn-root">' + html + '</div>';
    assert.equal(page.context.AIM_EXPORT.read(page.main, "Test"), undefined);
  }
  page.main.innerHTML = q + a;
  assert.equal(page.context.AIM_EXPORT.read(page.main, "Test"), undefined);
});

test("Export recognizes a session heading and a marked answer without CSS classes", async () => {
  const f = await popup({}, exportFixture());
  f.main.innerHTML = '<div data-session-thread-id="a"><div><span role="heading">Question</span></div>' +
    '<section><div data-xid="VpUvz">Answer</div></section></div>';
  f.choose(0);
  await f.get("export").onclick();
  assert.equal(f.downloads.length, 1, f.get("status").textContent);
  assert.match(await f.downloads[0].blob.text(), /## User\n\nQuestion\n\n## Google AI\n\nAnswer/);
});

test("Export reads the disabled current chat and two history chats in a shared turn root", async () => {
  const opts = { open(host, id) {
    host.innerHTML = '<div data-xid="aim-mars-turn-root" data-session-thread-id="' + id + '">' +
      '<span role="heading">Question ' + id + '</span>' +
      '<div data-streaming-container><p>First ' + id + '</p><span role="heading">Details</span></div>' +
      '<span role="heading">Follow up</span><div data-streaming-container>Last ' + id + '</div></div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  const first = f.list.querySelector("a");
  first.setAttribute("aria-current", "page");
  first.setAttribute("aria-disabled", "true");
  opts.open(f.main, "a");
  f.choose(0); f.choose(1); f.choose(2);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 3 of 3/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:b", "open:c"]);
  const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer());
  for (const [i, file] of Object.values(zip.files).entries()) {
    const id = "abc"[i];
    const md = await file.async("string");
    assert.equal(md.match(/## User\n/g).length, 2);
    assert.match(md, new RegExp("Question " + id + ".*First " + id + ".*Follow up.*Last " + id, "s"));
  }
});

test("Export uses authors after Google changes classes and adds wrappers", async () => {
  const opts = { open(main, id) {
    main.innerHTML = '<div role="main"><div data-xid="aim-mars-turn-root"><div class="new">' +
      '<div data-message-author-role="user" hidden></div><div class="wrapper">' +
      '<div data-message-author-role="user"><div>Question ' + id + '</div></div>' +
      '<div data-message-author-role="assistant"><p>Answer ' + id + '</p></div>' +
      '</div></div></div></div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.choose(0);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 1 of 1/);
  const md = await f.downloads[0].blob.text();
  assert.equal(md.slice(md.indexOf("## User")), "## User\n\nQuestion a\n\n## Google AI\n\nAnswer a\n");
});

test("Export skips a chat with only generated classes and continues with the next chat", async () => {
  const opts = { open(main, id) {
    main.innerHTML = id === "c" ? turn(id) : '<div hidden>' + turn("old") + '</div>' +
      '<div class="CKgc1d"><div class="tonYlb">Question</div><div class="mZJni">New ' + id + '</div></div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.choose(1);
  f.choose(2);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 1 of 2.*#1.*changed/is);
  const zip = await JSZip.loadAsync(await f.downloads[0].blob.arrayBuffer());
  assert.equal(Object.keys(zip.files).length, 1);
  assert.match(await Object.values(zip.files)[0].async("string"), /Answer c/);
});

test("Export reports separate row, identity and markup failures without chat data", async () => {
  const opts = { open(main, id) {
    main.innerHTML = id === "b" ? turn("different") : '<div class="CKgc1d"><div class="tonYlb">Private</div></div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.choose(0); f.choose(1); f.choose(2);
  f.list.firstElementChild.remove();
  await f.get("export").onclick();
  const status = f.get("status").textContent;
  assert.match(status, /#1.*not in the history/i);
  assert.match(status, /#2.*ID mismatch/i);
  assert.ok(status.includes("#3 — " + pageChanged));
  assert.doesNotMatch(status, /No answer found|Turns|prompts/);
  assert.match(f.warnings.at(-1), /No answer found/);
  assert.doesNotMatch(f.warnings.join(" "), /Private|different|Question|Одинаковое|google.com/);
  assert.doesNotMatch(status, /Private|different|Question|Одинаковое|google.com/);
  assert.equal(f.downloads.length, 0);
});

test("Export reads all visible turn roots and ignores an unrelated loading indicator", async () => {
  const opts = { open(main, id) {
    main.innerHTML = '<div role="progressbar"></div>' +
      '<div data-xid="aim-mars-turn-root">' + turn(id, "One") + '</div>' +
      '<div data-xid="aim-mars-turn-root">' + turn(id, "Two") + '</div>';
  } };
  const f = await popup(opts, exportFixture(opts));
  f.choose(0);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 1 of 1/);
  const md = await f.downloads[0].blob.text();
  assert.match(md, /One.*Two/s);
});

test("Export reads boxless message wrappers and ignores retained content hidden by CSS", async () => {
  const opts = { open(main, id) {
    main.innerHTML = '<div class="old-chat">' + turn("old") + '</div>' + turn(id);
    for (const el of main.querySelectorAll(".old-chat, .old-chat *, [data-xid]")) el.getClientRects = () => [];
  } };
  const f = await popup(opts, exportFixture(opts));
  f.context.getComputedStyle = el => ({
    display: el.closest(".old-chat") ? "none" : el.hasAttribute("data-xid") ? "contents" : "block",
    visibility: "visible"
  });
  f.choose(0);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 1 of 1/);
  const md = await f.downloads[0].blob.text();
  assert.match(md, /Answer a/);
  assert.doesNotMatch(md, /Answer old/);
});

test("Export waits for an already open chat while its disabled history entry loads", async () => {
  const f = await popup({}, exportFixture());
  f.location.href = url + "&mtid=a";
  f.list.querySelector("a").setAttribute("aria-disabled", "true");
  f.choose(0);
  setTimeout(() => { f.main.innerHTML = turn("a"); }, 25);
  await f.get("export").onclick();
  assert.match(f.get("status").textContent, /Exported 1 of 1/);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Opening the popup checks one menu without deleting a chat", async () => {
  const f = await popup({ immediate: true, maskMenu: true });
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  assert.equal(f.document.getElementById("menu-a"), null);
  assert.equal(f.list.children.length, 3);
  assert.equal(f.get("status").textContent, "");
  assert.equal(f.get("review").disabled, true);
  f.choose(0);
  assert.equal(f.get("review").disabled, false);
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "item:a"]);
});

test("Escape closes a chat menu that ignores a second click", async () => {
  const f = await popup({ stuckMenu: true, onOpen({menu}) {
    menu.addEventListener("keydown", event => {
      if (event.key === "Escape") menu.remove();
    });
  }});
  assert.equal(f.get("status").textContent, "");
  assert.equal(f.document.getElementById("menu-a"), null);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  f.choose(0);
  assert.equal(f.get("review").disabled, false);
});

test("A new unrelated list does not keep a closed chat menu open", async () => {
  const f = await popup({ onOpen({document}) {
    document.body.insertAdjacentHTML("beforeend", '<div role="list"><a href="/">Suggestion</a></div>');
  }});
  assert.equal(f.get("status").textContent, "");
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A replacement menu still blocks deletion after the original menu closes", async () => {
  const f = await popup({ onOpen({node, menu}) {
    // Linkedom can fire a new click listener during the opening click.
    queueMicrotask(() => node.querySelector("button").addEventListener("click", () => {
      menu.ownerDocument.body.append(menu.cloneNode(true));
    }, { once: true }));
  }});
  assert.match(f.get("pageWarning").textContent, /Close the Google menu/);
  assert.equal(f.get("review").disabled, true);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Opening the popup expands the Google sidebar and waits for the chats", async () => {
  const f = fixture();
  const panel = f.list.parentElement.parentElement;
  const sidebar = f.document.createElement("div");
  sidebar.setAttribute("data-xid", "m3fCN");
  f.document.body.append(sidebar);
  sidebar.append(panel);
  panel.hidden = true;
  const rows = [...f.list.children];
  f.list.replaceChildren();
  for (const host of [f.document.body, sidebar]) {
    const button = f.document.createElement("button");
    button.setAttribute("jsname", "JIu0P");
    button.setAttribute("aria-label", "Открыть боковую панель");
    button.onclick = () => {
      f.log.push(host === sidebar ? "expand" : "wrong");
      panel.hidden = false;
      setTimeout(() => f.list.append(...rows), 5);
    };
    host.append(button);
  }
  const view = await popup({}, f);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a"]);
  assert.equal(view.boxes().length, 3);
});

for (const href of ["https://google.com/", "https://www.google.com/webhp?aep=11", "https://www.google.com/search?udm=50"])
test("Select and delete from a collapsed history without opening a chat at " + href, async () => {
  const f = fixture({ href });
  const panel = f.list.parentElement.parentElement;
  for (const link of f.list.querySelectorAll("a")) link.onclick = () => f.log.push("opened");
  panel.remove();
  const button = f.document.createElement("button");
  button.setAttribute("aria-controls", panel.id);
  button.setAttribute("aria-expanded", "false");
  button.onclick = () => {
    f.log.push("expand");
    setTimeout(() => f.document.body.append(panel), 5);
  };
  setTimeout(() => f.document.body.append(button), 5);
  const view = await popup({}, f);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a"], view.get("status").textContent);
  assert.deepEqual(view.boxes().map(box => box.checked), [false, false, false]);
  view.choose(0);
  view.choose(2);
  view.get("review").click();
  assert.equal(f.list.children.length, 3);
  await view.get("confirm").onclick();
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a", "menu:a", "item:a", "confirm:a", "menu:c", "item:c", "confirm:c"]);
  assert.equal(f.list.querySelector("a").getAttribute("data-thread-id"), "b");
  assert.equal(view.get("status").textContent, "Removed 2 chats");
});

test("An open history on the Google home page stays open while rows load", async () => {
  const f = fixture({ href: "https://www.google.com/" });
  const panel = f.list.parentElement.parentElement;
  const button = f.document.createElement("button");
  button.setAttribute("aria-controls", panel.id);
  button.setAttribute("aria-expanded", "false");
  button.onclick = () => f.log.push("wrong");
  f.document.body.append(button);
  for (const row of f.list.children) row.hidden = true;
  setTimeout(() => { for (const row of f.list.children) row.hidden = false; }, 5);
  const view = await popup({}, f);
  assert.equal(view.boxes().length, 3);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Two controls for a collapsed history do not authorize a click", async () => {
  const f = fixture({ href: "https://google.com/" });
  const panel = f.list.parentElement.parentElement;
  panel.hidden = true;
  for (let i = 0; i < 2; i++) {
    const button = f.document.createElement("button");
    button.setAttribute("aria-controls", panel.id);
    button.setAttribute("aria-expanded", "false");
    button.onclick = () => f.log.push("wrong");
    f.document.body.append(button);
  }
  const view = await popup({}, f);
  assert.equal(view.get("pageWarning").textContent, historyWarning);
  assert.match(f.warnings[0], /Multiple elements/);
  assert.equal(view.get("review").disabled, true);
  assert.deepEqual(f.log, []);
});

test("The home page sidebar opens a hidden AI Mode panel", async () => {
  const f = fixture({ href: "https://google.com/" });
  const panel = f.list.parentElement.parentElement;
  panel.hidden = true;
  f.document.body.insertAdjacentHTML("beforeend", '<div data-lhsb="rail"><button data-lhsb="open" aria-label="Open sidebar"></button>' +
    '<button data-lhsb="new" aria-label="New chat"></button></div>');
  f.document.querySelector('[data-lhsb="new"]').onclick = () => f.log.push("wrong");
  f.document.querySelector('[data-lhsb="open"]').onclick = () => {
    f.log.push("expand");
    panel.hidden = false;
  };
  const view = await popup({}, f);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a"]);
  assert.equal(view.boxes().length, 3);
});

for (const [href, markup] of [
  ["https://google.com/", '<div data-lhsb="rail"><button data-lhsb="open" aria-label="Open sidebar"></button></div>'],
  [url, '<div data-xid="m3fCN"><button jsname="JIu0P" aria-label="Открыть боковую панель"></button></div>']
]) test("Open the sidebar once before Google creates the history panel at " + href, async () => {
  const f = fixture({ href });
  f.context.AIM_CONFIG.ms.panel = 0; // Only the separate wait after the click can find the panel.
  const panel = f.list.parentElement.parentElement;
  panel.remove();
  f.document.body.insertAdjacentHTML("beforeend", markup);
  f.document.body.lastElementChild.querySelector("button").onclick = () => {
    f.log.push("expand");
    setTimeout(() => f.document.body.append(panel), 12);
  };
  const view = await popup({}, f);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a"], view.get("status").textContent);
  assert.equal(view.boxes().length, 3);
  assert.ok(view.boxes().every(box => !box.checked));
  await popup({}, f);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a", "menu:a", "close:a"]);
});

test("Two possible sidebar buttons without a panel block the click", async () => {
  const f = fixture();
  f.list.parentElement.parentElement.remove();
  f.document.body.insertAdjacentHTML("beforeend", '<div data-lhsb="rail"><button data-lhsb="open" aria-label="Open"></button></div>' +
    '<div data-xid="m3fCN"><button jsname="JIu0P" aria-label="Open"></button></div>');
  f.document.body.addEventListener("click", () => f.log.push("wrong"));
  assert.equal((await f.call("scan", null, true)).error, pageChanged);
  assert.match(f.warnings[0], /Multiple elements/);
  assert.deepEqual(f.log, []);
});

test("A home page sidebar without history gets one empty AI Mode visit and cannot delete", async () => {
  const f = fixture({ href: "https://www.google.com/" });
  f.list.parentElement.parentElement.remove();
  f.document.body.insertAdjacentHTML("beforeend", '<div data-lhsb="rail"><button data-lhsb="open" aria-label="Open sidebar"></button>' +
    '<button data-lhsb="open" aria-label="Open" hidden></button>' +
    '<button data-lhsb="open" aria-label="Open" disabled></button>' +
    '<button data-lhsb="open" aria-label="Close" aria-expanded="true"></button>' +
    '<button data-lhsb="new" aria-label="New chat"></button></div>' +
    '<button aria-controls="unrelated" aria-expanded="false"></button>');
  f.document.body.addEventListener("click", e => f.log.push(e.target.getAttribute("data-lhsb")));
  const visits = [];
  const view = await popup({ navigate(target) {
    visits.push(target);
    f.location.href = target;
    f.document.querySelector('[data-lhsb="rail"]').remove();
  } }, f);
  assert.deepEqual(visits, ["https://www.google.com/webhp?aep=11"]);
  assert.equal(view.get("review").disabled, true);
  assert.equal(view.boxes().length, 0);
  assert.equal(view.get("pageWarning").textContent, historyWarning);
  assert.match(f.warnings[0], /history panel or its button/);
  assert.deepEqual(f.log, ["open"]);
});

for (const [source, target] of [
  ["https://www.google.com/", "https://www.google.com/webhp?aep=11"],
  ["https://www.google.com/webhp?hl=fr", "https://www.google.com/webhp?aep=11"],
  ["https://www.google.co.uk/search?q=radio&authuser=2&extra=secret", "https://www.google.co.uk/webhp?aep=11&authuser=2"],
  ["https://google.com/search?udm=50", "https://google.com/webhp?aep=11"]
]) test("Start history in the same tab from " + source, async () => {
  const first = fixture({ href: source }), second = fixture({ href: target });
  first.list.parentElement.parentElement.remove();
  first.document.body.insertAdjacentHTML("beforeend", '<input name="q"><button>AI Mode</button>');
  first.document.querySelector("input").value = new URL(source).searchParams.get("q") || "";
  first.document.body.addEventListener("click", () => first.log.push("wrong"));
  const visits = [], installs = [];
  let page = first, loading = false;
  const v = await popup({
    json: true,
    currentPage: () => page,
    activeTab: () => ({ id: 12, url: page.location.href, status: loading ? "loading" : "complete" }),
    navigate(next) {
      visits.push(next);
      loading = true;
      setTimeout(() => { page = second; loading = false; }, 5);
    },
    onInstall: () => installs.push(page.location.href)
  }, first);
  assert.deepEqual(visits, [target]);
  assert.deepEqual(installs, [source, target]);
  assert.equal(v.boxes().length, 3, v.get("status").textContent);
  assert.ok(v.boxes().every(box => !box.checked));
  assert.deepEqual(first.log, []);
  assert.deepEqual(second.log, ["menu:a", "close:a"]);
  v.choose(0);
  assert.equal(v.get("review").disabled, false);
  second.list.parentElement.parentElement.remove();
  await v.get("refresh").onclick();
  assert.equal(visits.length, 1);
  assert.equal(v.boxes().length, 0);
});

for (const state of ["hidden", "not created"]) test("Open the AI Mode list in place when it is " + state, async () => {
  const f = fixture({ href: "https://www.google.com/webhp?aep=11" });
  const inner = f.list.parentElement;
  const outer = inner.parentElement;
  if (state === "hidden") inner.hidden = true;
  else inner.remove();
  const expand = f.document.createElement("button");
  expand.setAttribute("aria-controls", outer.id);
  expand.setAttribute("aria-expanded", "false");
  expand.onclick = () => {
    f.log.push("expand");
    setTimeout(() => { inner.hidden = false; outer.append(inner); }, 5);
  };
  f.document.body.append(expand);
  const v = await popup({}, f);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a"]);
  assert.equal(v.boxes().length, 3);
});

test("A visible empty list is not a reason to toggle the panel or navigate", async () => {
  const f = fixture({ href: "https://www.google.com/" });
  const outer = f.list.parentElement.parentElement;
  f.list.replaceChildren();
  outer.replaceChildren(f.list);
  const expand = f.document.createElement("button");
  expand.setAttribute("aria-controls", outer.id);
  expand.setAttribute("aria-expanded", "false");
  expand.onclick = () => f.log.push("wrong");
  f.document.body.append(expand);
  const v = await popup({}, f);
  assert.match(v.get("status").textContent, /No chats found/);
  assert.deepEqual(f.log, []);
});

for (const [name, change] of [
  ["an unsent query", f => f.document.body.insertAdjacentHTML("beforeend", '<input name="q" value="draft">')],
  ["an edited search", f => {
    f.location.href += "search?q=original";
    f.document.body.insertAdjacentHTML("beforeend", '<textarea name="q">changed</textarea>');
  }],
  ["a draft in the editor", f => f.document.body.insertAdjacentHTML("beforeend", '<div contenteditable>draft</div>')],
  ["a live conversation", f => f.document.body.insertAdjacentHTML("beforeend", '<main data-session-thread-id="chat"></main>')],
  ["an active thread", f => { f.location.href += "?mtid=chat"; }],
  ["the AI Mode entry page", f => { f.location.href += "webhp?aep=11"; }],
  ["an open dialog", f => f.document.body.insertAdjacentHTML("beforeend", '<div role="dialog"></div>')],
  ["a hidden tab", f => { f.document.hidden = true; }]
]) test("No startup navigation with " + name, async () => {
  const f = fixture({ href: "https://www.google.com/" });
  f.list.parentElement.parentElement.remove();
  change(f);
  const visits = [];
  const v = await popup({ navigate: target => visits.push(target) }, f);
  assert.deepEqual(visits, []);
  assert.equal(v.get("review").disabled, true);
  assert.equal(v.boxes().length, 0);
});

for (const fault of ["tab switch", "new page", "lost access", "script denied", "other host", "different account", "timeout"]) {
  test("Stop safely on " + fault + " during startup", async () => {
    const f = fixture({ href: "https://www.google.com/" });
    f.list.parentElement.parentElement.remove();
    let queries = 0, installs = 0, visits = 0;
    const v = await popup({
      activeTab() {
        const tab = { id: 12, url: f.location.href, status: "complete" };
        if (++queries > 1 && fault === "tab switch") tab.id = 42;
        if (queries > 1 && fault === "new page") tab.url += "?q=other";
        if (visits && fault === "lost access") delete tab.url;
        if (visits && fault === "other host") tab.url = "https://www.google.de/webhp?aep=11";
        if (visits && fault === "different account") tab.url += "&authuser=1";
        if (visits && fault === "timeout") tab.status = "loading";
        return tab;
      },
      navigate(target) { visits++; f.location.href = target; },
      onInstall() {
        if (visits && fault === "script denied") throw new Error("Access denied");
        installs++;
      }
    }, f);
    assert.equal(visits, ["tab switch", "new page"].includes(fault) ? 0 : 1);
    assert.equal(installs, 1);
    assert.match(v.get("status").textContent, /Reopen/);
    assert.equal(v.get("review").disabled, true);
    assert.deepEqual(f.log, []);
  });
}

test("Only opening the popup can expand a sidebar without a history panel", async () => {
  const f = fixture();
  const { rows } = await f.call("scan");
  f.list.parentElement.parentElement.remove();
  f.document.body.insertAdjacentHTML("beforeend", '<div data-lhsb="rail"><button data-lhsb="open" aria-label="Open sidebar"></button></div>');
  f.document.body.addEventListener("click", () => f.log.push("wrong"));
  assert.ok((await f.call("scan")).error);
  assert.ok((await f.call("delete", rows[0])).error);
  assert.deepEqual(f.log, []);
});

test("A missing history panel does not show the previous menu failure", async () => {
  const f = await popup({ stuckMenu: true, maskMenu: true });
  assert.match(f.get("pageWarning").textContent, /Close the Google menu/);
  const reopened = await popup({}, f);
  assert.equal(reopened.get("pageWarning").textContent, historyWarning);
  assert.match(f.warnings.at(-1), /history panel/);
  assert.equal(reopened.get("review").disabled, true);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

for (const [name, opts, detail] of [
  ["a missing delete marker", { onOpen({menu}) { menu.lastElementChild.removeAttribute("data-id"); } }, /delete command/i],
  ["a bulk command", { label: "Delete all" }, /delete command/i],
  ["two delete commands", { duplicate: true }, /Multiple/],
  ["a disabled command", { onOpen({menu}) { menu.lastElementChild.disabled = true; } }, /unavailable/]
]) test("The page check blocks deletion for " + name, async () => {
  const f = await popup(opts);
  assert.ok(f.get("pageWarning").classList.contains("warning"));
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  assert.equal(f.warnings.length, 1);
  assert.match(f.warnings[0], detail);
  assert.equal(f.get("review").disabled, true);
  f.get("review").click();
  assert.equal(f.get("confirm").hidden, true);
  await f.get("confirm").onclick();
  assert.equal(f.list.children.length, 3);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A menu that stays open keeps the recovery instructions", async () => {
  const f = await popup({ stuckMenu: true });
  assert.match(f.get("pageWarning").textContent, /Close the Google menu/);
  assert.equal(f.get("review").disabled, true);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Only reopening the popup repeats the startup check after a failure", async () => {
  const opts = {};
  const f = await popup(opts);
  f.choose(0);
  opts.label = "Delete all";
  const reopened = await popup({}, f);
  assert.equal(reopened.get("pageWarning").textContent, deletionWarning);
  assert.equal(reopened.boxes().length, 3);
  const { rows } = await f.call("scan");
  assert.ok((await f.call("start", rows)).error);
  assert.ok((await f.call("delete", rows[1])).error);
  opts.label = "Delete chat";
  await reopened.get("refresh").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "close:a"]);
  assert.equal(reopened.boxes().length, 3);
  assert.equal(reopened.get("pageWarning").textContent, deletionWarning);
  assert.equal(reopened.get("review").disabled, true);
  assert.ok(reopened.boxes().every(box => !box.disabled));
  reopened.choose(0);
  assert.equal(reopened.get("review").disabled, true);
  assert.equal(reopened.get("export").disabled, false);
  assert.equal(reopened.get("pageWarning").textContent, deletionWarning);
  const recovered = await popup({}, f);
  assert.equal(recovered.get("pageWarning").textContent, "");
  assert.equal(recovered.get("status").classList.contains("warning"), false);
  recovered.choose(0);
  assert.equal(recovered.get("review").disabled, false);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "close:a", "menu:a", "close:a"]);
});

test("Refresh reads the list and clears the selection without checking a menu", async () => {
  const f = await popup();
  f.selectAll();
  f.list.firstElementChild.remove();
  const pending = f.get("refresh").onclick();
  assert.equal(f.get("status").textContent, "Loading chat history…");
  assert.ok(f.get("status").classList.contains("loading"));
  assert.equal(f.get("review").disabled, true);
  assert.equal(f.get("confirm").disabled, true);
  await pending;
  assert.equal(f.boxes().length, 2);
  assert.equal(f.get("status").textContent, "");
  assert.equal(f.get("status").classList.contains("loading"), false);
  assert.equal(f.get("review").disabled, true);
  assert.equal(f.get("review").textContent, "Delete (0)");
  f.choose(1);
  assert.equal(f.get("review").disabled, false);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A successful page check cannot authorize a changed command", async () => {
  const opts = { immediate: true };
  const f = await popup(opts);
  f.selectAll();
  f.get("review").click();
  opts.label = "Delete all";
  await f.get("confirm").onclick();
  assert.ok(f.get("status").classList.contains("warning"));
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  assert.match(f.warnings.at(-1), /Chat menu.*Could not identify the delete command/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "close:a"]);
  assert.equal(f.list.children.length, 3);
});

test("A previous export does not hide a menu mismatch when the popup reopens", async () => {
  const opts = {};
  const f = await popup(opts, exportFixture(opts));
  f.choose(0);
  await f.get("export").onclick();
  opts.label = "Delete all";
  const reopened = await popup({}, f);
  assert.equal(reopened.get("status").textContent, "Exported 1 of 1.");
  assert.equal(reopened.get("pageWarning").textContent, deletionWarning);
  assert.match(f.warnings[0], /Could not identify the delete command/);
  assert.equal(reopened.get("review").disabled, true);
});

test("An unknown confirmation button stops deletion and logs the reason", async () => {
  const f = await popup({ onDialog({confirm}) { confirm.textContent = "Unknown"; } });
  f.selectAll();
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  assert.match(f.warnings[0], /confirmation button is unavailable/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "item:a"]);
});

test("Keep the completed count if Google changes the menu during deletion", async () => {
  const f = await popup({ immediate: true, onOpen({node, menu}) {
    if (node.querySelector('[data-thread-id="c"]')) menu.remove();
  } });
  f.selectAll();
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.equal(f.get("status").textContent, "Removed 1 of 2.");
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  assert.match(f.warnings[0], /Chat menu.*did not open a menu/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "item:a", "menu:c"]);
});

test("A missing menu link during a batch stops before the next delete click", async () => {
  const f = fixture({ immediate: true, onOpen({node}) {
    if (node.querySelector('[data-thread-id="b"]')) node.querySelector("button").removeAttribute("aria-controls");
  } });
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 1);
  assert.ok(job.error);
  assert.deepEqual(f.log, ["menu:a", "item:a", "menu:b"]);
});

for (const [name, change, reason] of [
  ["a missing history panel", f => f.list.parentElement.parentElement.remove(), /history panel or its button/],
  ["unreadable rows", f => f.list.querySelectorAll("a").forEach(a => a.removeAttribute("data-thread-id")), /history rows/],
  ["a duplicate chat ID", f => f.list.insertAdjacentHTML("beforeend", row("a")), /Duplicate chat ID/],
  ["a missing menu button", f => f.list.querySelector("button").remove(), /chat menu button/]
]) test("Show the update warning for " + name, async () => {
  const f = fixture();
  change(f);
  const view = await popup({ json: true }, f);
  assert.equal(view.get("pageWarning").textContent, name === "a missing menu button" ? deletionWarning : historyWarning);
  assert.ok(view.get("pageWarning").classList.contains("warning"));
  assert.equal(view.get("review").disabled, true);
  assert.equal(f.warnings.length, 1);
  assert.match(f.warnings[0], reason);
  assert.deepEqual(f.log, []);
});

for (const [name, change] of [
  ["wrong mode", f => { f.location.href = url.replace("50", "14"); }],
  ["empty history", f => f.list.replaceChildren()],
  ["open dialog", f => f.document.body.insertAdjacentHTML("beforeend", '<div role="dialog"></div>')]
]) test("The page check stops before opening a menu for " + name, async () => {
  const f = fixture();
  change(f);
  const view = await popup({}, f);
  const notice = view.get(name === "open dialog" ? "pageWarning" : "status");
  assert.ok(notice.classList.contains("warning"));
  assert.ok(!notice.textContent.includes(pageChanged));
  if (name === "open dialog") assert.match(notice.textContent, /Close the Google dialog/);
  else assert.equal(view.get("pageWarning").textContent, "");
  assert.deepEqual(f.warnings, []);
  assert.equal(view.get("review").disabled, true);
  assert.deepEqual(f.log, []);
});

test("общий выбор, отмена подтверждения, ручной выбор закреплённого", async () => {
  const { get, boxes, log, choose, selectAll } = await popup();
  assert.equal(boxes().length, 3);
  assert.equal(get("count").textContent, "Select all (2)");
  assert.equal(get("list").querySelector("em").textContent, "Pinned");
  selectAll();
  assert.equal(get("review").textContent, "Delete (2)");
  assert.deepEqual(boxes().map(t => t.checked), [true, false, true]);
  get("review").click();
  assert.equal(get("load").hidden, true);
  assert.equal(boxes().length, 2);
  get("back").click();
  assert.equal(get("load").hidden, false);
  assert.deepEqual(log, ["menu:a", "close:a"]);
  choose(1);
  get("review").click();
  assert.match(get("status").textContent, /Pinned chats selected — 1/);
  assert.match(get("status").textContent, /You cannot undo deletion/);
  assert.equal(get("confirm").textContent, "Delete permanently (3)");
  await get("confirm").onclick();
  assert.deepEqual(log, ["menu:a", "close:a", "menu:a", "item:a", "confirm:a", "menu:b", "item:b", "confirm:b",
    "menu:c", "item:c", "confirm:c"]);
  assert.equal(get("status").textContent, "Removed 3 chats");
});

test("Select all adds visible unpinned chats and clears every selection without changing the filter", async () => {
  const f = fixture();
  f.list.querySelectorAll("a")[1].textContent = "Pinned";
  const { get, boxes, choose, selectAll } = await popup({}, f);
  choose(1);
  choose(0);
  get("filter").value = "название";
  get("filter").oninput();
  assert.equal(get("all").indeterminate, true);
  selectAll();
  assert.equal(get("all").checked, true);
  assert.equal(get("export").textContent, "Export MD (3)");
  selectAll(false);
  assert.equal(get("filter").value, "название");
  assert.deepEqual(boxes().map(t => t.checked), [false, false]);
  assert.equal(get("export").textContent, "Export MD (0)");
  assert.equal(get("review").textContent, "Delete (0)");
  assert.equal(get("export").disabled, true);
  assert.equal(get("review").disabled, true);
});

test("Select all (0) can clear hidden selections with no matches or only pinned matches", async () => {
  const f = fixture();
  f.list.querySelectorAll("a")[1].textContent = "Pinned";
  const { get, choose, selectAll } = await popup({}, f);
  for (const query of ["Pinned", "missing"]) {
    get("filter").value = "";
    get("filter").oninput();
    choose(0);
    get("filter").value = query;
    get("filter").oninput();
    assert.equal(get("count").textContent, "Select all (0)");
    assert.equal(get("all").disabled, false);
    assert.equal(get("all").checked, true);
    selectAll(false);
    assert.equal(get("all").checked, false);
    assert.equal(get("all").disabled, true);
    assert.equal(get("export").disabled, true);
    assert.equal(get("status").textContent, query === "missing" ? "No matching chats." : "");
  }
});

for (const json of [false, true]) test("Shift selection and stop after the current chat, JSON=" + json, async () => {
  const { get, choose, log, boxes } = await popup({ delay: 10, json });
  choose(0);
  choose(2, true);
  assert.deepEqual(boxes().map(t => t.checked), [true, false, true]);
  get("review").click();
  const run = get("confirm").onclick();
  get("stop").click();
  await run;
  assert.deepEqual(log, ["menu:a", "close:a", "menu:a", "item:a", "confirm:a"]);
  assert.equal(get("status").textContent, "Removed 1 chat");
});

test("Favorite filters ignore blank input, case and outer spaces", async () => {
  const { get } = await popup();
  const filter = get("filter");
  const star = get("favorite");
  assert.equal(star.disabled, true);
  filter.value = "   ";
  filter.oninput();
  assert.equal(star.disabled, true);
  filter.value = "  Python  ";
  filter.oninput();
  star.click();
  assert.equal(get("favorites").textContent, "Python");
  filter.value = "python";
  filter.oninput();
  assert.equal(star.getAttribute("aria-pressed"), "true");
  star.click();
  assert.equal(get("favorites").children.length, 0);
  assert.equal(star.getAttribute("aria-pressed"), "false");
});

test("Unavailable favorite storage does not block the title filter", async () => {
  const blocked = () => { throw new Error("Storage blocked"); };
  const { get, boxes } = await popup({ storage: { get: blocked, set: blocked } });
  assert.equal(get("favorite").hidden, false);
  get("filter").value = "Python";
  get("filter").oninput();
  get("favorite").click();
  assert.match(get("status").textContent, /Could not save/);
  assert.equal(get("favorites").children.length, 0);
  assert.equal(boxes().length, 0);
  get("filter").value = "";
  get("filter").oninput();
  assert.equal(boxes().length, 3);
});

test("Favorite filters with the same label apply and remove separate full queries", async () => {
  const opts = { storage: new Map() };
  const { get } = await popup(opts);
  for (const text of ["Как установить Docker", "Как настроить Git"]) {
    get("filter").value = text;
    get("filter").oninput();
    get("favorite").click();
  }
  const f = await popup(opts);
  f.list.querySelector("a").textContent = "Как настроить Git сегодня";
  await f.get("refresh").onclick();
  const [docker, git] = f.get("favorites").children;
  assert.equal(docker.textContent, "Как…");
  assert.equal(git.textContent, "Как…");
  assert.equal(docker.title, "Как установить Docker");
  assert.equal(git.title, "Как настроить Git");
  f.choose(1);
  docker.click();
  assert.equal(f.get("status").textContent, "No matching chats.");
  git.click();
  assert.equal(f.get("filter").value, git.title);
  assert.equal(f.get("status").textContent, "");
  assert.equal(f.boxes().length, 1);
  assert.equal(f.get("export").textContent, "Export MD (1)");
  f.get("favorite").click();
  const tags = (await popup(opts)).get("favorites");
  assert.deepEqual(Array.from(tags.children, tag => tag.title), [docker.title]);
});

test("фильтр не скрывает выбранный чат при подтверждении, название выводится как текст", async () => {
  const f = await popup();
  const { get, boxes } = f;
  f.list.querySelector("a").textContent = "<script>Test</script>";
  await get("refresh").onclick();
  assert.equal(get("list").querySelector("script"), null);
  get("filter").value = "test";
  get("filter").oninput();
  assert.equal(boxes().length, 1);
  f.selectAll();
  get("filter").value = "Одинаковое";
  get("filter").oninput();
  assert.equal(boxes().length, 2);
  get("review").click();
  assert.equal(boxes().length, 1);
  assert.match(get("list").textContent, /<script>Test/);
});

test("при тайм-ауте очередь не переходит ко второму чату", async () => {
  const { get, log, selectAll } = await popup({ stuck: true });
  selectAll();
  get("review").click();
  await get("confirm").onclick();
  assert.deepEqual(log, ["menu:a", "close:a", "menu:a", "item:a", "confirm:a"]);
  assert.match(get("status").textContent, /Could not verify chat removal/);
});

test("подгрузка сохраняет выбор и не добавляет новые чаты к удалению", async () => {
  const { get, list, boxes, choose, document } = await popup();
  assert.equal(get("load").disabled, false);
  choose(0);
  const more = document.createElement("button");
  more.textContent = "Show more";
  more.onclick = () => {
    list.insertAdjacentHTML("beforeend", row("e"));
    more.remove();
  };
  list.parentElement.append(more);
  const pending = get("load").onclick();
  assert.equal(get("load").hidden, true);
  assert.ok(get("status").classList.contains("loading"));
  assert.equal(get("progress").hidden, true);
  await pending;
  assert.equal(get("load").hidden, false);
  assert.equal(get("status").classList.contains("loading"), false);
  assert.deepEqual(boxes().map(t => t.checked), [true, false, false, false]);
});

// Advance only the page driver's clock. Use production load intervals without
// making every test wait for the full quiet period.
function loadFixture(tick) {
  const f = fixture({ loadClock: true });
  let now = 0;
  f.context.Date = { now: () => now };
  f.context.setTimeout = (fn, delay) => setImmediate(() => {
    now += delay;
    tick?.(now, f);
    fn();
  });
  return f;
}

test("Load all waits across slow pages and counts the final partial page", async () => {
  const pages = [[4600, 80], [9286, 90], [9306, 98]];
  let count = 70;
  const f = loadFixture(now => {
    while (pages.length && now >= pages[0][0]) {
      const [, end] = pages.shift();
      while (count < end) f.list.insertAdjacentHTML("beforeend", row(++count));
    }
  });
  f.list.innerHTML = Array.from({ length: count }, (_, i) => row(i + 1)).join("");
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.error, "");
  assert.equal(job.done, 98);
  assert.equal(job.limited, false);
  assert.deepEqual(f.log, []);
});

test("Load all re-enters the bottom of the history to trigger another page", async () => {
  const f = loadFixture();
  const offsets = [];
  Object.defineProperties(f.list, { clientHeight: { value: 200 }, scrollHeight: { value: 1200 } });
  f.list.scrollTop = 1000;
  f.context.getComputedStyle = el => ({ visibility: "visible", overflowY: el === f.list ? "auto" : "visible" });
  f.list.scrollTo = ({ top }) => {
    if (f.list.scrollTop === top) return;
    offsets.push(top);
    f.list.scrollTop = top;
    if (top === 1000 && offsets.length === 2) f.list.insertAdjacentHTML("beforeend", row("d"));
  };
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.done, 4, job.error);
  assert.ok(offsets[0] < 1000 && offsets[1] === 1000);
  assert.equal(f.list.scrollTop, 1000);
  assert.deepEqual(f.log, []);
});

test("Load all waits for the history spinner and never repeats a pending click", async () => {
  const f = loadFixture(now => {
    if (now >= 11000) spinner.remove();
    if (now >= 16000 && more.isConnected) {
      more.remove();
      f.list.insertAdjacentHTML("beforeend", row("d"));
    }
  });
  f.list.insertAdjacentHTML("beforeend", '<li><span role="progressbar"></span></li>');
  const spinner = f.list.lastElementChild;
  const more = f.document.createElement("button");
  more.textContent = "Show more";
  more.onclick = () => f.log.push(spinner.isConnected ? "early" : "load");
  f.list.parentElement.append(more);
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.done, 4, job.error);
  assert.deepEqual(f.log, ["load"]);
});

test("Load all reports an incomplete result for a stuck loading indicator", async () => {
  const f = loadFixture();
  f.list.setAttribute("aria-busy", "true");
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.done, 3);
  assert.equal(job.limited, true);
  assert.deepEqual(f.log, []);
});

test("Load all waits for a disabled history button and ignores unrelated progress bars", async () => {
  const f = loadFixture(now => {
    if (now >= 10500) more.disabled = false;
  });
  f.list.querySelector("div[id]").insertAdjacentHTML("beforeend", '<div role="progressbar"></div>');
  f.list.insertAdjacentHTML("beforeend", '<div role="progressbar" hidden></div>');
  const more = f.document.createElement("button");
  more.textContent = "Show more";
  more.disabled = true;
  more.onclick = () => {
    f.list.insertAdjacentHTML("beforeend", row("d"));
    more.remove();
  };
  f.list.parentElement.append(more);
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.done, 4, job.error);
  assert.equal(job.limited, false);
  assert.deepEqual(f.log, []);
});

test("Load all keeps going beyond 80 pages while new IDs appear", async () => {
  const f = loadFixture();
  const more = f.document.createElement("button");
  more.textContent = "Show more";
  let count = 0;
  more.onclick = () => {
    f.list.insertAdjacentHTML("beforeend", row(++count));
    if (count === 83) more.remove();
  };
  f.list.parentElement.append(more);
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.done, 86, job.error);
  assert.equal(job.limited, false);
});

test("Load all detects a replaced ID even with the same row count", async () => {
  const f = loadFixture(() => f.list.querySelector("a").setAttribute("data-thread-id", "other"));
  await f.call("load");
  assert.match((await waitForJob(f)).error, /replaced part of the list/);
  assert.deepEqual(f.log, []);
});

test("Reopening the popup restores the loading indicator until the load stops", async () => {
  const f = fixture();
  f.context.AIM_CONFIG.ms.load = 40;
  await f.call("load");
  const { get, opened } = await popup({ observe: true }, f);
  await wait(0);
  assert.match(get("status").textContent, /Chats loaded — 3/);
  assert.ok(get("status").classList.contains("loading"));
  await get("stop").onclick();
  await opened;
  assert.match(get("status").textContent, /Stopped/);
  assert.equal(get("status").classList.contains("loading"), false);
});

test("диалог временно скрывает панель истории от скринридера", async () => {
  const f = fixture({ modal: true });
  assert.equal((await f.call("delete", (await f.call("scan")).rows[0])).error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("кнопка открыла меню другой строки", async () => {
  const f = fixture({ onOpen: ({ menu, node }) => node.nextElementSibling.append(menu) });
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("замена селекторов панели, строк, меню и атрибута ID в конфигурации", async () => {
  const f = fixture();
  f.list.setAttribute("data-new", "history");
  for (const node of f.list.children) {
    node.removeAttribute("role");
    node.setAttribute("class", "thread");
    const a = node.querySelector("a");
    a.setAttribute("data-chat", a.getAttribute("data-thread-id"));
    a.removeAttribute("data-thread-id");
    node.querySelector("div").id = "test-actions-" + a.getAttribute("data-chat");
  }
  Object.assign(f.context.AIM_CONFIG, {
    panel: "aside", row: "[data-new] > .thread", thread: "[data-chat]", actionPrefix: "test-actions-"
  });
  f.context.AIM_CONFIG.attributes.id = "data-chat";
  const { rows } = await f.call("scan");
  assert.equal(rows.length, 3);
  assert.equal((await f.call("delete", rows[1])).error, undefined);
});

test("меню временно скрывает фон через aria-hidden, очередь продолжается", async () => {
  const f = await popup({ modal: true, maskMenu: true });
  f.selectAll();
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.equal(f.get("status").textContent, "Removed 2 chats");
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a","item:a","confirm:a","menu:c","item:c","confirm:c"]);
});

test("фон скрывается раньше появления диалога", async () => {
  const f = fixture({ dialogLag: true });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a"]);
});

test("после подтверждения панель доступна с задержкой", async () => {
  const f = fixture({ modal: true, closeLag: true });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a"]);
});

test("панель временно скрыта между выбором и началом удаления", async () => {
  const f = fixture();
  const t = (await f.call("scan")).rows[0];
  const outer = f.list.parentElement.parentElement;
  outer.setAttribute("aria-hidden", "true");
  setTimeout(() => outer.removeAttribute("aria-hidden"), 6);
  const result = await f.call("delete", t);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a"]);
});

test("The popup checks the menu automatically without a trace or manual check button", async () => {
  let menuStatus;
  const f = await popup({ maskMenu: true, immediate: true, observe: true,
    onOpen() {
      menuStatus = f.get("status").textContent;
      assert.ok(f.get("status").classList.contains("loading"));
    }
  });
  const loadingStatus = f.get("status").textContent;
  assert.ok(f.get("status").classList.contains("loading"));
  await f.opened;
  assert.equal(f.get("status").classList.contains("loading"), false);
  assert.equal(loadingStatus, "Loading chat history…");
  assert.equal(menuStatus, loadingStatus);
  assert.ok(!f.get("trace"));
  assert.equal(f.get("status").textContent, "");
  f.choose(0);
  assert.ok(!f.get("preview"));
  assert.equal(f.get("review").disabled, false);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
  assert.equal(f.list.children.length, 3);
});

test("закрытая панель раскрывается только по явной связи с кнопкой", async () => {
  const f = fixture();
  const t = (await f.call("scan")).rows[0];
  const outer = f.list.parentElement.parentElement;
  outer.setAttribute("aria-hidden", "true");
  for (const id of ["unrelated", outer.id]) {
    const button = f.document.createElement("button");
    button.setAttribute("aria-controls", id);
    button.setAttribute("aria-expanded", "false");
    button.onclick = () => {
      f.log.push("expand:" + id);
      if (id === outer.id) outer.removeAttribute("aria-hidden");
    };
    f.document.body.append(button);
  }
  const result = await f.call("delete", t);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["expand:" + outer.id, "menu:a", "item:a", "confirm:a"]);
});

test("панель не появилась — отказ до первого нажатия с указанием этапа", async () => {
  const f = fixture();
  const t = (await f.call("scan")).rows[0];
  f.list.parentElement.parentElement.remove();
  assert.match((await f.call("delete", t)).error, /Find chat/);
  assert.deepEqual(f.log, []);
});

test("признак aria-hidden не отключает проверку ID под меню", async () => {
  const f = fixture({ maskMenu: true, onOpen: ({node}) => node.querySelector("a").setAttribute("data-thread-id","x") });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.match(result.error, /Chat menu/);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("после подтверждения панель пропала целиком — нет ложного успеха", async () => {
  const f = fixture({ hidePanel: true });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.match(result.error, /Verify removal/);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("A preview reads the selected row without scanning the other titles", async () => {
  const f = fixture();
  const [picked] = (await f.call("scan")).rows;
  const other = f.list.lastElementChild.querySelector("a");
  Object.defineProperty(other, "innerText", { get() { assert.fail("Unrelated title read"); } });
  const result = await f.call("preview", picked);
  assert.equal(result.menuReady, true, result.error);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A menu button that appears on focus needs no simulated pointer events", async () => {
  const f = fixture();
  const row = f.list.firstElementChild;
  const trigger = row.querySelector("button");
  trigger.remove();
  row.querySelector("a").addEventListener("focus", () => row.querySelector("div").append(trigger));
  trigger.setAttribute("aria-haspopup", "menu");
  for (const type of ["pointerdown", "mousedown", "mouseover", "mousemove"]) {
    f.document.addEventListener(type, () => f.log.push(type));
  }
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("A CSS-only hover menu works without changing page styles", async () => {
  const f = fixture();
  const trigger = f.list.querySelector("button");
  trigger.setAttribute("aria-haspopup", "menu");
  f.context.getComputedStyle = el => ({ visibility: el === trigger ? "hidden" : "visible" });
  const result = await f.call("preview", (await f.call("scan")).rows[0]);
  assert.equal(result.menuReady, true, result.error);
  assert.equal(trigger.getAttribute("style"), null);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

for (const attribute of ["hidden", "aria-hidden", "disabled", "aria-disabled", "inert"]) {
  test(`Skip an unavailable menu button with ${attribute}`, async () => {
    const f = fixture();
    const trigger = f.list.querySelector("button");
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute(attribute, "true");
    f.context.AIM_CONFIG.ms.trigger = 0;
    assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
    assert.deepEqual(f.log, []);
  });
}

test("A different menu cannot replace the menu linked to the selected chat", async () => {
  const f = fixture({ onOpen({menu}) { menu.id = "menu-b"; } });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.ok(result.error);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("A detached command inside an unrelated open menu is ignored", async () => {
  const f = fixture({ onOpen({menu, document}) {
    menu.lastElementChild.onclick = () => f.log.push("wrong");
    document.getElementById("unrelated").append(menu.lastElementChild);
    menu.remove();
  }});
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, ["menu:a"]);
});

for (const unlinked of [false, true]) test("A delayed menu wakes the observer, unlinked=" + unlinked, async () => {
  const f = fixture({ unlinked, onOpen({menu}) {
    menu.hidden = true;
    setTimeout(() => { menu.hidden = false; }, 5);
  }});
  f.context.AIM_CONFIG.ms.poll = 5000;
  f.context.setTimeout = (fn, ms) => setTimeout(() => {
    if (ms === 5000) f.log.push("timeout");
    fn();
  }, Math.min(ms, 100));
  const result = await f.call("preview", (await f.call("scan")).rows[0]);
  assert.equal(result.menuReady, true, result.error);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A new duplicate ID blocks deletion while the menu is open", async () => {
  const f = fixture({ onOpen({node}) { node.parentElement.insertAdjacentHTML("beforeend", row("a")); } });
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("Changing the selected ID during focus cancels the menu click", async () => {
  const f = fixture();
  const row = f.list.firstElementChild;
  row.querySelector("button").addEventListener("focus", () => row.querySelector("a").setAttribute("data-thread-id", "changed"));
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, []);
});

test("меню требует фокуса перед щелчком", async () => {
  const f = fixture({focusRequired: true});
  const result = await f.call("preview", (await f.call("scan")).rows[0]);
  assert.equal(result.menuReady, true);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("во время анимации обработчик подтверждения ещё недоступен", async () => {
  const f = fixture({animate: true, onDialog({confirm}) {
    setTimeout(() => confirm.setAttribute("data-ready",""), 6);
  }});
  f.context.AIM_CONFIG.ms.confirmReady = 12;
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("служебный текст значка в пункте меню не мешает распознать удаление", async () => {
  const f = fixture({ onOpen({menu}) {
    menu.lastElementChild.innerHTML = '<span class="google-symbols" aria-hidden="true">delete</span><span>Удалить</span>';
  }});
  const result = await f.call("preview", (await f.call("scan")).rows[0]);
  assert.equal(result.menuReady, true);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

function detachedMenu({ menu, document }) {
  menu.removeAttribute("role");
  const button = menu.lastElementChild;
  button.removeAttribute("data-id");
  const wrap = document.createElement("div");
  wrap.setAttribute("data-id", "deleteButton");
  wrap.innerHTML = "<div><span></span></div>";
  menu.append(wrap);
  wrap.querySelector("span").append(button);
  button.removeAttribute("role");
  button.innerHTML = '<svg aria-hidden="true"><title>Корзина</title></svg><span>Удалить</span>';
}

test("A detached command without the linked menu ID fails the preview", async () => {
  const f = fixture({onOpen(info) {
    detachedMenu(info);
    info.menu.removeAttribute("id");
  }});
  const result = await f.call("preview", (await f.call("scan")).rows[0]);
  assert.equal(result.error, pageChanged);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("при повторном появлении строки после нажатия нет сообщения об успешном удалении", async () => {
  const f = await popup({ restore: true });
  f.context.AIM_CONFIG.ms.settle = 20;
  f.choose(0);
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.match(f.get("status").textContent, /reappeared/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a","item:a","confirm:a"]);
});

test("реакция на «Удалить» в вынесенном пункте, один клик и одно подтверждение", async () => {
  const f = await popup({onOpen: info => detachedMenu(info)});
  f.choose(0);
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a","item:a","confirm:a"]);
  assert.equal(f.get("status").textContent, "Removed 1 chat");
  const { report } = await f.call("report");
  assert.deepEqual(Array.from(report.steps), ["Find chat", "⋮ button", "Chat menu", "Delete command", "Google confirmation", "Verify removal"]);
  assert.doesNotMatch(f.get("status").textContent, /Одинаковое|google.com|menu-a/);
});

test("вынесенный пункт «Удалить все» и ранее видимая команда недопустимы", async () => {
  const f = fixture({onOpen: info => {
    detachedMenu(info);
    info.menu.querySelector("[data-id] button").textContent = "Удалить все";
  }});
  f.document.getElementById("unrelated").querySelector("button").setAttribute("role","menuitem");
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, pageChanged);
  assert.match(f.warnings[0], /Chat menu/);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Вынесенная кнопка с опасным видимым текстом заблокирована", async () => {
  const f = fixture({onOpen: info => {
    detachedMenu(info);
    info.menu.querySelector("[data-id] button").textContent = "Удалить всю историю";
  }});
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("отчёт об ошибке сохраняется в текущей вкладке без заголовков и URL", async () => {
  const f = fixture({label:"Удалить все"});
  await f.call("preview", (await f.call("scan")).rows[0]);
  const { report } = await f.call("scan");
  assert.equal(report.state, "stopped");
  assert.equal(report.steps.at(-1), "Chat menu");
  assert.deepEqual(Object.keys(report).sort(), ["preview", "state", "steps"]);
  assert.doesNotMatch(JSON.stringify(report), /Одинаковое|google.com|thread-id/);
});

test("подпись обёртки не заменяет проверку вложенной кнопки", async () => {
  const f = fixture({onOpen: info => {
    detachedMenu(info);
    info.menu.querySelector("[data-id]").setAttribute("aria-label", "Удалить");
    info.menu.querySelector("[data-id] button").textContent = "Удалить все";
  }});
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("ранее видимая команда вне меню не нажимается при пустом ответе Google", async () => {
  const f = fixture({onOpen: ({menu}) => menu.remove()});
  f.document.getElementById("unrelated").querySelector("button").setAttribute("role","menuitem");
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, pageChanged);
  assert.match(f.warnings[0], /did not open a menu/);
  assert.deepEqual(f.log, ["menu:a"]);
});

function fiveActions({menu, node}, {label, title = "Одинаковое название", text = "Удалить",
    marker = "deleteButton"} = {}) {
  node.querySelector("[data-thread-id]").textContent = title;
  menu.setAttribute("data-xid", "dVU2M");
  menu.innerHTML = "";
  const commands = [["pinButton","Закрепить"], ["renameButton","Переименовать"],
    ["shareButton","Поделиться"], ["sendFeedbackButton","Отправить отзыв"], [marker, text]];
  for (const [id, caption] of commands) {
    const wrap = menu.ownerDocument.createElement("div");
    wrap.setAttribute("data-id",id);
    const button = menu.ownerDocument.createElement("button");
    button.setAttribute("role","menuitem");
    button.setAttribute("aria-label", id === marker && label !== undefined ? label : caption + " " + title);
    button.innerHTML = '<svg aria-hidden="true"><path d="M0 0"></path></svg><span></span>';
    button.lastElementChild.textContent = caption;
    wrap.append(button);
    menu.append(wrap);
  }
}

test("пять команд Google с aria-label из команды и названия выбранного чата", async () => {
  const f = await popup({onOpen: info => fiveActions(info)});
  f.choose(0);
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.equal(f.get("status").textContent, "Removed 1 chat");
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a","item:a","confirm:a"]);
});

test("проверка пяти команд с заголовком не нажимает кнопку удаления", async () => {
  const f = fixture({onOpen: info => fiveActions(info, {text:"Delete"})});
  const result = await f.call("preview", (await f.call("scan")).rows[2]);
  assert.equal(result.menuReady, true, result.error);
  assert.deepEqual(f.log, ["menu:c", "close:c"]);
});

for (const [text, label] of [
  ["Удалить", "Удалить Одинаковое название 2"],
  ["削除", "「Одинаковое название 2」を削除"]
]) test(`Ignore a partial title in the accessible name: ${text}`, async () => {
  const f = fixture({onOpen: info => fiveActions(info, {text, label})});
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("подзаголовок не входит в имя команды, кавычки и спецсимволы в заголовке сохранены", async () => {
  const title = 'Схема [$&] (УКВ) + «шум»';
  const f = fixture({onOpen(info) {
    fiveActions(info, {title, label: 'Удалить «' + title + '»'});
  }});
  const thread = f.list.querySelector('[data-thread-id]');
  thread.innerHTML = '<div class="Se0jFd"></div><div>Подзаголовок</div>';
  thread.firstElementChild.textContent = title;
  const [picked] = (await f.call("scan")).rows;
  assert.equal(picked.title, title);
  const result = await f.call("preview", picked);
  assert.equal(result.menuReady, true, result.error);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

for (const [text, title, label] of [
  ["Удалить", "все", "Удалить все"],
  ["حذف", "الكل", "حذف الكل"],
  ["Eliminar", "todo", "Eliminar todo"],
  ["Löschen", "Alles", "Alles löschen"],
  ["削除", "すべて", "すべてを削除"],
  ["मिटाएं", "सभी", "सभी को मिटाएं"]
]) test(`Block visible bulk deletion even when the accessible name is singular: ${label}`, async () => {
  const f = fixture({onOpen: info => fiveActions(info, {text: label, title, label: text})});
  f.list.querySelector("a").textContent = title;
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, pageChanged);
  assert.match(f.warnings[0], /blocked/);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("диагностика пяти команд не содержит названий, URL и содержимого атрибутов", async () => {
  const f = fixture({onOpen: info => fiveActions(info, {label:"Удалить секрет https://example.com/123", text: "Delete all"})});
  const result = await f.call("preview", (await f.call("scan")).rows[0]);
  assert.equal(result.error, pageChanged);
  assert.match(f.warnings[0], /New items — 5/);
  assert.match(f.warnings[0], /deleteButton.*blocked/);
  assert.doesNotMatch(JSON.stringify([result, f.warnings]), /секрет|example.com|Одинаковое название|thread-id/);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Изменение aria-label между проверкой и нажатием не влияет на команду", async () => {
  const f = fixture({onOpen(info) {
    fiveActions(info);
    setTimeout(() => info.menu.lastElementChild.firstElementChild.setAttribute("aria-label","Удалить Другой чат"), 3);
  }});
  f.context.AIM_CONFIG.ms.menuReady = 12;
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

for (const [name, change, closeMenu = false] of [
  ["the marker disappears", ({menu}) => menu.lastElementChild.removeAttribute("data-id"), true],
  ["the link disappears", ({node}) => node.querySelector("button").removeAttribute("aria-controls")],
  ["the menu ID changes", ({menu}) => menu.id = "menu-c"]
]) test("Stop before the delete click if " + name, async () => {
  const f = fixture({onOpen(info) { setTimeout(() => change(info), 3); }});
  f.context.AIM_CONFIG.ms.menuReady = 15;
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.ok(result.error);
  assert.deepEqual(f.log, closeMenu ? ["menu:a", "close:a"] : ["menu:a"]);
});

async function waitForJob(f) {
  for (let i = 0; i < 250; i++) {
    const { batch } = await f.call("report");
    if (batch && !batch.running) return batch;
    await wait(3);
  }
  assert.fail("Очередь не завершилась");
}

test("Review and delete the open chat last, even with duplicate titles", async () => {
  const f = fixture({ onRemoved({ id, location }) {
    if (id === "b") location.href = url;
  }});
  f.location.href = url + "&mtid=b";
  const view = await popup({ json: true }, f);
  view.selectAll();
  view.choose(1);
  view.get("review").click();
  assert.ok(view.get("list").lastElementChild.querySelector("em"), "Pinned B should be last");
  await view.get("confirm").onclick();
  assert.deepEqual(f.log.filter(s => s.startsWith("confirm:")), ["confirm:a", "confirm:c", "confirm:b"]);
  assert.equal(view.get("status").textContent, "Removed 3 chats");
});

for (const [active, selected, order] of [
  ["a", "abc", "bca"], ["b", "abc", "acb"], ["c", "abc", "abc"],
  ["b", "ac", "ac"], ["b", "b", "b"]
]) test("Delete " + selected + " with open chat " + active, async () => {
  const f = fixture({ onRemoved({ id, list, location }) {
    if (id !== active) return;
    const root = list.parentElement;
    root.replaceWith(root.cloneNode(true));
    if (selected === "b") location.href = url + "&mtid=c";
  }});
  f.list.querySelector('[data-thread-id="' + active + '"]').setAttribute("aria-current", "page");
  const { rows } = await f.call("scan");
  await f.call("start", rows.filter(t => selected.includes(t.id)));
  const job = await waitForJob(f);
  assert.deepEqual(f.log.filter(s => s.startsWith("confirm:")), [...order].map(id => "confirm:" + id));
  assert.equal(job.error, "");
  assert.equal(job.done, selected.length);
  assert.deepEqual(Array.from((await f.call("scan")).rows, t => t.id), [..."abc"].filter(id => !selected.includes(id)));
});

test("Use the session ID when the open chat has no sidebar or URL marker", async () => {
  const f = fixture({ immediate: true, onRemoved({ id, location }) {
    if (id === "a") location.href = url + "&mtid=b";
  }});
  f.document.querySelector("main").setAttribute("data-session-thread-id", "a");
  const view = await popup({}, f);
  view.selectAll();
  view.get("review").click();
  await view.get("confirm").onclick();
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:c", "item:c", "menu:a", "item:a"]);
  assert.equal(view.get("status").textContent, "Removed 2 chats");
});

test("Stopping after the first deletion leaves the open chat in the list", async () => {
  const f = fixture();
  f.location.href = url + "&mtid=a";
  const { batch } = await f.call("start", (await f.call("scan")).rows);
  await f.call("stop", batch.id);
  assert.equal((await waitForJob(f)).done, 1);
  assert.deepEqual(f.log, ["menu:b", "item:b", "confirm:b"]);
});

test("A different open chat after review cancels the batch before the first deletion", async () => {
  const f = fixture();
  f.location.href = url + "&mtid=a";
  const view = await popup({}, f);
  view.selectAll();
  view.get("review").click();
  f.location.href = url + "&mtid=c";
  await view.get("confirm").onclick();
  assert.match(view.get("status").textContent, /history changed/);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Show only the confirmed count when history changes during removal", async () => {
  const f = await popup({ onRemoved({ id, location }) {
    if (id === "c") location.href = url + "&mtid=b";
  }});
  f.selectAll();
  f.choose(1);
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.match((await f.call("report")).batch.error, /Verify removal.*history changed/);
  assert.match(f.get("status").textContent, /Removed 2 of 3.*Verify removal.*history changed/);
  assert.ok(f.get("status").classList.contains("warning"));
});

test("A change of mtid during a background deletion still stops the batch", async () => {
  const f = fixture({ onRemoved({ location }) { location.href = url; } });
  f.location.href = url + "&mtid=b";
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.match(job.error, /history changed/);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("Opening the active chat menu loads more rows without invalidating removal", async () => {
  const f = fixture({ onOpen() {
    for (let i = 80; i < 98; i++) f.list.insertAdjacentHTML("beforeend", row("extra" + i));
  } });
  for (let i = 3; i < 80; i++) f.list.insertAdjacentHTML("beforeend", row("extra" + i));
  f.location.href = url + "&mtid=b";
  const { rows } = await f.call("scan");
  assert.equal(rows.length, 80);
  await f.call("start", [rows[1]]);
  const job = await waitForJob(f);
  assert.equal(job.error, "");
  assert.equal(job.done, 1);
  assert.equal((await f.call("scan")).rows.length, 97);
  assert.deepEqual(f.log, ["menu:b", "item:b", "confirm:b"]);
});

test("New rows cannot mask a missing retained chat during active chat removal", async () => {
  const f = fixture({ onRemoved({ list }) {
    list.firstElementChild.remove();
    list.insertAdjacentHTML("beforeend", row("x") + row("y"));
  } });
  f.location.href = url + "&mtid=b";
  await f.call("start", [(await f.call("scan")).rows[1]]);
  const job = await waitForJob(f);
  assert.ok(job.error);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log, ["menu:b", "item:b", "confirm:b"]);
});

test("Replacing the only open chat with unrelated rows does not confirm removal", async () => {
  const f = fixture({ onRemoved({ list }) {
    list.insertAdjacentHTML("beforeend", row("x"));
  } });
  f.list.firstElementChild.remove();
  f.list.lastElementChild.remove();
  f.location.href = url + "&mtid=b";
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.match(job.error, /history changed/);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log, ["menu:b", "item:b", "confirm:b"]);
});

test("A previous deletion is no longer counted if its row returns after the open chat", async () => {
  const f = fixture({ onRemoved({ id, list, location }) {
    if (id !== "b") return;
    location.href = url;
    list.insertAdjacentHTML("beforeend", row("a"));
  }});
  f.location.href = url + "&mtid=b";
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 1);
  assert.match(job.error, /reappeared/);
});

test("A rollback after the usual settling interval stops the final removal", async () => {
  const f = fixture({ onRemoved({ list, id }) {
    setTimeout(() => list.insertAdjacentHTML("beforeend", row(id)), 36);
  } });
  f.context.AIM_CONFIG.ms.settle = 25;
  await f.call("start", [(await f.call("scan")).rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.match(job.error, /reappeared/);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

for (const op of ["report", "scan"]) test("A late rollback corrects the count once on " + op, async () => {
  const f = fixture();
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0], rows[2]]);
  assert.equal((await waitForJob(f)).done, 2);
  f.list.insertAdjacentHTML("beforeend", row("c"));
  for (const request of [op, "scan", "report"]) {
    const { batch, report } = await f.call(request);
    assert.equal(batch.done, 1);
    assert.equal(batch.running, false);
    assert.match(batch.error, /reappeared/);
    assert.equal(report.state, "stopped");
    assert.ok(!("completed" in batch));
  }
  f.list.insertAdjacentHTML("beforeend", row("a"));
  assert.equal((await f.call("report")).batch.done, 0);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a", "menu:c", "item:c", "confirm:c"]);
});

test("The automatic preview on reopen keeps the last deletion available for a later refresh", async () => {
  const f = fixture();
  const { rows } = await f.call("scan");
  await f.call("start", [rows[2]]);
  assert.equal((await waitForJob(f)).done, 1);
  const reopened = await popup({}, f);
  assert.equal(reopened.get("status").textContent, "Removed 1 chat");
  f.list.insertAdjacentHTML("beforeend", row("c"));
  await reopened.get("refresh").onclick();
  assert.match(reopened.get("status").textContent, /reappeared/);
  assert.equal((await f.call("report")).batch.done, 0);
  assert.equal(f.log.filter(e => e.startsWith("confirm:")).length, 1);
});

test("A restored chat blocks the next delete command while its menu opens", async () => {
  const f = fixture({ onOpen({ node }) {
    if (node.querySelector('[data-thread-id="c"]')) f.list.insertAdjacentHTML("beforeend", row("a"));
  } });
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0], rows[2]]);
  const job = await waitForJob(f);
  assert.match(job.error, /reappeared/);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log.filter(e => /item:|confirm:/.test(e)), ["item:a", "confirm:a"]);
});

test("Navigation after deleting the open chat leaves only its result unconfirmed", async () => {
  const f = fixture({ onRemoved({ id, document }) {
    if (id === "b") document.defaultView.dispatchEvent(new document.defaultView.Event("pagehide"));
  }});
  f.location.href = url + "&mtid=b";
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 2);
  assert.ok(job.error);
  assert.deepEqual(f.log.filter(s => s.startsWith("confirm:")), ["confirm:a", "confirm:c", "confirm:b"]);
});

for (const [name, change] of [
  ["another search", ({ location }) => { location.href = url.replace("radio", "tv"); }],
  ["a missing unselected chat", ({ list }) => list.firstElementChild.remove()],
  ["a changed retained ID", ({ list }) => { list.querySelector("a").setAttribute("data-thread-id", "changed"); }],
  ["a restored chat", ({ list }) => list.insertAdjacentHTML("beforeend", row("b", true))]
]) test("Do not confirm removal of the open chat with " + name, async () => {
  const f = fixture({ onRemoved(info) {
    info.location.href = url;
    change(info);
    const root = info.list.parentElement;
    root.replaceWith(root.cloneNode(true));
  }});
  f.location.href = url + "&mtid=b";
  await f.call("start", [(await f.call("scan")).rows[1]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.deepEqual(f.log, ["menu:b", "item:b", "confirm:b"]);
});

test("закрытие окна и скрытие вкладки во время меню не прерывают очередь", async () => {
  const opts = { onOpen({document}) { document.hidden = true; } };
  const f = fixture(opts);
  const { rows } = await f.call("scan");
  const started = await f.call("start", [rows[0], rows[2]]);
  assert.ok(started.batch.running);
  const batch = await waitForJob(f);
  assert.equal(batch.running, false);
  assert.equal(batch.done, 2, batch.error);
  assert.equal(batch.error, "");
  assert.equal(f.document.hidden, true);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a","menu:c","item:c","confirm:c"]);
  f.document.hidden = false;
  delete opts.onOpen;
  const reopened = await popup({}, f);
  assert.equal(reopened.get("status").textContent, "Removed 2 chats");
  assert.equal(reopened.boxes().length, 1);
});

test("задержка Google дольше тайм-аута в заблокированной сессии", async () => {
  const f = fixture({ delay: 95, onDialog({ document }) { document.hidden = true; } });
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a"]);
});

test("отрисовка меню отложена до разблокировки — продолжить с того же шага", async () => {
  const f = fixture({ onOpen({ document, menu }) {
    document.hidden = true;
    menu.hidden = true;
    setTimeout(() => { document.hidden = false; menu.hidden = false; }, 90);
  }});
  await f.call("start", [(await f.call("scan")).rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a"]);
});

test("после возврата видимости неисправное меню завершается ошибкой", async () => {
  const f = fixture({ onOpen({ document, menu }) {
    document.hidden = true;
    menu.remove();
    setTimeout(() => { document.hidden = false; }, 60);
  }});
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.equal(job.error, pageChanged);
  assert.match(f.warnings[0], /Chat menu/);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("повторное открытие во время диалога восстанавливает прогресс и кнопку остановки", async () => {
  const f = fixture({ delay: 35, modal: true });
  const { rows } = await f.call("scan");
  await f.call("start", rows);
  await wait(10);
  const reopened = await popup({observe: true}, f);
  await wait(3);
  assert.equal(reopened.get("progress").max, 3);
  assert.equal(reopened.get("progress").hidden, false);
  assert.equal(reopened.get("status").classList.contains("loading"), false);
  assert.equal(reopened.get("stop").hidden, false);
  assert.equal(reopened.get("confirm").hidden, true);
  await reopened.get("stop").onclick();
  await reopened.opened;
  assert.equal(reopened.get("status").textContent, "Removed 1 chat");
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a", "menu:b", "close:b"]);
});

test("Очередь проверяет уникальность ID, их наличие и закрепление", async () => {
  const f = fixture();
  const { rows } = await f.call("scan");
  for (const bad of [[], [rows[1], rows[1]], [rows[0], {...rows[1], pinned: false}],
    [rows[0], {...rows[2], id: "not-in-list"}]]) {
    assert.ok((await f.call("start", bad)).error);
  }
  f.document.hidden = true;
  assert.ok((await f.call("start", rows)).error);
  assert.deepEqual(f.log, []);
});

test("повторный запуск и устаревший запрос остановки не меняют текущую очередь", async () => {
  const f = fixture();
  const { rows } = await f.call("scan");
  const first = await f.call("start", [rows[0]]);
  await waitForJob(f);
  const second = await f.call("start", rows.slice(1));
  assert.notEqual(first.batch.id, second.batch.id);
  assert.ok((await f.call("start", rows.slice(1))).error);
  await f.call("stop", first.batch.id);
  assert.equal((await waitForJob(f)).done, 2);
  assert.equal(f.log.length, 9);
});

test("очередь прекращается при смене страницы даже при скрытой вкладке", async () => {
  const f = fixture({onDialog({document}) {
    document.hidden = true;
    document.defaultView.dispatchEvent(new document.defaultView.Event("pagehide"));
  }});
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.deepEqual(f.log, ["menu:a", "item:a"]);
});

test("смена ID в фоне запрещает нажатие команды", async () => {
  const f = fixture({onOpen({document, node}) {
    document.hidden = true;
    node.querySelector("a").setAttribute("data-thread-id","z");
  }});
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("проверка состояния не отдаёт список, заголовки и URL", async () => {
  const f = fixture();
  await f.call("start", (await f.call("scan")).rows);
  const progress = await f.call("report");
  assert.doesNotMatch(JSON.stringify(progress), /Одинаковое|google.com|title|threadId|href/);
  await waitForJob(f);
});

test("подгрузка истории продолжается при блокировке и не запускает удаление", async () => {
  const f = fixture();
  const button = f.document.createElement("button");
  button.textContent = "Показать ещё";
  button.onclick = () => {
    f.document.hidden = true;
    f.list.insertAdjacentHTML("beforeend", row("x"));
    button.remove();
  };
  f.list.parentElement.append(button);
  await f.call("load");
  const job = await waitForJob(f);
  assert.equal(job.kind, "load");
  assert.equal(job.done, 4);
  assert.deepEqual(f.log, []);
  f.document.hidden = false;
  const reopened = await popup({}, f);
  assert.match(reopened.get("status").textContent, /Chats available — 4/);
  assert.equal(reopened.get("review").disabled, true);
});

test("A batch runs once without sending step updates to the popup", async () => {
  const f = fixture({ onOpen({document}) { document.hidden = true; } });
  f.context.browser.runtime.sendMessage = () => assert.fail("Unexpected step update");
  const rows = (await f.call("scan")).rows;
  await f.call("start", [rows[1], rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 2, job.error);
  assert.deepEqual(f.log, ["menu:b","item:b","confirm:b","menu:c","item:c","confirm:c"]);
});

test("замедление таймера сверх лимита во время скрытия не вызывает второй клик", async () => {
  const f = fixture({ delay: 12, onDialog({ document }) { document.hidden = true; } });
  f.context.AIM_CONFIG.ms.removal = 5;
  f.context.setTimeout = (fn, ms) => setTimeout(fn, f.document.hidden ? 20 : ms);
  await f.call("start", [(await f.call("scan")).rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a"]);
});

test("A rejected five-item menu releases the panel before the popup scans again", async () => {
  const f = await popup({ unlinked: true, maskMenu: true, onOpen(info) {
    if (info.node.querySelector('[data-thread-id="c"]')) {
      fiveActions(info, { text: "Delete all", label: 'Удалить цепочку "Другой чат"' });
    }
  } });
  f.selectAll();
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.equal((await f.call("report")).batch.done, 1);
  assert.match(f.warnings[0], /New items — 5.*deleteButton, blocked/);
  assert.equal(f.warnings.length, 1, f.warnings.join("\n"));
  assert.equal(f.boxes().length, 2);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "item:a", "confirm:a", "menu:c", "close:c"]);
  assert.doesNotMatch(f.warnings[0], /Другой чат|Одинаковое/);
});

for (const [title, label] of [
  ["Старый чат", "Удалить цепочку: «Старый чат»"],
  ["Старый чат", 'Удалить цепочку " Старый чат "'],
  ["Старый чат", 'Удалить цепочку "Старыи\u0306 чат"'],
  ["Запрос\nв две строки", "Удалить цепочку «Запрос в две строки»"]
]) test("Match the complete chat title: " + JSON.stringify(label), async () => {
  const f = fixture({ unlinked: true, maskMenu: true, onOpen(info) {
    fiveActions(info, { title, label });
  } });
  f.list.querySelector("a").textContent = title;
  const [picked] = (await f.call("scan")).rows;
  assert.equal(picked.title, title);
  assert.equal((await f.call("delete", picked)).error, undefined, f.warnings[0]);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("A tooltip is for display and can change after selection", async () => {
  const f = fixture({ unlinked: true, onOpen({menu}) {
    menu.lastElementChild.setAttribute("aria-label", "Удалить цепочку «Старый чат про антенну»");
  } });
  const a = f.list.querySelector("a");
  a.innerHTML = '<span role="heading" title="Старый чат про антенну">Старый чат…</span>';
  const [picked] = (await f.call("scan")).rows;
  assert.equal(picked.title, "Старый чат про антенну");
  assert.equal((await f.call("preview", picked)).menuReady, true);
  a.firstElementChild.setAttribute("title", "Старый чат про приёмник");
  assert.equal((await f.call("delete", picked)).error, undefined);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "item:a", "confirm:a"]);
});

test("Conflicting tooltips cannot veto an independently identified chat", async () => {
  const f = fixture({ unlinked: true, maskMenu: true, onOpen({menu}) {
    menu.lastElementChild.setAttribute("aria-label", "Удалить цепочку: «Старый чат про приёмник»");
  } });
  const a = f.list.querySelector("a");
  a.innerHTML = '<span data-thread-title="Старый чат про антенну">Старый чат…</span>';
  a.setAttribute("title", "Старый чат про приёмник");
  const [picked] = (await f.call("scan")).rows;
  assert.equal(picked.title, "Старый чат…");
  assert.equal((await f.call("delete", picked)).error, undefined);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("An unknown action containing the title cannot authorize deletion", async () => {
  const f = fixture({ unlinked: true, onOpen(info) {
    fiveActions(info, { text: 'Удалить все чаты: «Одинаковое название»', label: 'Удалить' });
  } });
  assert.equal((await f.call("delete", (await f.call("scan")).rows[0])).error, pageChanged);
  assert.match(f.warnings[0], /Could not identify the delete command/);
  assert.doesNotMatch(f.warnings[0], /Одинаковое/);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A failed batch waits for delayed panel visibility after Escape", async () => {
  const f = fixture({ maskMenu: true, stuckMenu: true, unlinked: true, onOpen({menu, node}) {
    menu.lastElementChild.removeAttribute("data-id");
    menu.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      menu.remove();
      setTimeout(() => node.closest("aside").parentElement.removeAttribute("aria-hidden"), 10);
    });
  } });
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.equal(job.error, pageChanged);
  assert.equal((await f.call("scan")).rows.length, 3);
  assert.equal(f.warnings.length, 1);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("A new dialog during command detection prevents any cleanup click", async () => {
  const f = fixture({ unlinked: true, onOpen({document, menu}) {
    menu.lastElementChild.removeAttribute("data-id");
    setTimeout(() => document.body.insertAdjacentHTML("beforeend", '<div role="dialog"><button>Delete</button></div>'), 4);
  } });
  assert.ok((await f.call("delete", (await f.call("scan")).rows[0])).error);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("Reacquire the oldest row by ID when scrolling replaces the link", async () => {
  const f = fixture();
  const link = f.list.lastElementChild.querySelector("a");
  link.scrollIntoView = () => {
    const replacement = link.cloneNode(true);
    link.remove();
    setTimeout(() => f.list.lastElementChild.prepend(replacement), 5);
  };
  await f.call("start", [(await f.call("scan")).rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("Recheck ID and pin after scrolling", async () => {
  for (const change of [
    link => { link.setAttribute("data-thread-id", "different"); },
    link => link.parentElement.setAttribute("data-pinned", "true")
  ]) {
    const f = fixture();
    const link = f.list.lastElementChild.querySelector("a");
    link.scrollIntoView = () => {
      const replacement = link.cloneNode(true);
      link.replaceWith(replacement);
      change(replacement);
    };
    await f.call("start", [(await f.call("scan")).rows[2]]);
    assert.ok((await waitForJob(f)).error);
    assert.deepEqual(f.log, []);
  }
});

test("Continue a sparse batch through panel replacements and delayed rows", async () => {
  const f = fixture({ onRemoved({ list, document }) {
    const next = document.createElement("aside");
    next.setAttribute("data-xid", "aim-threads-view");
    list.parentElement.replaceWith(next);
    setTimeout(() => next.append(list), 6);
  } });
  for (let i = 0; i < 30; i++) {
    f.list.children[1].insertAdjacentHTML("beforebegin", row("recent-" + i));
    f.list.lastElementChild.insertAdjacentHTML("beforebegin", row("old-" + i));
  }
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0], rows[31], rows[62]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 3, job.error);
  assert.equal(f.list.children.length, 60);
  assert.deepEqual(f.log.filter(s => s.startsWith("confirm:")), ["confirm:a", "confirm:b", "confirm:c"]);
});

test("Do not count unloading a page of history as deleting the oldest chat", async () => {
  const f = fixture({ onRemoved({ list }) {
    list.lastElementChild.remove();
    list.insertAdjacentHTML("beforeend", row("other"));
  } });
  const { rows } = await f.call("scan");
  await f.call("start", [rows[2], rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("A transient empty list must recover before the next menu opens", async () => {
  const f = fixture({ onRemoved({ id, list }) {
    if (id !== "a") return;
    const rest = [...list.children];
    list.replaceChildren();
    setTimeout(() => list.append(...rest), 12);
  } });
  f.context.AIM_CONFIG.ms.panel = 3;
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0], rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 2, job.error);
  assert.deepEqual(f.log, ["menu:a","item:a","confirm:a","menu:c","item:c","confirm:c"]);
});

test("A loading panel with the last row missing cannot confirm deletion", async () => {
  const f = fixture({ onRemoved({ list }) {
    list.setAttribute("aria-busy", "true");
  } });
  await f.call("start", [(await f.call("scan")).rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.match(job.error, /Verify removal/);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("A panel redraw during verification restarts the settling interval without another click", async () => {
  const f = fixture({ onRemoved({ list }) {
    setTimeout(() => {
      const next = list.parentElement.cloneNode(false);
      list.parentElement.replaceWith(next);
      setTimeout(() => next.append(list), 7);
    }, 4);
  } });
  f.context.AIM_CONFIG.ms.settle = 16;
  await f.call("start", [(await f.call("scan")).rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("Stop before opening the menu if scrolling unloads other history rows", async () => {
  const f = fixture();
  f.list.lastElementChild.querySelector("a").scrollIntoView = () => f.list.firstElementChild.remove();
  await f.call("start", [(await f.call("scan")).rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.deepEqual(f.log, []);
});

test("Ignore a hidden loading indicator and keep appended chats out of the queue", async () => {
  const f = fixture({ onRemoved({ id, list }) {
    if (id === "a") list.insertAdjacentHTML("beforeend", row("new"));
  } });
  f.list.insertAdjacentHTML("beforeend", '<div role="progressbar" hidden></div>');
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0], rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 2, job.error);
  assert.deepEqual(Array.from((await f.call("scan")).rows, t => t.id), ["b", "new"]);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a", "menu:c", "item:c", "confirm:c"]);
});

test("Wait for a delayed redraw after a long scroll before opening the menu", async () => {
  let redrawn = false;
  const f = fixture({ onOpen() { assert.ok(redrawn); } });
  f.context.AIM_CONFIG.ms.scroll = 14;
  f.context.AIM_CONFIG.ms.panel = 150;
  const link = f.list.lastElementChild.querySelector("a");
  link.getBoundingClientRect = () => ({ top: 8000 });
  link.scrollIntoView = () => {
    link.getBoundingClientRect = () => ({ top: 120 });
    setTimeout(() => {
      link.replaceWith(link.cloneNode(true));
      redrawn = true;
    }, 6);
  };
  await f.call("start", [(await f.call("scan")).rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

for (const part of ["link", "trigger", "command"]) {
  test("Revalidate the same action container after Google replaces the " + part, async () => {
    const f = fixture({ maskMenu: true, unlinked: true, onOpen({ node, menu }) {
      const old = part === "command" ? menu.lastElementChild : node.querySelector(part === "link" ? "a" : "button");
      setTimeout(() => {
        const next = old.cloneNode(true);
        if (part === "command") next.onclick = old.onclick;
        if (part === "trigger") next.onclick = () => f.log.push("wrong");
        old.replaceWith(next);
      }, 3);
    } });
    f.context.AIM_CONFIG.ms.menuReady = 12;
    f.context.AIM_CONFIG.ms.menu = 150;
    const { rows } = await f.call("scan");
    await f.call("start", [rows[0], rows[2]]);
    const job = await waitForJob(f);
    assert.equal(job.done, 2, job.error);
    assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a", "menu:c", "item:c", "confirm:c"]);
  });
}

test("An inert background is allowed only outside the detached menu", async () => {
  const f = fixture({ maskMenu: true, unlinked: true, onOpen({node}) {
    node.closest("aside").setAttribute("inert", "");
  }, onDialog({node}) {
    node.closest("aside").removeAttribute("inert");
  } });
  const result = await f.call("delete", (await f.call("scan")).rows[2]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("A finite menu animation can outlast the first command check", async () => {
  const f = fixture({ onOpen({menu}) {
    let moving = true;
    menu.getAnimations = () => moving ? [{playState: "running", effect: {
      getComputedTiming: () => ({endTime: 18})
    }}] : [];
    queueMicrotask(() => {
      const button = menu.lastElementChild;
      const click = button.onclick;
      button.onclick = () => moving ? f.log.push("early") : click();
    });
    setTimeout(() => { moving = false; }, 18);
  } });
  f.context.AIM_CONFIG.ms.menu = 150;
  const result = await f.call("delete", (await f.call("scan")).rows[2]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

for (const [part, change] of [
  ["whole row", ({node}) => node.replaceWith(node.cloneNode(true))],
  ["action container", ({node}) => {
    const host = node.querySelector("div");
    host.replaceWith(host.cloneNode(true));
  }],
  ["menu", ({menu}) => menu.replaceWith(menu.cloneNode(true))],
  ["target ID", ({node}) => node.querySelector("a").setAttribute("data-thread-id", "changed")],
  ["row availability", ({node}) => node.setAttribute("inert", "")],
  ["trigger link", ({node}) => {
    const button = node.querySelector("button");
    const replacement = button.cloneNode(true);
    replacement.setAttribute("aria-controls", "unrelated");
    button.replaceWith(replacement);
  }],
  ["command owner", ({menu}) => {
    const replacement = menu.lastElementChild.cloneNode(true);
    replacement.setAttribute("data-thread-id", "other");
    menu.lastElementChild.replaceWith(replacement);
  }]
]) test("Stop before sending the command after a change of " + part, async () => {
  const f = fixture({ unlinked: true, maskMenu: true, onOpen(info) {
    setTimeout(() => change(info), 3);
  } });
  f.context.AIM_CONFIG.ms.menuReady = 12;
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 0);
  assert.ok(job.error);
  assert.match(f.warnings[0], /Chat menu/);
  assert.doesNotMatch(f.warnings.join(" "), /Одинаковое|Другой чат|actions-button|google.com/);
  assert.deepEqual(f.log.filter(entry => !entry.startsWith("close:")), ["menu:a"]);
});

test("Show the first failure if a menu remains open after a single ignored command", async () => {
  const opts = { maskMenu: true };
  const f = await popup(opts);
  opts.onOpen = ({menu}) => queueMicrotask(() => {
    menu.lastElementChild.onclick = () => f.log.push("ignored");
  });
  f.selectAll();
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.match(f.get("status").textContent, /Delete command.*stayed open/);
  assert.match(f.warnings[0], /Delete command.*stayed open/);
  assert.equal((await f.call("report")).batch.done, 0);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:a", "ignored"]);
});

function fourActions(menu, title) {
  menu.innerHTML = "";
  for (const [marker, text, label] of [
    ["pinButton", "Закрепить", "Закрепить цепочку"],
    ["shareButton", "Поделиться", "Поделиться объектом"],
    ["sendFeedbackButton", "Отправить отзыв", "Оставить отзыв об эксперименте"],
    ["deleteButton", "Удалить", "Удалить цепочку"]
  ]) {
    const wrap = menu.ownerDocument.createElement("div");
    wrap.setAttribute("role", "none");
    wrap.setAttribute("data-id", marker);
    wrap.innerHTML = '<button role="menuitem"><svg aria-hidden="true"></svg><span></span></button>';
    wrap.firstChild.setAttribute("aria-label", label + ' "' + title + '"');
    wrap.querySelector("span").textContent = text;
    menu.append(wrap);
  }
}

for (const markup of [
  '<div>Old query<br>second line</div><div>Yesterday</div>',
  '<div><div>Old query</div><div>second line</div></div><div>Yesterday</div>',
  '<span data-thread-title="Old query second line">Old query</span>',
  '<span title="Old query second line">Old query</span>'
]) test("Keep display titles when identifying a four-item menu by ID " + markup, async () => {
  const f = fixture({ unlinked: true, maskMenu: true, onOpen({menu}) {
    fourActions(menu, "Old query second line");
  } });
  f.list.lastElementChild.querySelector("a").innerHTML = markup;
  const row = (await f.call("scan")).rows[2];
  assert.equal(row.title.replace(/\s+/g, " "), "Old query second line");
  assert.equal((await f.call("delete", row)).error, undefined);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

test("A truncated title does not prevent deletion in a four-item portal menu", async () => {
  const f = fixture({ unlinked: true, maskMenu: true, onOpen({menu, node}) {
    if (node === f.list.lastElementChild) fourActions(menu, "PRIVATE title continued");
  } });
  f.list.lastElementChild.querySelector("a").textContent = "PRIVATE title";
  const v = await popup({}, f);
  v.choose(2);
  assert.equal(v.get("review").disabled, false);
  v.get("review").click();
  f.list.lastElementChild.querySelector("a").textContent = "";
  await v.get("confirm").onclick();
  assert.equal((await f.call("report")).batch.done, 1);
  assert.deepEqual(f.log, ["menu:a", "close:a", "menu:c", "item:c", "confirm:c"]);
});

for (const stuck of [false, true]) test("A scroll reset retries only positioning, stuck=" + stuck, async () => {
  const f = fixture();
  const link = f.list.lastElementChild.querySelector("a");
  Object.defineProperties(f.list, { clientHeight: { value: 160 }, scrollHeight: { value: 3500 },
    clientTop: { value: 0 } });
  f.list.getBoundingClientRect = () => ({ top: 0 });
  let top = 3000, calls = 0;
  link.getBoundingClientRect = () => ({ top, height: 20 });
  link.scrollIntoView = ({block}) => {
    assert.equal(block, "center");
    calls++;
    top = 100;
    if (calls === 1 || stuck) setTimeout(() => { top = 3000; }, 3);
  };
  Object.assign(f.context.AIM_CONFIG.ms, { scroll: 15, panel: 150 });
  const result = await f.call("delete", (await f.call("scan")).rows[2]);
  assert.equal(calls, stuck ? 3 : 2);
  assert.equal(!!result.error, stuck);
  assert.deepEqual(f.log, stuck ? [] : ["menu:c", "item:c", "confirm:c"]);
});

test("Allow pending animation completion handlers to run before a single command click", async () => {
  let ready = false;
  const f = fixture({ onOpen({menu}) {
    let first = true;
    menu.getAnimations = () => {
      if (first) {
        first = false;
        return [{ playState: "running", effect: { getComputedTiming: () => ({ endTime: 1 }) } }];
      }
      queueMicrotask(() => { ready = true; });
      return [];
    };
    queueMicrotask(() => {
      const button = menu.lastElementChild;
      const click = button.onclick;
      button.onclick = () => ready ? click() : f.log.push("early");
    });
  } });
  const result = await f.call("delete", (await f.call("scan")).rows[2]);
  assert.equal(result.error, undefined);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

for (const label of [null, "", "Удалить", "Удалить другой чат", "Delete all chats", "Delete thread «Part 2»"]) {
  test("Only IDs identify the target when the accessible label is " + JSON.stringify(label), async () => {
    const f = fixture({ unlinked: true, onOpen({menu}) {
      const item = menu.lastElementChild;
      if (label === null) item.removeAttribute("aria-label");
      else item.setAttribute("aria-label", label);
    }, onDialog({confirm}) {
      confirm.setAttribute("aria-label", "Different title");
    } });
    const row = f.list.lastElementChild.querySelector("a");
    row.textContent = "";
    const picked = (await f.call("scan")).rows[2];
    assert.equal(picked.title, "");
    assert.equal((await f.call("preview", { id: "c", pinned: false })).menuReady, true);
    assert.equal((await f.call("delete", { ...picked, title: "stale" })).error, undefined);
    assert.deepEqual(f.log, ["menu:c", "close:c", "menu:c", "item:c", "confirm:c"]);
  });
}

test("No title or aria-label read is needed anywhere in a deletion batch", async () => {
  const unexpected = () => { throw Error("Unexpected read of a title or label"); };
  function trapLabel(el) {
    const read = el.getAttribute.bind(el);
    el.getAttribute = key => key === "aria-label" ? unexpected() : read(key);
  }
  const f = fixture({ onOpen({menu}) { trapLabel(menu.lastElementChild); },
    onDialog({confirm}) { trapLabel(confirm); } });
  const { rows } = await f.call("scan");
  for (const row of rows) Object.defineProperty(row, "title", { get: unexpected });
  for (const link of f.list.querySelectorAll("a")) {
    Object.defineProperties(link, { innerText: { get: unexpected }, textContent: { get: unexpected } });
    trapLabel(link);
  }
  await f.call("start", [rows[2], rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 2, job.error);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c", "menu:a", "item:a", "confirm:a"]);
});

test("The popup sends only the selected ID and pin state for preview and deletion", async () => {
  const f = fixture();
  const messages = [];
  const handle = f.handle;
  f.handle = msg => {
    if (msg.op === "preview" || msg.op === "start") messages.push(msg.thread || msg.threads[0]);
    return handle(msg);
  };
  const v = await popup({}, f);
  v.choose(2);
  v.get("review").click();
  f.list.firstElementChild.querySelector("a").textContent = "Retained title changed";
  f.list.lastElementChild.querySelector("a").textContent = "Target title changed";
  await v.get("confirm").onclick();
  assert.deepEqual(messages, [{ id: "a", pinned: false }, { id: "c", pinned: false }]);
  assert.equal((await f.call("report")).batch.done, 1);
});

for (const [kind, bind] of [
  ["immediate move", ({node, menu, document}) => {
    node.querySelector("div").append(menu);
    document.body.append(menu);
  }],
  ["host reference", ({menu}) => menu.setAttribute("aria-labelledby", "actions-button-c")],
  ["late controls", ({node, menu}) => {
    menu.id = "new-menu";
    node.querySelector("button").setAttribute("aria-controls", menu.id);
  }],
  ["owns", ({node, menu}) => {
    menu.id = "new-menu";
    node.querySelector("div").setAttribute("aria-owns", menu.id);
  }]
]) test("Verify a portal by " + kind + " with no title, label or expanded state", async () => {
  const f = fixture({ unlinked: true, noOwner: true, onOpen(info) {
    bind(info);
    info.menu.lastElementChild.removeAttribute("aria-label");
  } });
  const r = await f.call("delete", { id: "c", pinned: false });
  assert.equal(r.error, undefined);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c"]);
});

for (const [kind, change] of [
  ["anonymous menu with an exact title", () => {}],
  ["foreign label reference", ({menu}) => menu.setAttribute("aria-labelledby", "actions-button-b")],
  ["foreign controls", ({node, menu}) => {
    menu.id = "foreign";
    node.nextElementSibling.querySelector("button").setAttribute("aria-owns", menu.id);
  }],
  ["another action container", ({menu, document}) => {
    const host = document.createElement("div");
    host.id = "actions-button-other";
    document.body.append(host);
    host.append(menu);
  }],
  ["two expanded triggers", ({node}) => {
    node.querySelector("button").setAttribute("aria-expanded", "true");
    node.nextElementSibling.querySelector("button").setAttribute("aria-expanded", "true");
  }]
]) test("Never use a matching label as ownership evidence for " + kind, async () => {
  const f = fixture({ unlinked: true, noOwner: true, onOpen: change });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.ok(result.error);
  assert.deepEqual(f.log, ["menu:a"]);
});

for (const [kind, change] of [
  ["expanded owner disappears", ({node}) => node.querySelector("button").setAttribute("aria-expanded", "false")],
  ["new foreign reference", ({menu}) => menu.setAttribute("aria-labelledby", "actions-button-b")],
  ["duplicate marker", ({menu}) => menu.append(menu.lastElementChild.cloneNode(true))],
  ["marker becomes a bulk control", ({menu}) => menu.lastElementChild.setAttribute("data-id", "deleteAllButton")]
]) test("Recheck ownership and marker before clicking when " + kind, async () => {
  const f = fixture({ unlinked: true, onOpen(info) { setTimeout(() => change(info), 3); } });
  f.context.AIM_CONFIG.ms.menuReady = 12;
  assert.ok((await f.call("delete", { id: "a", pinned: false })).error);
  assert.deepEqual(f.log.filter(entry => !entry.startsWith("close:")), ["menu:a"]);
});

for (const duplicate of [false, true]) test("A unique matching action host is required, duplicate=" + duplicate, async () => {
  const f = fixture();
  const host = f.list.firstElementChild.querySelector("div");
  host.firstChild.setAttribute("aria-haspopup", "menu");
  if (duplicate) f.document.body.append(host.cloneNode(true));
  else host.removeAttribute("id");
  assert.ok((await f.call("delete", { id: "a", pinned: false })).error);
  assert.deepEqual(f.log, []);
});

test("An aria-label alone cannot approve an unidentified confirmation", async () => {
  const f = fixture({ onDialog({confirm}) {
    confirm.textContent = "";
    confirm.setAttribute("aria-label", "Delete");
  } });
  assert.ok((await f.call("delete", { id: "a", pinned: false })).error);
  assert.deepEqual(f.log, ["menu:a", "item:a"]);
});

// The Safari trace has a new menu for each row and one reusable dialog.
// Both move to the document body. The dialog's owner is in the panel.
function sharedConfirmation(change = () => {}, prepare) {
  const f = fixture({ unlinked: true, noOwner: true, onOpen({ node, menu }) {
    const host = node.querySelector('[id^="actions-button-"]');
    const id = node.querySelector("a").getAttribute("data-thread-id");
    menu.setAttribute("jsowner", area.id);
    menu.lastElementChild.removeAttribute("aria-label");
    host.append(menu);
    f.document.body.append(menu);
    queueMicrotask(() => {
      menu.lastElementChild.onclick = () => {
        f.log.push("item:" + id);
        const plan = { back: host, origin: area, focus: true, mask: true };
        change(plan, { f, host, menu, panel, dialog });
        plan.back.append(menu);
        menu.remove();
        if (plan.origin && !dialog.isConnected) plan.origin.append(dialog);
        f.document.body.append(dialog);
        dialog.hidden = false;
        dialog.lastElementChild.onclick = () => {
          f.log.push("confirm:" + id);
          dialog.hidden = true;
          area.append(dialog);
          f.document.activeElement = null;
          panel.removeAttribute("aria-hidden");
          node.remove();
        };
        function settle() {
          if (plan.focus) f.document.activeElement = dialog.firstElementChild;
          if (plan.mask) panel.setAttribute("aria-hidden", "true");
          plan.afterReady?.();
        }
        if (plan.delay) setTimeout(settle, plan.delay);
        else settle();
      };
    });
  } });
  const panel = f.list.parentElement;
  const area = f.document.createElement("div");
  area.id = "PRIVATE-panel";
  panel.append(area);
  const dialog = f.document.createElement("div");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("jsowner", area.id);
  dialog.setAttribute("aria-labelledby", "internal-heading");
  dialog.innerHTML = '<button>Cancel</button><span id="internal-heading"></span><button>Delete</button>';
  prepare?.({ f, dialog });
  f.context.AIM_CONFIG.ms.dialog = 90;
  return f;
}

test("Wait for the shared dialog to receive focus and the panel to hide on each activation", async () => {
  const f = sharedConfirmation(plan => { plan.delay = 12; });
  const { rows } = await f.call("scan");
  await f.call("start", [rows[2], rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 2, job.error);
  assert.deepEqual(f.log, ["menu:c", "item:c", "confirm:c", "menu:a", "item:a", "confirm:a"]);
});

for (const [name, change] of [
  ["return to a different host", (plan, { f }) => { plan.back = f.list.lastElementChild.querySelector("div"); }],
  ["a clone returning to the correct host", (plan, { host, menu, f }) => {
    host.append(menu.cloneNode(true));
    plan.back = f.document.body;
  }],
  ["no departure from the panel", plan => { plan.origin = null; }],
  ["no focus", plan => { plan.focus = false; }],
  ["an active background", plan => { plan.mask = false; }],
  ["another owner", (plan, { dialog }) => dialog.setAttribute("jsowner", "actions-button-b")],
  ["a heading reference to another row", (plan, { dialog }) => dialog.setAttribute("aria-labelledby", "actions-button-c")],
  ["a conflicting session ID", (plan, { dialog }) => dialog.setAttribute("data-session-thread-id", "b")],
  ["an unrelated thread in the dialog", (plan, { dialog }) => {
    dialog.querySelector("span").setAttribute("data-thread-id", "b");
  }],
  ["focus loss before confirmation", (plan, { f }) => {
    plan.afterReady = () => setTimeout(() => { f.document.activeElement = null; }, 5);
  }],
  ["a new dialog around the same button", (plan, { dialog }) => {
    plan.afterReady = () => setTimeout(() => {
      const replacement = dialog.cloneNode(false);
      replacement.append(...dialog.children);
      dialog.replaceWith(replacement);
    }, 5);
  }]
]) test("Stop a shared confirmation after " + name, async () => {
  const f = sharedConfirmation(change);
  f.context.AIM_CONFIG.ms.confirmReady = 18;
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.ok(job.error);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log, ["menu:a", "item:a"]);
});

for (const throughPanel of [false, true]) test("Reject a hidden dialog from a foreign row, staged=" + throughPanel, async () => {
  const f = sharedConfirmation((plan, { dialog }) => {
    if (throughPanel) plan.origin.append(dialog);
  }, ({ f, dialog }) => {
    dialog.hidden = true;
    const row = f.list.lastElementChild;
    (throughPanel ? row : row.querySelector("div")).append(dialog);
  });
  await f.call("start", [(await f.call("scan")).rows[0]]);
  const job = await waitForJob(f);
  assert.match(job.error, /history changed/);
  assert.equal(job.done, 0);
  assert.deepEqual(f.log, ["menu:a", "item:a"]);
});

test("A new dialog may depart from the selected host", async () => {
  const f = sharedConfirmation((plan, { host }) => { plan.origin = host; });
  await f.call("start", [(await f.call("scan")).rows[0]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("A previous menu return cannot authorize the next use of the same dialog", async () => {
  const f = sharedConfirmation((plan, { f, host }) => {
    if (host.id === "actions-button-c") plan.back = f.document.body;
  });
  const { rows } = await f.call("scan");
  await f.call("start", [rows[0], rows[2]]);
  const job = await waitForJob(f);
  assert.equal(job.done, 1);
  assert.match(job.error, /Could not verify the history confirmation/);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a", "menu:c", "item:c"]);
});

function pageInput(document, type, trusted = true) {
  const event = new document.defaultView.Event(type);
  Object.defineProperty(event, "isTrusted", { value: trusted });
  document.defaultView.dispatchEvent(event);
}

for (const type of ["pointerdown", "keydown", "touchstart", "wheel", "click"]) {
  test("Trusted " + type + " cancels a pending confirmation and stops the batch", async () => {
    const f = fixture({ onDialog({ document }) {
      setTimeout(() => pageInput(document, type), 3);
    } });
    f.context.AIM_CONFIG.ms.confirmReady = 15;
    await f.call("start", (await f.call("scan")).rows);
    const job = await waitForJob(f);
    assert.match(job.error, /Page interaction/);
    assert.deepEqual(f.log, ["menu:a", "item:a"]);
  });
}

test("A trusted click while opening a menu prevents the command and automatic cleanup", async () => {
  const f = fixture({ onOpen({ document }) { pageInput(document, "click"); } });
  const result = await f.call("delete", (await f.call("scan")).rows[0]);
  assert.match(result.error, /Page interaction/);
  assert.deepEqual(f.log, ["menu:a"]);
});

test("Synthetic events are ignored and physical input after confirmation stops only the next chat", async () => {
  const f = fixture({
    onDialog({ document }) { pageInput(document, "click", false); },
    onRemoved({ document }) { pageInput(document, "pointerdown"); }
  });
  await f.call("start", (await f.call("scan")).rows);
  const job = await waitForJob(f);
  assert.equal(job.done, 1, job.error);
  assert.ok(job.stopping);
  assert.match(job.error, /Page interaction/);
  assert.deepEqual(f.log, ["menu:a", "item:a", "confirm:a"]);
});

test("Expansion alone cannot authorize a pre-existing hidden menu", async () => {
  const f = fixture({ unlinked: true, onOpen({ menu }) {
    menu.remove();
    stale.hidden = false;
  } });
  const stale = f.document.createElement("div");
  stale.setAttribute("role", "menu");
  stale.innerHTML = '<button role="menuitem" data-id="deleteButton">Delete</button>';
  stale.hidden = true;
  stale.firstElementChild.onclick = () => f.log.push("wrong");
  f.document.body.append(stale);
  assert.ok((await f.call("delete", { id: "c", pinned: false })).error);
  assert.deepEqual(f.log, ["menu:c"]);
});

for (const effect of ["hide", "mask", "remove", "show list"]) {
  test("Startup protects a draft during sidebar expansion — " + effect, async () => {
    const f = fixture({ href: "https://www.google.com/" });
    const panel = f.list.parentElement.parentElement;
    panel.remove();
    f.document.body.insertAdjacentHTML("beforeend", '<textarea name="q">unsent</textarea>' +
      '<div data-lhsb="rail"><button data-lhsb="open"></button></div>');
    const editor = f.document.querySelector("textarea");
    f.document.querySelector('[data-lhsb="open"]').onclick = () => {
      f.log.push("expand");
      if (effect === "hide") editor.hidden = true;
      if (effect === "mask") editor.setAttribute("aria-hidden", "true");
      if (effect === "remove") editor.remove();
      if (effect === "show list") f.document.body.append(panel);
    };
    const visits = [];
    const view = await popup({ navigate: target => visits.push(target) }, f);
    assert.deepEqual(visits, []);
    if (effect === "show list") {
      assert.equal(view.boxes().length, 3);
      assert.deepEqual(f.log, ["expand", "menu:a", "close:a"]);
    } else {
      assert.match(view.get("status").textContent, /Save or clear/);
      assert.deepEqual(f.log, ["expand"]);
    }
  });
}

for (const change of ["draft", "history", "dialog"]) {
  test("Startup rechecks a late " + change + " after the tab query", async () => {
    const f = fixture({ href: "https://www.google.com/" });
    const panel = f.list.parentElement.parentElement;
    panel.remove();
    let queries = 0;
    const visits = [];
    const view = await popup({
      activeTab() {
        if (++queries !== 2) return;
        if (change === "history") f.document.body.append(panel);
        if (change === "draft") f.document.body.insertAdjacentHTML("beforeend", "<textarea>draft</textarea>");
        if (change === "dialog") f.document.body.insertAdjacentHTML("beforeend", '<div role="dialog"></div>');
      },
      navigate: target => visits.push(target)
    }, f);
    assert.deepEqual(visits, []);
    assert.equal(view.boxes().length, change === "history" ? 3 : 0);
    if (change === "draft") assert.match(view.get("status").textContent, /Save or clear/);
  });
}

for (const state of ["busy panel", "outer spinner", "unmarked list"]) {
  test("Startup waits for slow first rows — " + state, async () => {
    let shown = false;
    const f = loadFixture(now => {
      if (now < 4700 || shown) return;
      shown = true;
      panel.removeAttribute("aria-busy");
      panel.replaceChildren(inner);
      f.list.append(...rows);
    });
    Object.assign(f.context.AIM_CONFIG.ms, { poll: 100, panel: 3000 });
    f.location.href = "https://www.google.com/";
    const inner = f.list.parentElement, panel = inner.parentElement;
    const rows = [...f.list.children];
    f.list.replaceChildren();
    if (state === "busy panel") panel.setAttribute("aria-busy", "true");
    if (state === "outer spinner") panel.innerHTML = '<div role="progressbar"></div>';
    const view = await popup({}, f);
    assert.equal(view.boxes().length, 3, view.get("status").textContent);
    view.choose(0);
    assert.equal(view.get("review").disabled, false);
    assert.deepEqual(f.log, ["menu:a", "close:a"]);
  });
}

test("Startup reads available rows while the next page is loading", async () => {
  const f = fixture();
  f.list.insertAdjacentHTML("beforeend", '<li><span role="progressbar"></span></li>');
  const view = await popup({}, f);
  assert.equal(view.boxes().length, 3);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

test("Startup reports a stuck history loader without leaving or declaring an empty list", async () => {
  const f = loadFixture();
  f.location.href = "https://www.google.com/";
  f.context.AIM_CONFIG.ms.poll = 100;
  f.list.parentElement.parentElement.innerHTML = '<div role="progressbar"></div>';
  const visits = [];
  const view = await popup({ navigate: target => visits.push(target) }, f);
  assert.deepEqual(visits, []);
  assert.match(view.get("status").textContent, /still loading/);
  assert.deepEqual(f.log, []);
});

test("Startup opens an explicitly collapsed nested view with no list once", async () => {
  const f = fixture();
  const inner = f.list.parentElement;
  f.list.remove();
  const button = f.document.createElement("button");
  button.setAttribute("aria-controls", inner.parentElement.id);
  button.setAttribute("aria-expanded", "false");
  button.onclick = () => { f.log.push("expand"); inner.append(f.list); };
  f.document.body.append(button);
  assert.equal((await popup({}, f)).boxes().length, 3);
  assert.deepEqual(f.log, ["expand", "menu:a", "close:a"]);
});

test("Startup can enter AI Mode after Load all and a same-document change to search", async () => {
  const f = fixture();
  await f.call("load");
  assert.equal((await waitForJob(f)).done, 3);
  f.location.href = "https://www.google.com/search?q=radio";
  f.list.parentElement.parentElement.remove();
  let page = f;
  const visits = [];
  const view = await popup({
    currentPage: () => page,
    activeTab: () => ({ id: 12, url: page.location.href, status: "complete" }),
    navigate(href) { visits.push(href); page = fixture({ href }); }
  }, f);
  assert.deepEqual(visits, ["https://www.google.com/webhp?aep=11"]);
  assert.equal(view.boxes().length, 3);
});

for (const kind of ["delete", "export"]) {
  test("Startup preserves the last " + kind + " report on a page without history", async () => {
    const f = await popup({}, exportFixture());
    f.choose(0);
    if (kind === "delete") f.get("review").click();
    await f.get(kind === "delete" ? "confirm" : "export").onclick();
    const before = (await f.call("report")).batch;
    assert.equal(before.kind, kind);
    assert.equal(before.running, false);
    f.location.href = "https://www.google.com/";
    f.list.parentElement.parentElement.remove();
    f.main.replaceChildren();
    const visits = [];
    await popup({ navigate: target => visits.push(target) }, f);
    assert.deepEqual(visits, []);
    assert.deepEqual((await f.call("report")).batch, before);
  });
}

test("The menu warning survives selection, filtering, Load all and an independent export", async () => {
  const options = { label: "Delete all" };
  const f = await popup(options, exportFixture(options));
  const notice = f.get("pageWarning");
  const check = () => {
    assert.equal(notice.textContent, deletionWarning);
    assert.equal(f.get("review").disabled, true);
  };
  check();
  f.choose(0);
  check();
  assert.equal(f.get("export").disabled, false);
  f.selectAll();
  check();
  f.selectAll(false);
  check();
  f.get("filter").value = "missing";
  f.get("filter").oninput();
  assert.equal(f.get("status").textContent, "No matching chats.");
  check();
  f.get("filter").value = "";
  f.get("filter").oninput();
  check();
  const loading = f.get("load").onclick();
  check();
  await loading;
  check();
  f.choose(0);
  const exporting = f.get("export").onclick();
  check();
  await exporting;
  check();
  assert.equal(f.downloads.length, 1);
  assert.match(f.get("status").textContent, /Exported 1 of 1/);
  assert.deepEqual(f.log, ["menu:a", "close:a", "open:a"]);
});

test("The history warning clears only on a successful scan", async () => {
  const f = fixture();
  const panel = f.list.parentElement.parentElement;
  panel.remove();
  const view = await popup({}, f);
  assert.equal(view.get("pageWarning").textContent, historyWarning);
  const failed = view.get("refresh").onclick();
  assert.equal(view.get("pageWarning").textContent, historyWarning);
  await failed;
  assert.equal(view.get("pageWarning").textContent, historyWarning);
  f.document.body.append(panel);
  await view.get("refresh").onclick();
  assert.equal(view.boxes().length, 3);
  assert.doesNotMatch(view.get("pageWarning").textContent, /history is unavailable/);
  view.choose(0);
  assert.equal(view.get("review").disabled, true);
  assert.deepEqual(f.log, []);
  const recovered = await popup({}, f);
  assert.equal(recovered.get("pageWarning").textContent, "");
  recovered.choose(0);
  assert.equal(recovered.get("review").disabled, false);
});

test("A temporary panel failure cannot clear an unverified menu warning", async () => {
  const f = await popup({ label: "Delete all" });
  const panel = f.list.parentElement.parentElement;
  panel.remove();
  await f.get("refresh").onclick();
  assert.equal(f.get("pageWarning").textContent, historyWarning);
  f.document.body.append(panel);
  await f.get("refresh").onclick();
  f.choose(1);
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  assert.equal(f.get("review").disabled, true);
  assert.deepEqual(f.log, ["menu:a", "close:a"]);
});

for (const failed of ["a", "c"]) test("One successful preview clears the old batch warning after a failure on " + failed, async () => {
  let broken = false;
  const page = fixture({ onOpen({ node, menu }) {
    if (broken && node.querySelector('[data-thread-id="' + failed + '"]')) {
      menu.lastElementChild.removeAttribute("data-id");
    }
  } });
  // Keep the failed chat first on reopen, even after a partial deletion.
  page.list.children[1].remove();
  const f = await popup({}, page);
  f.selectAll();
  f.get("review").click();
  broken = true;
  await f.get("confirm").onclick();
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  assert.equal(f.get("review").disabled, true);
  const clicks = f.log.filter(e => e.startsWith("item:"));
  assert.deepEqual(clicks, failed === "a" ? [] : ["item:a"]);

  broken = false;
  const reopened = await popup({}, f);
  assert.deepEqual(f.log.slice(-2), ["menu:" + failed, "close:" + failed]);
  for (const refresh of [false, true]) {
    if (refresh) await reopened.get("refresh").onclick();
    assert.equal(reopened.get("pageWarning").textContent, "");
    assert.doesNotMatch(reopened.get("status").textContent, /check for extension updates/i);
    if (failed === "c") assert.equal(reopened.get("status").textContent, "Removed 1 of 2.");
    reopened.choose(0);
    assert.equal(reopened.get("review").disabled, false);
  }
  assert.deepEqual(f.log.filter(e => e.startsWith("item:")), clicks);
  if (failed === "c") {
    f.list.insertAdjacentHTML("beforeend", row("a"));
    await reopened.get("refresh").onclick();
    assert.equal((await f.call("report")).batch.done, 0);
    assert.doesNotMatch(reopened.get("status").textContent, /Removed 1/);
  }
});

test("A new batch failure still blocks deletion after recovery", async () => {
  const options = {};
  const f = fixture(options);
  for (let attempt = 0; attempt < 2; attempt++) {
    const current = await popup({}, f);
    current.choose(0);
    assert.equal(current.get("review").disabled, false);
    current.get("review").click();
    options.label = "Delete all";
    await current.get("confirm").onclick();
    options.label = "Delete";
    assert.equal(current.get("pageWarning").textContent, deletionWarning);
    current.choose(0);
    assert.equal(current.get("review").disabled, true);
  }
  assert.ok(!f.log.some(e => e.startsWith("item:")));
});

test("A different preview failure keeps the latest instructions until the menu passes", async () => {
  const options = { label: "Delete all" };
  const f = await popup(options);
  assert.equal(f.get("pageWarning").textContent, deletionWarning);
  options.label = "Delete";
  options.stuckMenu = true;
  const retry = await popup({}, f);
  const notice = retry.get("pageWarning");
  retry.choose(0);
  assert.match(notice.textContent, /Close the Google menu/);
  assert.ok(!notice.textContent.includes(pageChanged));
  assert.equal(retry.get("review").disabled, true);
  assert.equal(retry.get("export").disabled, false);
  retry.get("filter").value = "missing";
  retry.get("filter").oninput();
  assert.match(notice.textContent, /Close the Google menu/);
  options.stuckMenu = false;
  f.document.getElementById("menu-a").remove();
  await retry.get("refresh").onclick();
  assert.match(notice.textContent, /Close the Google menu/);
  const recovered = await popup({}, f);
  recovered.choose(0);
  assert.equal(recovered.get("pageWarning").textContent, "");
  assert.equal(recovered.get("review").disabled, false);
});

test("A missing panel hides the previous Load all count on refresh and reopen", async () => {
  const f = await popup();
  await f.get("load").onclick();
  assert.equal(f.get("status").textContent, "Chats available — 3.");
  const panel = f.list.parentElement.parentElement;
  panel.remove();
  await f.get("refresh").onclick();
  for (const view of [f, await popup({}, f)]) {
    assert.equal(view.get("pageWarning").textContent, historyWarning);
    assert.equal(view.get("status").textContent, "");
    assert.equal(view.boxes().length, 0);
    assert.equal(view.get("review").disabled, true);
  }
  f.document.body.append(panel);
  f.list.lastElementChild.remove();
  const recovered = await popup({}, f);
  assert.equal(recovered.get("pageWarning").textContent, "");
  assert.equal(recovered.get("status").textContent, "Chats available — 2.");
});

test("Refresh cannot replace a newer menu failure with an old partial deletion error", async () => {
  const options = { onOpen({ node, menu }) {
    if (node.querySelector('[data-thread-id="c"]')) menu.lastElementChild.removeAttribute("data-id");
  } };
  const f = await popup(options);
  f.selectAll();
  f.get("review").click();
  await f.get("confirm").onclick();
  assert.equal(f.get("status").textContent, "Removed 1 of 2.");
  options.stuckMenu = true;
  const retry = await popup({}, f);
  assert.match(retry.get("pageWarning").textContent, /Close the Google menu/);
  await retry.get("refresh").onclick();
  assert.equal(retry.get("status").textContent, "Removed 1 of 2.");
  assert.match(retry.get("pageWarning").textContent, /Close the Google menu/);
  retry.choose(0);
  assert.equal(retry.get("review").disabled, true);
});
