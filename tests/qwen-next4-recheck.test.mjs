/* PromptForge Qwen next4 recheck regressions (2026-12-19).
   Copyright (c) A.R.J. All rights reserved. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const html = read("index.html"), app = read("app.js"), sw = read("sw.js");
const guide = read("guide.js"), locale = read("locale-en.js");

test("offline shell precaches every script index.html loads", () => {
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.includes("locale-en.js"));
  for (const s of scripts) assert.ok(sw.includes(`"./${s}"`), `sw precaches ${s}`);
  assert.match(sw, /promptforge-v15/);
});

test("Android Back closes the guide via its close hook, not history", () => {
  assert.match(guide, /window\.__arjCloseGuide = close;/);
  assert.match(app, /__arjCloseGuide\(\)/);
  assert.doesNotMatch(app, /arj-guide-backdrop"\)\) \{ try \{ history\.back/);
});

test("exit dialog and shipped JS are backdrop-blur free", () => {
  assert.doesNotMatch(app, /backdrop-filter/);
});

test("keep-work restore goes through the guarded saveJSON path", () => {
  const fn = app.slice(app.indexOf("function keepWorkAfterDeleteElsewhere"));
  assert.match(fn.slice(0, 600), /saveJSON\("promptforge\.library"/);
  assert.match(fn.slice(0, 600), /saveJSON\("promptforge\.history"/);
});

test("locale observer only rescans when an input is added", () => {
  assert.match(locale, /addedNodes/);
  assert.match(locale, /hasInput/);
});

test("guide embeds GUIDE.md verbatim as a JSON string", () => {
  assert.ok(guide.includes(JSON.stringify(read("GUIDE.md"))));
});

import { createRequire } from "node:module";
const Core = createRequire(import.meta.url)("../core.js");
let seq = 0; const uid = () => `id-${++seq}`;

test("filled expansion is bounded", () => {
  const template = "{{x}}".repeat(20000);
  const detailed = Core.fillTemplateDetailed(template, { x: "y".repeat(10000) });
  assert.equal(detailed.truncated, true);
  assert.ok(detailed.text.length <= Core.LIMITS.filledChars);
  const model = Core.previewModel(template, { x: "y".repeat(10000) });
  assert.equal(model.filledTruncated, true);
  assert.ok(model.filled.length <= Core.LIMITS.filledChars);
});

test("future timestamps are clamped and cannot evict replaced version", () => {
  const future = Date.now() + 10 * 365 * 24 * 3600 * 1000;
  const versions = Array.from({ length: 20 }, (_, i) => ({
    id: `v${i}`, title: "T", template: `old ${i}`, tags: [], icon: "⭐", savedAt: future + i,
  }));
  const prompt = { id: "p", title: "T", template: "current", tags: [], icon: "⭐", favorite: false, createdAt: 1, updatedAt: future, versions };
  const next = { ...prompt, template: "new" };
  const after = Core.versionsAfterSave(prompt, next, uid, Date.now());
  assert.ok(after.some((v) => v.template === "current"), "replaced version kept");
});

test("over-limit draft restores truncated, variables capped", () => {
  const draft = Core.validateDraft({ title: "t", template: "a".repeat(100001), tags: [], icon: "", values: {}, dirty: true }, []);
  assert.equal(draft.template.length, Core.LIMITS.templateChars);
  const many = Array.from({ length: 300 }, (_, i) => `{{v${i}}}`).join(" ");
  assert.equal(Core.parseVariables(many).length, Core.LIMITS.variablesPerTemplate);
  assert.equal(Core.parseVariables(`{{${"n".repeat(200)}}}`).length, 0);
});

test("import round-trip preserves distinct prompts and order", () => {
  const lib = [
    { id: "a", title: "Same", template: "Body", tags: ["one"], icon: "⭐", favorite: false, versions: [] },
    { id: "b", title: "Same", template: "Body", tags: ["two"], icon: "🔥", favorite: true, versions: [] },
  ];
  const result = Core.parseLibraryImport(structuredClone(lib), [], uid);
  assert.equal(result.added, 2);
  assert.deepEqual(result.library.map((p) => p.tags[0]), ["one", "two"]);
  const again = Core.parseLibraryImport(structuredClone(lib), result.library, uid);
  assert.equal(again.duplicates, 2);
});
