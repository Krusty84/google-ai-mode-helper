/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

globalThis.AIM_CONFIG = {
  // Google Search domains from https://www.google.com/supported_domains
  origins: [
    "ad", "ae", "al", "am", "as", "at", "az", "ba", "be", "bf", "bg", "bi",
    "bj", "bs", "bt", "by", "ca", "cat", "cd", "cf", "cg", "ch", "ci", "cl",
    "cm", "cn", "co.ao", "co.bw", "co.ck", "co.cr", "co.id", "co.il", "co.in", "co.jp", "co.ke", "co.kr",
    "co.ls", "co.ma", "co.mz", "co.nz", "co.th", "co.tz", "co.ug", "co.uk", "co.uz", "co.ve", "co.vi", "co.za",
    "co.zm", "co.zw", "com", "com.af", "com.ag", "com.ar", "com.au", "com.bd", "com.bh", "com.bn", "com.bo", "com.br",
    "com.bz", "com.co", "com.cu", "com.cy", "com.do", "com.ec", "com.eg", "com.et", "com.fj", "com.gh", "com.gi", "com.gt",
    "com.hk", "com.jm", "com.kh", "com.kw", "com.lb", "com.ly", "com.mm", "com.mt", "com.mx", "com.my", "com.na", "com.ng",
    "com.ni", "com.np", "com.om", "com.pa", "com.pe", "com.pg", "com.ph", "com.pk", "com.pr", "com.py", "com.qa", "com.sa",
    "com.sb", "com.sg", "com.sl", "com.sv", "com.tj", "com.tr", "com.tw", "com.ua", "com.uy", "com.vc", "com.vn", "cv",
    "cz", "de", "dj", "dk", "dm", "dz", "ee", "es", "fi", "fm", "fr", "ga",
    "ge", "gg", "gl", "gm", "gr", "gy", "hn", "hr", "ht", "hu", "ie", "im",
    "iq", "is", "it", "je", "jo", "kg", "ki", "kz", "la", "li", "lk", "lt",
    "lu", "lv", "md", "me", "mg", "mk", "ml", "mn", "mu", "mv", "mw", "ne",
    "nl", "no", "nr", "nu", "pl", "pn", "ps", "pt", "ro", "rs", "ru", "rw",
    "sc", "se", "sh", "si", "sk", "sm", "sn", "so", "sr", "st", "td", "tg",
    "tl", "tm", "tn", "to", "tt", "vu", "ws"
  ].flatMap(suffix => [`https://google.${suffix}`, `https://www.google.${suffix}`]),
  paths: ["/search", "/search/"],
  startPaths: ["/", "/webhp"],
  mode: { parameter: "udm", value: "50" },
  entry: "/webhp?aep=11",
  openAiMode: "Open Google AI Mode.",
  pageChanged: "Google AI Mode may have changed. Please check for extension updates.",

  panel: '[data-xid="aim-threads-view"], #aim-lhs-panel-threads-view-container',
  panelId: "aim-lhs-panel-threads-view-container",
  historyList: '[data-xid="threads-list-root"]',
  expand: ':is(button, [role="button"])[aria-controls][aria-expanded="false"]',
  sidebar: '[data-xid="m3fCN"]',
  openSidebar: 'button[jsname="JIu0P"]:not([aria-controls])',
  openRail: '[data-lhsb="rail"] button[data-lhsb="open"]:not([aria-controls])',
  historyButtons(opening) {
    const sidebar = opening ? this.sidebar : this.sidebar + ":has(#" + this.panelId + ")";
    return [this.expand, sidebar + " " + this.openSidebar, this.openRail].join(", ");
  },
  row: 'li, [role="listitem"]',
  thread: "[data-thread-id]",
  activeThread: '[aria-current="page"], [aria-current="true"], [aria-selected="true"]',
  session: '[data-session-thread-id]',
  conversation: '[jsname="coFSxe"], [jsname="guest_container_"], main, [role="main"]',
  turn: '[data-xid="aim-mars-turn-root"]',
  prompt: '[data-message-author-role="user"], :is([data-xid="aim-mars-turn-root"], [data-session-thread-id]) [role="heading"]',
  promptText: '[role="heading"]',
  promptSpan: 'span[jsname="eFVkfb"]',
  answer: '[data-xid="VpUvz"], [jsname="KFl8ub"], [data-message-author-role="assistant"], [data-xid="aim-mars-turn-root"] [data-streaming-container]',
  sources: '[data-xid="aim-aside-initial-corroboration-container"], [data-citation]',
  citation: '[data-icl-uuid]',
  link: 'a[href]',
  skip: 'button, [role="button"], input, textarea, select, svg, script, style, noscript, iframe, template',
  exportUI: 'nav, form, dialog, [role="menu"], [role="toolbar"], [role="tooltip"], [role="status"], [role="alert"]',
  pending: '[aria-busy="true"], [role="progressbar"], [data-streaming="true"], [data-complete="false"]',
  // List presentation and export only.
  title: '[data-thread-title], [role="heading"]',
  fullTitleAttributes: ["data-thread-title", "title"],
  pin: '[data-pinned="true"], [role="img"]:not([aria-hidden="true"])',
  pinExclude: 'button, [role="button"], [role="menuitem"]',
  trigger: ':is(button, [role="button"]):is([aria-haspopup="menu"], [aria-haspopup="true"])',
  actionPrefix: "actions-button-",
  get actionHost() { return '[id^="' + this.actionPrefix + '"]'; },
  control: 'button, [role="button"]',
  linked: '[aria-controls], [aria-owns]',
  identified: '[id]',
  popupMenu: '[role="menu"]',
  popupItem: '[role="menuitem"]',
  get menu() { return this.popupMenu + ', [role="listbox"], [role="list"]:not([data-xid="threads-list-root"]), g-menu'; },
  deleteMarker: '[data-id="deleteButton"]',
  get directItem() { return this.popupItem + ', ' + this.deleteMarker; },
  menuItem: 'button, [role="button"], [role="menuitem"], [role="option"], g-menu-item, [role="listitem"][jsaction], a[href]',
  dialog: 'dialog[open], [aria-modal="true"], [role="alertdialog"], [role="dialog"]',
  confirm: ':is(button, [role="button"])',
  decorative: 'svg',
  icon: '[aria-hidden="true"]',
  iconWords: ["delete", "delete_outline", "delete_forever"],
  more: 'button, [role="button"]',
  hidden: '[hidden], [aria-hidden="true"]',
  disabled: '[disabled], [aria-disabled="true"], [inert]',
  attributes: { id: "data-thread-id", label: "aria-label", controls: "aria-controls", session: "data-session-thread-id", citation: "data-icl-uuid" },

  ms: {
    poll: 100, scroll: 150, progress: 350, panel: 3000, sidebar: 6000, trigger: 2500, menu: 3000, dialog: 4500, removal: 12000,
    menuReady: 120, confirmReady: 250, settle: 1600, load: 1000, chat: 20000, chatReady: 1400, navigation: 15000
  },
  loading: { quietMs: 8000, timeoutMs: 30000 }
};

globalThis.isAimURL = function (href) {
  const c = globalThis.AIM_CONFIG;
  try {
    const url = new URL(href);
    const modes = url.searchParams.getAll(c.mode.parameter);
    // Google can drop udm during navigation. The driver also checks for the AI Mode panel.
    return c.origins.includes(url.origin) && (c.paths.includes(url.pathname) || c.startPaths.includes(url.pathname)) &&
      (!modes.length || (modes.length === 1 && modes[0] === c.mode.value));
  } catch {
    return false;
  }
};
void 0;
