/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

"use strict";

const $ = id => document.getElementById(id);
const filter = $("filter");
const star = $("favorite");
const pageWarning = $("pageWarning");
const selected = new Set();
let favorites;
let tabId;
let rows = [];
let activeId;
let lastId;
let mode = "select";
let menuReady = false;
let menuWarning = "";
let batchBeforePreview = null;
let queue = [];
let stopping = false;
let batchId = null;

function status(content, warning = false) {
  $("status").replaceChildren(content);
  $("status").classList.toggle("warning", warning);
}

function filtered() {
  const query = filter.value.trim().toLowerCase();
  return rows.filter(item => item.title.toLowerCase().includes(query));
}

function favoriteIndex() {
  const query = filter.value.trim().toLowerCase();
  return favorites.findIndex(text => text.toLowerCase() === query);
}

function updateStar() {
  const saved = favoriteIndex() !== -1;
  star.disabled = !filter.value.trim();
  star.textContent = saved ? "★" : "☆";
  star.title = saved ? "Remove filter from favorites" : "Add filter to favorites";
  star.setAttribute("aria-pressed", String(saved));
}

function renderFavorites() {
  const tags = $("favorites");
  tags.replaceChildren();
  for (const text of favorites) {
    const tag = document.createElement("button");
    tag.textContent = text.replace(/\s.*/s, "…");
    tag.title = text;
    tag.setAttribute("aria-label", text);
    tag.dir = "auto";
    tag.onclick = () => {
      filter.value = text;
      filter.oninput();
    };
    tags.append(tag);
  }
}

function counters() {
  const matches = filtered();
  const plain = matches.filter(t => !t.pinned);
  const count = plain.filter(t => selected.has(t.id)).length;
  $("all").disabled = !plain.length && !selected.size;
  $("all").checked = selected.size > 0 && count === plain.length;
  $("all").indeterminate = count > 0 && count < plain.length;
  $("count").textContent = "Select all (" + plain.length + ")";
  $("review").textContent = "Delete (" + selected.size + ")";
  $("export").textContent = "Export MD (" + selected.size + ")";
  $("export").disabled = !selected.size;
  $("review").disabled = !menuReady || !selected.size;
}

function render() {
  const select = mode === "select";
  const review = mode === "review";
  const busy = mode === "load" || mode === "delete" || mode === "export";
  $("refresh").disabled = !select || tabId === undefined;
  $("tools").hidden = !select || !rows.length;
  $("load").disabled = !rows.length;
  $("load").hidden = $("review").hidden = $("export").hidden = !select;
  $("review").disabled = !select || !menuReady || !selected.size;
  $("back").hidden = $("confirm").hidden = !review;
  $("confirm").disabled = !review;
  $("stop").hidden = !busy;
  $("stop").disabled = stopping;
  $("status").classList.toggle("loading", mode === "scan" || mode === "preview" || mode === "load");
  $("progress").hidden = mode !== "delete" && mode !== "export";
  $("list").hidden = !select && !review;
  $("confirm").textContent = "Delete permanently (" + queue.length + ")";
  const list = $("list");
  list.replaceChildren();
  if (!select && !review) return;
  const shown = review ? queue : filtered();
  for (const thread of shown) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = selected.has(thread.id);
    box.disabled = review;
    const title = document.createElement("span");
    title.textContent = thread.title || "Untitled chat";
    title.title = thread.title;
    title.dir = "auto";
    label.append(box, title);
    if (thread.pinned) {
      const pin = document.createElement("em");
      pin.textContent = "Pinned";
      label.append(pin);
    }
    box.addEventListener("click", event => {
      if (mode !== "select") return;
      const start = shown.findIndex(t => t.id === lastId);
      const end = shown.indexOf(thread);
      const range = event.shiftKey && start >= 0;
      const batch = range ? shown.slice(Math.min(start, end), Math.max(start, end) + 1) : [thread];
      for (const t of batch) {
        if (range && t.pinned && t !== thread) continue;
        if (box.checked) selected.add(t.id);
        else selected.delete(t.id);
      }
      lastId = thread.id;
      if (range) {
        const boxes = list.querySelectorAll("input");
        shown.forEach((t, i) => { boxes[i].checked = selected.has(t.id); });
      }
      counters();
      status("");
    });
    list.append(label);
  }
  counters();
}

