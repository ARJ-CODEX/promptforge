import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const Core = require("../core.js");

let nextId = 0;
const uid = () => `test-${++nextId}`;

test("variables with spaces are detected once and filled", () => {
  assert.deepEqual(Core.detectVariables("Hi {{ word count }} {{word count}} {{name}}"), [
    "word count",
    "name",
  ]);
  assert.equal(
    Core.fillTemplate("{{ word count }} / {{name}}", { "word count": " 42 ", name: "Ada" }),
    " 42  / Ada"
  );
});

test("missing variables are reported without treating whitespace as filled", () => {
  assert.deepEqual(Core.missingVariables("{{a}} {{b}} {{c}}", { a: "x", b: "  " }), ["b", "c"]);
});

test("template filling preserves intentional whitespace", () => {
  assert.equal(Core.fillTemplate("Code:\n{{code}}", { code: "  indented\n" }), "Code:\n  indented\n");
});

test("tags are sanitized, deduplicated, capped, and editable as text", () => {
  assert.deepEqual(Core.parseTags(" Coding, coding,  AI  Art ,, review "), ["Coding", "AI Art", "review"]);
  assert.equal(Core.formatTags(["coding", "review"]), "coding, review");
  assert.deepEqual(Core.sanitizeTags(["ok", 123, null, "ok", ""]), ["ok"]);
});

test("library validation rejects malformed stored shapes safely", () => {
  assert.deepEqual(Core.validateLibrary({ nope: true }, uid), []);
  assert.deepEqual(Core.validateLibrary([null, 42, { title: "x" }], uid), []);
  const library = Core.validateLibrary(
    [
      { id: "same", title: "One", template: "A", tags: ["x", 9], favorite: true, icon: "⭐" },
      { id: "same", title: "Two", template: "B", tags: "bad", favorite: "yes" },
    ],
    uid
  );
  assert.equal(library.length, 2);
  assert.notEqual(library[0].id, library[1].id);
  assert.deepEqual(library[0].tags, ["x"]);
  assert.equal(library[0].favorite, true);
  assert.deepEqual(library[1].tags, []);
  assert.equal(library[1].favorite, false);
});

test("import is per-entry safe, deduplicated, fresh-ID, and atomic", () => {
  const existing = [{ id: "old", icon: "⭐", title: "Existing", tags: [], favorite: true, template: "Hello" }];
  const before = structuredClone(existing);
  const result = Core.parseLibraryImport(
    [
      null,
      { title: "Existing", template: "Hello", tags: ["dup"] },
      { title: "New", template: "World", tags: ["ok", 123, "ok"], favorite: true, icon: "🔥" },
      { title: "", template: "Missing title" },
      { title: "Bad tags", template: "Still valid", tags: [123] },
    ],
    existing,
    uid
  );
  assert.equal(result.ok, true);
  assert.equal(result.added, 2);
  assert.equal(result.skipped, 2);
  assert.equal(result.duplicates, 1);
  assert.deepEqual(existing, before, "existing library must not be mutated");
  assert.equal(result.library.at(-1).id, "old");
  assert.ok(result.library.slice(0, 2).every((prompt) => prompt.id !== "old"));
  assert.deepEqual(result.library.find((prompt) => prompt.title === "New").tags, ["ok"]);
});

test("import rejects non-arrays and excessive entry counts", () => {
  assert.equal(Core.parseLibraryImport({}, [], uid).ok, false);
  const many = Array.from({ length: Core.LIMITS.importEntries + 1 }, (_, i) => ({
    title: `P${i}`,
    template: "x",
  }));
  assert.equal(Core.parseLibraryImport(many, [], uid).ok, false);
});

test("history validation caps entries and sanitizes values", () => {
  const history = Core.validateHistory([
    null,
    { title: "A", template: "T", values: { x: "ok", y: 3 }, at: 123 },
    ...Array.from({ length: 20 }, (_, i) => ({ title: `H${i}`, template: "T", values: {}, at: i + 1 })),
  ]);
  assert.equal(history.length, Core.LIMITS.historyEntries);
  assert.deepEqual(history[0].values, { x: "ok" });
});

