/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

"use strict";

const $ = id => document.getElementById(id);
const filter = $("filter");
const star = $("favorite");
const selected = new Set();
let favorites;
let tabId;
let rows = [];
let activeId;
let lastId;
let mode = "select";
let menuReady = false;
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

function updateMenuTest() {
  $("testMenu").hidden = mode !== "select" || !$("debug").checked;
  $("testMenu").disabled = $("debug").disabled || selected.size !== 1;
}

function counters() {
  updateMenuTest();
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
  if (!select && !review) return updateMenuTest();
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

function closeLog() {
  $("debugReport").hidden = true;
  $("debugJSON").value = "";
  $("debugSummary").textContent = "";
  $("downloadDebug").removeAttribute("href");
  $("copyState").textContent = "";
}

// Fetch before the separate Copy click so WebKit still has a user gesture.
$("copyDebug").onclick = async () => {
  const field = $("debugJSON");
  const text = field.value;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (field.value === text) $("copyState").textContent = "Copied.";
  } catch {
    if (field.value !== text) return;
    field.focus();
    field.select();
    $("copyState").textContent = "Use Copy on the selected text.";
  }
};
$("closeDebug").onclick = closeLog;

async function debugControl(action) {
  const box = $("debug"), save = $("saveDebug"), clear = $("clearDebug");
  box.disabled = save.disabled = clear.disabled = true;
  updateMenuTest();
  if (action !== "status") closeLog();
  try {
    const state = await request("debug", { action });
    $("debugTools").hidden = false;
    box.checked = state.active;
    box.disabled = state.captured;
    save.disabled = clear.disabled = !state.count;
    $("debugState").textContent = state.captured ? "Captured" : state.active ? "Recording" : state.count ? "Paused" : "";
    if (action === "status" && state.captured && !$("debugReport").hidden) return debugControl("save");
    if (action !== "save" || !state.count) return;
    const text = JSON.stringify({ ...state.log, version: browser.runtime.getManifest().version }, null, 2);
    // Keep a short failure code readable even without clipboard or downloads.
    const events = state.log.events;
    const failure = events.at(-1);
    if (failure?.event === "failure") {
      const parts = [failure.step, failure.reason];
      if (failure.reason === "command-not-recognized") {
        const items = events.findLast(e => e.event === "candidates");
        if (items) parts.push(items.owner, items.flags.some(item => item.marked) ? "marker found" : "no marker");
      }
      $("debugSummary").textContent = parts.filter(Boolean).join(" · ");
    }
    $("debugJSON").value = text;
    $("debugReport").hidden = false;
    $("downloadDebug").href = "data:application/json;charset=utf-8," + encodeURIComponent(text);
  } catch {
    $("debugState").textContent = "Unavailable";
  } finally {
    updateMenuTest();
  }
}

$("debug").onchange = () => debugControl($("debug").checked ? "enable" : "pause");
$("saveDebug").onclick = () => debugControl("save");
$("clearDebug").onclick = () => debugControl("clear");

function resultText(job) {
  if (job.kind === "export") {
    const count = job.error || (job.stopping ? "Stopped. " : "") +
      "Exported " + (job.done - job.skipped.length) + " of " + job.total + ".";
    return [count, ...job.skipped].join("\n");
  }
  if (job.kind === "load") {
    return job.error || (job.stopping ? "Stopped. " : "") + "Chats available — " + job.done +
      (job.limited ? ". Click Load all again to continue." : ".");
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
      count + ". You can close the popup.");
    await new Promise(resolve => setTimeout(resolve, AIM_CONFIG.ms.progress));
    job = (await request("report")).batch;
    if (!job || job.id !== batchId) throw new Error("The queue changed. Refresh the list.");
  }
  return request("scan");
}

function showPageWarning(job) {
  menuReady = false;
  if (job?.kind === "delete" && (job.done || job.error)) return status(resultText(job), true);
  let result = "";
  if (job?.kind === "export" && !job.error) result = resultText(job) + " ";
  status(result + AIM_CONFIG.pageChanged, true);
}

function displayScan(response) {
  activeId = response.activeId;
  update(response.rows || [], response.batch?.kind === "load" && !response.batch.error);
  if (response.error === AIM_CONFIG.pageChanged || response.batch?.error === AIM_CONFIG.pageChanged) {
    showPageWarning(response.batch);
  } else if (response.batch?.kind === "export") {
    const job = response.batch;
    status(resultText(job) + (response.error ? " " + response.error : ""),
      !!(job.error || job.skipped.length || response.error));
  } else if (rows.length && !menuReady) {
    status("Deletion disabled. Reopen the popup to check the page.", true);
  } else if (response.batch) {
    const job = response.batch;
    status(resultText(job) + (response.error ? " " + response.error : ""), !!(job.error || response.error));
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
}

$("testMenu").onclick = async () => {
  if (mode !== "select" || !$("debug").checked || $("debug").disabled || selected.size !== 1) return;
  const thread = rows.find(t => selected.has(t.id));
  if (!thread) return;
  const readyBeforeTest = menuReady;
  closeLog();
  status("Checking the selected menu…");
  try {
    await checkMenu(thread);
    menuReady = readyBeforeTest;
    status("Menu checked. No delete command sent.");
  } catch (error) {
    status(error.message, true);
  } finally {
    finishMonitoring();
    await debugControl("status");
  }
};

async function refresh(opening) {
  mode = "scan";
  render();
  status("Loading chat history…");
  let response;
  try {
    if (opening) {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!isAimURL(tab?.url)) throw new Error(AIM_CONFIG.openAiMode);
      tabId = tab.id;
      await browser.scripting.executeScript({
        target: { tabId }, files: ["googleAiModeConfig.js", "googleAiModeCommands.js", "googleAiModeDebug.js", "googleAiModeProcessor.js"]
      });
      await debugControl("status");
    }
    response = await request("scan", { opening });
    if (response.batch?.running) response = await monitor(response.batch);
    filter.value = "";
    updateStar();
    selected.clear();
    if (opening && response.rows?.length) await checkMenu(response.rows[0]);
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
    if (error.message === AIM_CONFIG.pageChanged) return showPageWarning(response?.batch);
    const result = response?.batch && !response.batch.running ? resultText(response.batch) + " " : "";
    status(result + "Deletion disabled. " + error.message, true);
  } finally {
    finishMonitoring();
    if (!$("debugTools").hidden) await debugControl("status");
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
    status(error.message, true);
  } finally {
    queue = [];
    finishMonitoring();
    if (!$("debugTools").hidden) await debugControl("status");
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