async function request(op, data = {}) {
  let response;
  try {
    response = await browser.tabs.sendMessage(tabId, { channel: "google-ai-mode-helper-v1", op, ...data },
      { frameId: 0 });
  } catch {
    throw new Error("Lost connection to the page. Reopen the popup to check progress.");
  }
  if (!response) throw new Error("Reload the Google AI Mode tab.");
  if (response.error && !response.batch) throw new Error(response.error);
  return response;
}

function resultText(job, available) {
  if (job.error === AIM_CONFIG.pageChanged) {
    if (job.kind === "load") return "Could not load more chats.";
    if (job.kind === "export") return "Could not export chats.";
    return "Removed " + job.done + " of " + job.total + ".";
  }
  if (job.kind === "export") {
    const count = job.error || (job.stopping ? "Stopped. " : "") +
      "Exported " + (job.done - job.skipped.length) + " of " + job.total + ".";
    return [count, ...job.skipped].join("\n");
  }
  if (job.kind === "load") {
    if (job.error) return job.error;
    if (available === undefined) return "";
    return (job.stopping ? "Stopped. " : "") + "Chats available — " + available +
      (job.limited ? ". Loading timed out. Click Load all again to continue." : ".");
  }
  if (!job.done && job.error) return job.error;
  if (job.error) return "Removed " + job.done + " of " + job.total + ". " + job.error;
  return "Removed " + job.done + (job.done === 1 ? " chat" : " chats");
}

async function stopBatch() {
  if (batchId === null) return;
  try {
    await request("stop", { id: batchId });
  } catch (error) {
    stopping = false;
    $("stop").disabled = false;
    status(error.message, true);
  }
}

// Reopen the popup without sending the deletion request again.
async function monitor(job) {
  mode = job.kind;
  batchId = job.id;
  stopping = stopping || job.stopping;
  if (stopping && !job.stopping) await stopBatch();
  render();
  while (job.running) {
    $("progress").max = job.total || 1;
    $("progress").value = job.done;
    $("stop").disabled = stopping || job.stopping;
    const count = job.kind === "load" ? "Chats loaded — " + job.done :
      job.done === job.total ? "Preparing download" : "Chat " + (job.done + 1) + " of " + job.total;
    status(stopping || job.stopping ? "Stopping after the current operation…" :
      count + ". !Please don't close this pop-up window!");
    await new Promise(resolve => setTimeout(resolve, AIM_CONFIG.ms.progress));
    job = (await request("report")).batch;
    if (!job || job.id !== batchId) throw new Error("The queue changed. Refresh the list.");
  }
  return request("scan");
}

// A list refresh cannot verify the menu. Keep this notice separate from
// progress, filter changes and the results of other operations.
function showPageWarning(job, historyMissing, detail = AIM_CONFIG.pageChanged) {
  menuReady = false;
  if (historyMissing) {
    pageWarning.textContent = "Chat history is unavailable.\n" + AIM_CONFIG.pageChanged;
  } else {
    menuWarning = "Chat deletion is disabled.\n" + detail;
    pageWarning.textContent = menuWarning;
  }
  const result = job ? resultText(job, historyMissing ? undefined : rows.length) : "";
  status(result, !!(job?.error || job?.skipped?.length));
}

function displayScan(response) {
  const job = response.batch;
  activeId = response.activeId;
  update(response.rows || [], job?.kind === "load" && !job.error);
  const historyMissing = response.error === AIM_CONFIG.pageChanged;
  if (historyMissing || (job?.error === AIM_CONFIG.pageChanged && job.id !== batchBeforePreview)) {
    return showPageWarning(job, historyMissing);
  }
  if (!response.error && response.rows) {
    const unchecked = rows.length && !menuReady && !menuWarning;
    pageWarning.textContent = unchecked ? "Deletion disabled. Reopen the popup to check the page." : menuWarning;
  }
  if (job) {
    const result = resultText(job, response.rows?.length);
    status([result, response.error].filter(Boolean).join(" "), !!(job.error || job.skipped?.length || response.error));
  } else if (!rows.length) {
    status("No chats found in the Google AI Mode history panel.", true);
  } else {
    status("");
  }
}