test("title-only and empty drafts are valid restore states", () => {
  assert.deepEqual(Core.validateDraft({ title: "Only title", template: "", values: {} }, []), {
    editingId: null,
    title: "Only title",
    template: "",
    tags: [],
    values: {},
    dirty: false,
  });
  assert.equal(Core.validateDraft({ title: "", template: "", values: {} }, []).template, "");
  assert.equal(
    Core.validateDraft({ editingId: "missing", title: "x", template: "y" }, []).editingId,
    null
  );
});

test("safe storage reports quota failures instead of throwing", () => {
  const errors = [];
  const storage = Core.createSafeStorage(
    {
      getItem() { throw new Error("blocked"); },
      setItem() { throw new Error("quota"); },
      removeItem() { throw new Error("blocked"); },
    },
    (error) => errors.push(error.message)
  );
  assert.deepEqual(storage.load("x", []), []);
  assert.equal(storage.save("x", { ok: true }), false);
  assert.equal(storage.remove("x"), false);
  assert.equal(errors.length, 3);
});

test("copy helper is honest about clipboard and fallback failure", async () => {
  assert.equal(await Core.performCopy("x", { writeText: async () => {} }, async () => false), true);
  assert.equal(
    await Core.performCopy("x", { writeText: async () => { throw new Error("denied"); } }, async () => true),
    true
  );
  assert.equal(
    await Core.performCopy("x", { writeText: async () => { throw new Error("denied"); } }, async () => false),
    false
  );
});

test("escapeHtml neutralizes markup and attribute delimiters", () => {
  assert.equal(Core.escapeHtml(`<img src=x onerror="x">'`), "&lt;img src=x onerror=&quot;x&quot;&gt;&#39;");
});

test("large template and import workloads stay comfortably fast", () => {
  const template = Array.from({ length: 2000 }, (_, i) => `Line ${i}: {{value_${i % 25}}}`).join("\n");
  const values = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`value_${i}`, `filled ${i}`]));
  const start = performance.now();
  for (let i = 0; i < 100; i += 1) Core.fillTemplate(template, values);
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 1500, `template workload took ${elapsed.toFixed(1)}ms`);

  const importData = Array.from({ length: 1000 }, (_, i) => ({
    title: `Prompt ${i}`,
    template: `Template ${i} {{topic}}`,
    tags: ["bulk", i],
  }));
  const importStart = performance.now();
  const result = Core.parseLibraryImport(importData, [], uid);
  assert.equal(result.added, 1000);
  assert.ok(performance.now() - importStart < 1500);
});

test("static app contracts: offline, navigation, license, and brand", async () => {
  const [html, app, css, sw, manifest, license, readme] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8"),
    readFile(new URL("../manifest.json", import.meta.url), "utf8"),
    readFile(new URL("../LICENSE", import.meta.url), "utf8"),
    readFile(new URL("../README.md", import.meta.url), "utf8"),
  ]);

  assert.match(html, /rel="manifest"/);
  assert.match(html, /id="app-menu"/);
  assert.match(html, /Back to editor/);
  assert.match(html, /<h1/);
  assert.match(app, /requestAnimationFrame/);
  assert.match(app, /confirmDiscard\(\)/);
  assert.match(app, /missingVariables/);
  assert.match(app, /serviceWorker/);
  assert.match(css, /--gold:/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /\.editor-panel \{ order: 1; \}/);
  assert.doesNotMatch(css, /teal/i);
  assert.match(sw, /promptforge-v2/);
  assert.match(sw, /core\.js/);
  assert.equal(JSON.parse(manifest).short_name, "PromptForge");
  assert.match(license, /A\.R\.J Proprietary License/);
  assert.match(readme, /A\.R\.J Proprietary License/);
  assert.doesNotMatch(readme, /PRs welcome|teal|Brand License \(FBL\)/i);
});
