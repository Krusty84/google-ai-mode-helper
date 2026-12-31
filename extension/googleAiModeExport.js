/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

(() => {
  "use strict";
  const c = AIM_CONFIG;
  const ui = [c.exportUI, c.dialog].join(", ");
  const skip = [c.skip, ui, c.sources].join(", ");
  const escape = text => text.replace(/([\\`*_[\]<>~])/g, "\\$1");
  // Collapse gaps between Markdown blocks without changing whitespace inside code.
  const clean = text => text.trim().replace(/^(`{3,})[^\n]*\n[\s\S]*?^\1$|[ \t]+\n|\n{3,}/gm,
    (match, fence) => fence ? match : match.startsWith("\n") ? "\n\n" : "\n");

  function urlOf(raw) {
    if (!raw || raw.startsWith("#") || !URL.canParse(raw, location.href)) return;
    const url = new URL(raw, location.href);
    if (url.protocol !== "https:" && url.protocol !== "http:") return;
    if (url.origin === location.origin && url.pathname === "/url") {
      const target = url.searchParams.get("q") || url.searchParams.get("url");
      if (/^https?:\/\//i.test(target) && URL.canParse(target)) return new URL(target).href;
    }
    return url.href;
  }

  function link(label, url) {
    return "[" + (label || escape(new URL(url).hostname)) + "](" +
      url.replaceAll("(", "%28").replaceAll(")", "%29") + ")";
  }

  // Check the live DOM. A selector lookup can jump past a hidden wrapper,
  // and a detached clone loses the styles that hide notifications.
  function excluded(node, stop = node.parentElement, { source = false } = {}) {
    for (let el = node; el && el !== stop; el = el.parentElement) {
      if (el.matches(source ? ui : skip)) return true;
      // Keep citation buttons and links in a collapsed source panel, but
      // still check the surrounding answer for hidden feedback containers.
      if (source && el.matches(c.sources)) continue;
      if (el.matches(c.hidden)) return true;
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" ||
          style.contentVisibility === "hidden" || style.opacity === "0") return true;
    }
    return false;
  }

  function plainText(node) {
    if (node.nodeType === 3) return node.nodeValue;
    if (node.nodeType !== 1 || excluded(node)) return "";
    return node.localName === "br" ? "\n" : [...node.childNodes].map(plainText).join("");
  }

  function table(node) {
    const rows = [...node.querySelectorAll("tr")].filter(row => row.closest("table") === node && !excluded(row, node))
      .map(row => [...row.children].filter(cell => !excluded(cell))
        .map(cell => clean(children(cell)).replace(/\n+/g, "<br>").replaceAll("|", "\\|")));
    const width = Math.max(0, ...rows.map(row => row.length));
    if (!width) return "";
    rows.splice(1, 0, Array(width).fill("---"));
    return "\n\n" + rows.map(row => {
      row.length = width;
      return "| " + row.join(" | ") + " |";
    }).join("\n") + "\n\n";
  }

  function children(node) {
    return [...node.childNodes].map(markdown).join("");
  }

  function markdown(node) {
    if (node.nodeType === 3) return escape(node.nodeValue.replace(/\s+/g, " "));
    if (node.nodeType !== 1 || excluded(node)) return "";
    const tag = node.localName;
    if (tag === "br") return "\n";
    if (tag === "table") return table(node);
    if (tag === "pre" || tag === "code") {
      const code = [...node.querySelectorAll("code")].find(el => !excluded(el, node)) || node;
      const text = plainText(code);
      if (!text) return "";
      const fence = "`".repeat(Math.max(tag === "pre" ? 3 : 1, ...(text.match(/`+/g) || []).map(s => s.length + 1)));
      if (tag === "code") return fence + (/^`|`$/.test(text) ? " " + text + " " : text) + fence;
      const lang = code.className.match(/\blanguage-([\w+#-]+)/)?.[1] || "";
      return "\n\n" + fence + lang + "\n" + text.replace(/\n$/, "") + "\n" + fence + "\n\n";
    }
    if (tag === "ul" || tag === "ol") {
      let n = Number(node.getAttribute("start") || 1);
      return "\n" + [...node.children].filter(li => li.matches("li") && !excluded(li)).map(li => {
        const prefix = tag === "ol" ? n++ + ". " : "- ";
        return prefix + clean(children(li)).replace(/\n/g, "\n" + " ".repeat(prefix.length));
      }).join("\n") + "\n\n";
    }
    const text = children(node);
    if (tag === "a") {
      const url = urlOf(node.getAttribute("href"));
      return url ? link(text.trim(), url) : text;
    }
    if (!text.trim()) return text;
    if (/^h[1-6]$/.test(tag) || node.getAttribute("role") === "heading") {
      const level = Number(tag[1]) || Number(node.getAttribute("aria-level")) || 2;
      return "\n\n" + "#".repeat(Math.min(6, Math.max(3, level + 1))) + " " + text.trim() + "\n\n";
    }
    if (tag === "strong" || tag === "b") return "**" + text + "**";
    if (tag === "em" || tag === "i") return "*" + text + "*";
    if (tag === "blockquote") return "\n\n> " + text.trim().replace(/\n/g, "\n> ") + "\n\n";
    if (["p", "div", "section", "article"].includes(tag)) return "\n\n" + text.trim() + "\n\n";
    return text;
  }

  function references(node, sources, root) {
    const anchors = node.matches(c.link) ? [node] : node.querySelectorAll(c.link);
    for (const a of anchors) {
      if (excluded(a, root, { source: true })) continue;
      const url = urlOf(a.getAttribute("href"));
      if (!url || sources.has(url)) continue;
      const label = a.getAttribute("aria-label") || [...a.childNodes].map(plainText).join("");
      sources.set(url, escape(label.trim().replace(/\s+/g, " ")));
    }
  }

  // Google can store the destinations of citation buttons in data comments.
  function citations(node, sources) {
    const ids = new Set([...node.querySelectorAll(c.citation)].filter(el => !excluded(el, node, { source: true }))
      .map(el => el.getAttribute(c.attributes.citation)));
    if (!ids.size) return;
    function collect(value, matched = false) {
      if (typeof value === "string" && matched && /^https?:\/\//.test(value)) {
        const url = urlOf(value);
        if (url && !sources.has(url)) sources.set(url, "");
      } else if (value && typeof value === "object") {
        const items = Object.values(value);
        const include = matched || items.some(item => ids.has(item));
        for (const item of items) collect(item, include);
      }
    }
    const comments = document.createTreeWalker(node.closest(c.turn) || node, 128);
    while (comments.nextNode()) {
      const data = comments.currentNode.nodeValue;
      if (!data.startsWith("TgQPHd|")) continue;
      const start = data.indexOf("[");
      if (start < 0) continue;
      try { collect(JSON.parse(data.slice(start))); } catch { /* Not a citation record. */ }
    }
  }

  // A display: contents wrapper has no box of its own.
  function shown(node) {
    if (node.closest(c.hidden)) return false;
    while (node) {
      const style = getComputedStyle(node);
      if (style.visibility !== "visible") return false;
      if (node.getClientRects().length) return true;
      if (style.display !== "contents") return false;
      node = node.parentElement;
    }
    return false;
  }

  function* messages(root) {
    const selector = [c.prompt, c.answer, c.sources].join(", ");
    const nodes = [...root.querySelectorAll(selector + ", " + c.turn + " " + c.promptSpan)]
      .filter(node => !node.closest(c.panel) && !node.parentElement.closest(selector) &&
        (node.matches(c.sources) || (shown(node) && !excluded(node, node.closest(c.turn) || root))));
    // A single turn root can contain several question/answer pairs. Headings
    // inside answers are not prompts and must not suppress the span fallback.
    const labelled = new Set(nodes.filter(node => node.matches(c.prompt)).map(node => node.closest(c.turn)));
    for (const node of nodes) {
      if (node.matches(c.sources)) yield { node };
      else if (node.matches(c.prompt)) {
        const prompt = [...node.querySelectorAll(c.promptText)].find(el => !excluded(el, node)) || node;
        yield { node, question: clean(children(prompt)) };
      } else if (node.matches(c.answer)) yield { node, answer: clean(children(node)) };
      else if (!labelled.has(node.closest(c.turn)) &&
          !node.parentElement.closest(c.promptSpan) && !node.querySelector(selector)) {
        yield { node, question: clean(children(node)), fallback: true };
      }
    }
  }

  // Session attributes may switch on the old DOM. Compare the same message
  // content we export, ignoring controls and source labels. Keep it local to this switch.
  function previousChat() {
    const nodes = new WeakMap(), questions = new Map();
    let prompt;
    for (const { node, question, answer } of messages(document)) {
      if (question !== undefined) prompt = question;
      if (!answer) continue;
      nodes.set(node, answer);
      if (!questions.has(answer)) questions.set(answer, new Set());
      questions.get(answer).add(prompt);
    }
    return (node, question, answer, id) => {
      const prior = questions.get(answer);
      if (!prior) return false;
      // A rebuilt turn may legitimately repeat a short answer to a different question.
      return nodes.get(node) === answer || prior.has(question) || prior.has(undefined) ||
        node.closest(c.session)?.getAttribute(c.attributes.session) !== id;
    };
  }

  function read(root, title, stale) {
    const turns = [];
    let turn;
    for (const { node, question, answer, fallback } of messages(root)) {
      if (question !== undefined) {
        turn = { root: node.closest(c.turn), question, fallback, answer: [], sources: new Map() };
        turns.push(turn);
      } else if (answer !== undefined) {
        if (!turn || turn.root !== node.closest(c.turn)) return;
        // A second answer may belong to a question whose marker is missing.
        if (turn.fallback && turn.answer.length) return;
        if (stale?.(node, turn.question, answer)) return;
        if (answer) turn.answer.push(answer);
        for (const source of node.querySelectorAll(c.sources)) references(source, turn.sources, node);
        citations(node, turn.sources);
      } else if (turn) references(node, turn.sources, root);
    }
    if (!turns.length || turns.some(t => !t.question || !t.answer.length)) return;
    const parts = ["# " + escape(title.replace(/\s+/g, " "))];
    for (const t of turns) {
      parts.push("## User", t.question, "## Google AI", ...t.answer);
      if (t.sources.size) parts.push("### Sources", [...t.sources].map(([url, name]) => "- " + link(name, url)).join("\n"));
    }
    return parts.join("\n\n") + "\n";
  }

  async function download(files, multiple) {
    let blob, name;
    if (multiple) {
      const zip = new window.JSZip();
      for (const file of files) zip.file(file.name, file.text);
      blob = await zip.generateAsync({ type: "blob" });
      name = "Google-AI-Chats.zip";
    } else {
      blob = new Blob([files[0].text], { type: "text/markdown;charset=utf-8" });
      name = files[0].name;
    }
    const a = document.createElement("a");
    a.download = name;
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function filename(title, number) {
    const base = [...title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")].slice(0, 60).join("").trim().replace(/[. ]+$/, "") || "Chat";
    return (number ? number + " - " : /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base) ? "_" : "") + base + ".md";
  }

  globalThis.AIM_EXPORT = { shown, previousChat, read, filename, download };
})();