function finishMonitoring() {
  batchId = null;
  stopping = false;
  mode = "select";
  render();
}

function update(next, keepSelection = false) {
  const old = new Map(rows.map(t => [t.id, t]));
  const keep = keepSelection ? next.filter(t => {
    const prior = old.get(t.id);
    return selected.has(t.id) && prior?.pinned === t.pinned;
  }) : [];
  rows = next;
  selected.clear();
  for (const t of keep) selected.add(t.id);
  lastId = undefined;
}

const deleteTarget = ({ id, pinned }) => ({ id, pinned });

async function checkMenu(thread) {
  menuReady = false;
  mode = "preview";
  render();
  const result = await request("preview", { thread: deleteTarget(thread) });
  if (!result.menuReady) throw new Error(result.error || "Could not check the menu.");
  menuReady = true;
  menuWarning = "";
}

function entryURL(href) {
  const source = new URL(href);
  const params = source.searchParams;
  const target = new URL(AIM_CONFIG.entry, source.origin);
  // Keep the selected account. Never forward a search, thread ID or tracking parameters.
  if ((source.pathname === target.pathname && params.get("aep") === target.searchParams.get("aep")) || params.has("mtid") ||
      (params.has(AIM_CONFIG.mode.parameter) && params.get("q"))) return;
  const accounts = params.getAll("authuser");
  if (accounts.length > 1) return;
  if (accounts.length) target.searchParams.set("authuser", accounts[0]);
  return target;
}

function installProcessor() {
  return browser.scripting.executeScript({
    target: { tabId }, files: ["googleAiModeConfig.js", "googleAiModeCommands.js", "googleAiModeProcessor.js"]
  });
}

async function initialScan() {
  const activeTab = async () => (await browser.tabs.query({ active: true, currentWindow: true }))[0];
  const source = await activeTab();
  if (!isAimURL(source?.url)) throw new Error(AIM_CONFIG.openAiMode);
  tabId = source.id;
  const target = entryURL(source.url);
  await installProcessor();
  const result = await request("scan", { opening: true, allowEntry: !!target });
  if (!target || !result.needsEntry) return result;

  // A slow sidebar check must never replace a different page or tab.
  const current = await activeTab();
  if (current?.id !== tabId || current.url !== source.url || current.pendingUrl || current.status === "loading") {
    throw new Error("The page changed. Reopen the popup.");
  }
  // The user may have typed or the history may have appeared during the tab query.
  const verified = await request("verifyEntry", { href: source.url });
  if (!verified.needsEntry) return verified;
  status("Opening Google AI Mode…");
  await browser.tabs.update(tabId, { url: target.href });
  const deadline = Date.now() + AIM_CONFIG.ms.navigation;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, AIM_CONFIG.ms.poll));
    const tab = await activeTab();
    if (tab?.id !== tabId) break;
    if ((tab.status && tab.status !== "complete") || tab.pendingUrl || tab.url === source.url) continue;
    if (!isAimURL(tab.url)) break;
    const next = new URL(tab.url);
    if (next.origin !== target.origin || next.searchParams.has("mtid") || next.searchParams.get("q") ||
        next.searchParams.get("authuser") !== target.searchParams.get("authuser")) break;
    // A navigation replaces the content script. Never request a second navigation.
    try { await installProcessor(); }
    catch { break; } // Some browsers revoke activeTab on navigation.
    return request("scan", { opening: true });
  }
  throw new Error("Reopen the extension on the Google AI Mode tab to read history.");
}

