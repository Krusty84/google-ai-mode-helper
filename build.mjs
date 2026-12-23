/*
 * SPDX-FileCopyrightText: Copyright (c) 2026 Alexey Sedoykin
 * SPDX-License-Identifier: MIT
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const JSZip = createRequire(import.meta.url)("jszip");
const root = fileURLToPath(new URL(".", import.meta.url));
const read = path => readFileSync(join(root, path));
const { name: project } = JSON.parse(read("package.json"));
const { version } = JSON.parse(read("extension/manifest.json"));
const out = join(root, "dist");
mkdirSync(out, { recursive: true });

const firefox = new JSZip();
const source = new JSZip();
const options = { date: new Date("2026-01-01T00:00:00Z"), createFolders: false };
for (const name of readdirSync(join(root, "extension")).sort()) {
  if (name.startsWith(".")) continue;
  const bytes = read("extension/" + name);
  firefox.file(name, bytes, options);
  source.file("extension/" + name, bytes, options);
}
for (const name of ["README.md", "PRIVACY.md", "package.json", "package-lock.json", "build.mjs", "tests/googleAiModeHistory.test.mjs"]) {
  source.file(name, read(name), options);
}
for (const [type, archive] of [["firefox", firefox], ["source", source]]) {
  const zip = await archive.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  await JSZip.loadAsync(zip, { checkCRC32: true });
  const path = join(out, `${project}-${type}-${version}.zip`);
  writeFileSync(path, zip);
  console.log(path);
}
