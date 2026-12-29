/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import JSZip from "jszip";
import "../build.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url));
const pkg = JSON.parse(read("package.json"));
const files = dir => readdirSync(new URL("../" + dir + "/", import.meta.url)).filter(name => !name.startsWith("."));
const common = files("extension");

for (const target of ["firefox", "chrome", "safari"]) test(target + " folder and ZIP", async () => {
  const zip = await JSZip.loadAsync(read(`dist/${pkg.name}-${target}-${pkg.version}.zip`), { checkCRC32: true });
  assert.equal(zip.file("googleAiModeDebug.js"), null);
  const m = JSON.parse(await zip.file("manifest.json").async("string"));
  assert.equal(pkg.name, "google-ai-mode-helper");
  assert.equal(m.manifest_version, 3);
  assert.equal(m.version, pkg.version);
  assert.equal(m.name, "Google AI Mode Helper");
  assert.equal(m.action.default_title, m.name);
  assert.equal(m.action.default_popup, "main.html");
  assert.deepEqual(m.permissions, ["activeTab", "scripting"]);
  assert.ok(!m.host_permissions && !m.content_scripts);
  assert.equal(m.minimum_chrome_version, target === "chrome" ? "148" : undefined);
  if (target === "firefox") {
    assert.equal(m.action.default_area, "navbar");
    assert.deepEqual(m.icons, { "48": "icon.svg", "96": "icon.svg" });
    assert.match(await zip.file(m.action.default_icon).async("string"), /<svg[ >]/);
    assert.equal(m.commands._execute_action.suggested_key.default, "Ctrl+Shift+7");
    assert.equal(m.browser_specific_settings.gecko.id, "google-ai-mode-helper@krusty84");
    assert.equal(m.browser_specific_settings.gecko.strict_min_version, "140.0");
    assert.deepEqual(m.browser_specific_settings.gecko.data_collection_permissions.required, ["none"]);
  } else {
    assert.ok(!m.browser_specific_settings && !m.action.default_area);
    for (const icons of [m.icons, m.action.default_icon]) {
      for (const [size, path] of Object.entries(icons)) {
        const png = await zip.file(path).async("nodebuffer");
        assert.equal(png.toString("ascii", 1, 4), "PNG");
        assert.equal(png.readUInt32BE(16), Number(size));
        assert.equal(png.readUInt32BE(20), Number(size));
      }
    }
  }
  assert.ok((await zip.file("LICENSE").async("string")).includes("MIT License"));
  const expected = new Set([...common, ...files(target)]);
  assert.deepEqual(Object.keys(zip.files).sort(), [...expected].sort());
  assert.deepEqual(files("dist/" + target).sort(), [...expected].sort());
  for (const name of Object.keys(zip.files)) {
    const bytes = await zip.file(name).async("nodebuffer");
    assert.deepEqual(bytes, read("dist/" + target + "/" + name));
    if (name !== "manifest.json") assert.deepEqual(bytes, read((common.includes(name) ? "extension" : target) + "/" + name));
  }
});
