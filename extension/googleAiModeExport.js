/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

(() => {
  "use strict";
  const c = AIM_CONFIG;
  const skip = 'button, [role="button"], nav, form, input, textarea, select, svg, script, style, noscript, iframe, ' +
    'template, [role="menu"], [role="toolbar"], ' + c.hidden + ", " + c.sources;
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

  function table(node) {
    const rows = [...node.querySelectorAll("tr")].filter(row => row.closest("table") === node)
      .map(row => [...row.children].map(cell => clean(children(cell)).replace(/\n+/g, "<br>").replaceAll("|", "\\|")));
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
    if (node.nodeType !== 1 || node.matches(skip)) return "";
    const tag = node.localName;
    if (tag === "br") return "\n";
    if (tag === "table") return table(node);
    if (tag === "pre" || tag === "code") {
      const code = (node.querySelector("code") || node).cloneNode(true);
      code.querySelectorAll(skip).forEach(el => el.remove());
      code.querySelectorAll("br").forEach(el => el.replaceWith("\n"));
      const text = code.textContent;
      const fence = "`".repeat(Math.max(tag === "pre" ? 3 : 1, ...(text.match(/`+/g) || []).map(s => s.length + 1)));
      if (tag === "code") return fence + (/^`|`$/.test(text) ? " " + text + " " : text) + fence;
      const lang = code.className.match(/\blanguage-([\w+#-]+)/)?.[1] || "";
      return "\n\n" + fence + lang + "\n" + text.replace(/\n$/, "") + "\n" + fence + "\n\n";
    }
    if (tag === "ul" || tag === "ol") {
      let n = Number(node.getAttribute("start") || 1);
      return "\n" + [...node.children].filter(li => li.matches("li") && !li.matches(skip)).map(li => {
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

  function references(node, sources) {
    const anchors = node.matches("a") ? [node] : node.querySelectorAll("a[href]");
    for (const a of anchors) {
      const url = urlOf(a.getAttribute("href"));
      if (url && !sources.has(url)) sources.set(url, escape((a.getAttribute("aria-label") || a.textContent).trim().replace(/\s+/g, " ")));
    }
  }

  // Google can store the destinations of citation buttons in data comments.
  function citations(node, sources) {
    const ids = new Set([...node.querySelectorAll("[data-icl-uuid]")].map(el => el.getAttribute("data-icl-uuid")));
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
    const style = getComputedStyle(node);
    return style.visibility === "visible" && (node.getClientRects().length > 0 ||
      style.display === "contents" && node.parentElement.getClientRects().length > 0);
  }

  function read(root, title) {
    const turns = [];
    let turn;
    const selector = [c.prompt, c.answer, c.sources].join(", ");
    for (const node of root.querySelectorAll(selector)) {
      if (node.closest(c.panel) || node.parentElement.closest(selector)) continue;
      if (node.matches(c.sources)) {
        if (turn) references(node, turn.sources);
        continue;
      }
      if (!shown(node)) continue;
      if (node.matches(c.prompt)) {
        const prompt = node.querySelector('.sJvql, .TPpW9, [role="heading"]') || node;
        turn = { question: clean(children(prompt)), answer: [], sources: new Map() };
        turns.push(turn);
      } else {
        if (!turn) return;
        const answer = clean(children(node));
        if (answer) turn.answer.push(answer);
        for (const source of node.querySelectorAll(c.sources)) references(source, turn.sources);
        citations(node, turn.sources);
      }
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

  globalThis.AIM_EXPORT = { shown, read, filename, download };
})();