async function refresh(opening) {
  mode = "scan";
  render();
  status("Loading chat history…");
  let response;
  try {
    response = opening ? await initialScan() : await request("scan", { opening });
    if (response.batch?.running) response = await monitor(response.batch);
    filter.value = "";
    updateStar();
    selected.clear();
    if (opening && response.rows?.length) {
      // The tab keeps the batch to detect chats that reappear. Its error
      // must not override a newer menu result on this or later scans.
      batchBeforePreview = response.batch?.id ?? null;
      await checkMenu(response.rows[0]);
    }
    displayScan(response);
  } catch (error) {
    update(response?.rows || []);
    if (error.message === AIM_CONFIG.openAiMode) {
      const link = document.createElement("a");
      link.href = "https://www.google.com/search?udm=50";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open Google AI Mode";
      return status(link, true);
    }
    if (mode === "preview") return showPageWarning(response.batch, false, error.message);
    if (error.message === AIM_CONFIG.pageChanged) return showPageWarning(response?.batch, true);
    const job = response?.batch;
    const result = job && !job.running ? resultText(job, response.rows?.length) : "";
    status((result ? result + " " : "") + "Deletion disabled. " + error.message, true);
  } finally {
    finishMonitoring();
  }
}

async function start(kind) {
  const deleting = kind === "delete";
  if (deleting ? mode !== "review" || !queue.length : mode !== "select") return;
  if (kind === "export") {
    queue = rows.filter(t => selected.has(t.id));
    if (!queue.length) return;
  }
  mode = kind;
  stopping = false;
  $("progress").max = queue.length || 1;
  $("progress").value = 0;
  render();
  status(kind === "load" ? "Loading chat history…" : "Sending the selection to the Google tab…");
  try {
    if (kind === "export") {
      const files = queue.length > 1 ? ["jszip.min.js", "googleAiModeExport.js"] : ["googleAiModeExport.js"];
      await browser.scripting.executeScript({ target: { tabId }, files });
    }
    const { batch } = deleting
      ? await request("start", { threads: queue.map(deleteTarget), activeId })
      : await request(kind, { threads: queue });
    if (!batch) throw new Error("Could not start the queue.");
    displayScan(await monitor(batch));
  } catch (error) {
    update([]);
    if (error.message === AIM_CONFIG.pageChanged) return showPageWarning(null, !deleting);
    status(error.message, true);
  } finally {
    queue = [];
    finishMonitoring();
  }
}

$("refresh").onclick = () => refresh(false);
$("load").onclick = () => start("load");
$("export").onclick = () => start("export");
star.onclick = () => {
  const text = filter.value.trim();
  if (!text) return;
  const index = favoriteIndex();
  const next = index === -1 ? [...favorites, text] : favorites.toSpliced(index, 1);
  try {
    localStorage.setItem("favoriteFilters", JSON.stringify(next));
  } catch {
    return status("Could not save favorite filters.", true);
  }
  favorites = next;
  renderFavorites();
  updateStar();
};
filter.oninput = () => {
  updateStar();
  lastId = undefined;
  status(rows.length && !filtered().length ? "No matching chats." : "");
  render();
};
$("all").onchange = () => {
  const matches = filtered();
  if ($("all").checked) {
    for (const t of matches) if (!t.pinned) selected.add(t.id);
  } else {
    selected.clear();
  }
  lastId = undefined;
  status(matches.length ? "" : "No matching chats.");
  render();
};
$("review").onclick = () => {
  if (!menuReady || !selected.size || mode !== "select") return;
  queue = rows.filter(t => selected.has(t.id));
  if (activeId) queue.sort((a, b) => (a.id === activeId) - (b.id === activeId));
  mode = "review";
  const pins = queue.filter(t => t.pinned).length;
  status((pins ? "Pinned chats selected — " + pins + ". " : "") +
    "You cannot undo deletion. Once you confirm, deletion continues even if you close the popup.", true);
  render();
  $("list").scrollTop = 0;
  $("back").focus();
};
$("back").onclick = () => {
  queue = [];
  mode = "select";
  status("");
  render();
};
$("confirm").onclick = () => start("delete");
$("stop").onclick = () => {
  stopping = true;
  $("stop").disabled = true;
  status("Stopping after the current operation…");
  return stopBatch();
};

try {
  const saved = JSON.parse(localStorage.getItem("favoriteFilters") || "[]");
  favorites = saved.filter(text => typeof text === "string" && text.trim());
} catch {
  favorites = [];
}
renderFavorites();
refresh(true);
