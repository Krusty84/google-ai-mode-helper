/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const JSZip = createRequire(import.meta.url)("jszip");
const root = fileURLToPath(new URL(".", import.meta.url));
const read = path => readFileSync(join(root, path));
const { name: project } = JSON.parse(read("package.json"));
const out = join(root, "dist");
const source = new JSZip();
const options = { date: new Date("2026-01-01T00:00:00Z"), createFolders: false };

function files(dir) {
  const result = {};
  for (const name of readdirSync(join(root, dir)).sort()) {
    if (name.startsWith(".")) continue;
    const path = dir + "/" + name;
    result[name] = read(path);
    source.file(path, result[name], options);
  }
  return result;
}

async function save(type, archive) {
  const zip = await archive.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  await JSZip.loadAsync(zip, { checkCRC32: true });
  const path = join(out, `${project}-${type}-${base.version}.zip`);
  writeFileSync(path, zip);
  console.log(path);
}

const common = files("extension");
const base = JSON.parse(common["manifest.json"]);
for (const target of ["firefox", "chrome", "safari"]) {
  const contents = { ...common, ...files(target) };
  const settings = JSON.parse(contents["manifest.json"]);
  const manifest = { ...base, ...settings, action: { ...base.action, ...settings.action } };
  contents["manifest.json"] = JSON.stringify(manifest, null, 2) + "\n";

  const dir = join(out, target);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const archive = new JSZip();
  for (const [name, bytes] of Object.entries(contents)) {
    writeFileSync(join(dir, name), bytes);
    archive.file(name, bytes, options);
  }
  await save(target, archive);
}

for (const name of ["README.md", "PRIVACY.md", "package.json", "package-lock.json", "build.mjs",
  "tests/googleAiModeHistory.test.mjs", "tests/build.test.mjs"]) {
  source.file(name, read(name), options);
}
await save("source", source);
