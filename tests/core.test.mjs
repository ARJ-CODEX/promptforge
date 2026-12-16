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
  assert.deepEqual({ ...history[0].values }, { x: "ok" });
});

test("title-only and empty drafts are valid restore states", () => {
  const restored = Core.validateDraft({ title: "Only title", template: "", values: {} }, []);
  assert.deepEqual({ ...restored, values: { ...restored.values } }, {
    editingId: null,
    title: "Only title",
    template: "",
    tags: [],
    icon: "",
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
  assert.match(sw, /promptforge-v3/);
  assert.match(sw, /core\.js/);
  assert.equal(JSON.parse(manifest).short_name, "PromptForge");
  assert.match(license, /A\.R\.J Proprietary License/);
  assert.match(readme, /A\.R\.J Proprietary License/);
  assert.doesNotMatch(readme, /PRs welcome|teal|Brand License \(FBL\)/i);
});

test("variable defaults and choices fill, report missing, and stay backward compatible", () => {
  assert.deepEqual(Core.parseVariables("{{tone:clear|formal}} {{length:150}} {{name}}"), [
    { name: "tone", defaultValue: "", choices: ["clear", "formal"] },
    { name: "length", defaultValue: "150", choices: [] },
    { name: "name", defaultValue: "", choices: [] },
  ]);
  assert.equal(Core.fillTemplate("Tone {{tone:clear|formal}}, {{length:150}} words, {{name}}", {}), "Tone clear, 150 words, {{name}}");
  assert.equal(Core.fillTemplate("Tone {{tone:clear|formal}}", { tone: "formal" }), "Tone formal");
  assert.equal(Core.fillTemplate("Tone {{tone:clear|formal}}", { tone: "stale-value" }), "Tone clear");
  assert.equal(Core.fillTemplate("{{length:150}}", { length: "  " }), "150");
  assert.deepEqual(Core.missingVariables("{{tone:a|b}} {{length:9}} {{name}}", {}), ["name"]);
  assert.deepEqual(Core.detectVariables("{{plain}} {{plain}}"), ["plain"]);
});

test("unicode variable names and hostile names are handled safely", () => {
  assert.deepEqual(Core.detectVariables("{{café}} {{word count}}"), ["café", "word count"]);
  const values = Core.sanitizeValues(JSON.parse('{"__proto__":"kept","constructor":"also kept"}'));
  assert.equal(values["__proto__"], "kept");
  assert.equal({}.kept, undefined);
  assert.equal(Core.fillTemplate("{{__proto__}} / {{constructor}}", values), "kept / also kept");
});

test("length caps never split emoji into lone surrogates", () => {
  const prompt = Core.sanitizePrompt(
    { title: "🎉".repeat(100), template: "x", icon: "🎉🎉🎉🎉🎉🎉🎉🎉🎉" },
    { uid }
  );
  assert.equal([...prompt.title].length, Core.LIMITS.titleChars);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(prompt.title));
  assert.equal([...prompt.icon].length, Core.LIMITS.iconChars);
});

test("import accepts wrapped exports and single prompts, rejects other shapes", () => {
  const wrapped = Core.parseLibraryImport({ prompts: [{ title: "A", template: "one" }] }, [], uid);
  assert.equal(wrapped.ok, true);
  assert.equal(wrapped.added, 1);
  const single = Core.parseLibraryImport({ title: "Solo", template: "body" }, [], uid);
  assert.equal(single.added, 1);
  assert.equal(Core.parseLibraryImport({ nope: [] }, [], uid).ok, false);
  assert.equal(Core.parseLibraryImport("text", [], uid).ok, false);
  assert.equal(Core.parseLibraryImport(null, [], uid).ok, false);
});

test("history preserves tags, icon, and the saved-prompt link", () => {
  const [item] = Core.validateHistory([
    { title: "T", template: "body", tags: ["coding", 7], icon: "🐛", editingId: "abc", values: {}, at: 5 },
  ]);
  assert.deepEqual(item.tags, ["coding"]);
  assert.equal(item.icon, "🐛");
  assert.equal(item.editingId, "abc");
  const [legacy] = Core.validateHistory([{ title: "Old", template: "body", values: {}, at: 5 }]);
  assert.deepEqual(legacy.tags, []);
  assert.equal(legacy.editingId, null);
});

test("draft preserves icon and prompt timestamps survive validation", () => {
  const draft = Core.validateDraft({ title: "t", template: "b", icon: "🔥", tags: [], values: {} }, []);
  assert.equal(draft.icon, "🔥");
  const [prompt] = Core.validateLibrary(
    [{ id: "1", title: "t", template: "b", createdAt: 100, updatedAt: 200 }],
    uid
  );
  assert.equal(prompt.createdAt, 100);
  assert.equal(prompt.updatedAt, 200);
  const [legacy] = Core.validateLibrary([{ id: "2", title: "t", template: "b" }], uid);
  assert.equal(legacy.createdAt, 0);
});

test("ranked multi-token search, tag and favorites filters, and sorting", () => {
  const prompts = [
    { id: "1", title: "Code Review", tags: ["coding"], favorite: false, template: "review this", updatedAt: 10 },
    { id: "2", title: "Email", tags: ["writing"], favorite: true, template: "code review inside body", updatedAt: 30 },
    { id: "3", title: "Review Notes", tags: ["coding"], favorite: true, template: "notes", updatedAt: 20 },
  ];
  assert.deepEqual(Core.searchPrompts(prompts, "code review").map((p) => p.id), ["1", "2"]);
  assert.deepEqual(Core.searchPrompts(prompts, "", { tag: "CODING" }).map((p) => p.id), ["1", "3"]);
  assert.deepEqual(Core.searchPrompts(prompts, "review", { favoritesOnly: true }).map((p) => p.id), ["3", "2"]);
  assert.deepEqual(Core.sortPrompts(prompts, "recent").map((p) => p.id), ["2", "3", "1"]);
  assert.deepEqual(Core.sortPrompts(prompts, "title").map((p) => p.id), ["1", "2", "3"]);
  assert.deepEqual(Core.sortPrompts(prompts, "favorites").map((p) => p.favorite), [true, true, false]);
});

test("duplicate creates an independent copy and input validation guards size", () => {
  const copy = Core.duplicatePrompt(
    { id: "orig", title: "Review", template: "body", tags: ["coding"], icon: "💻", favorite: true },
    uid,
    123456
  );
  assert.notEqual(copy.id, "orig");
  assert.equal(copy.title, "Review copy");
  assert.equal(copy.favorite, false);
  assert.equal(copy.createdAt, 123456);
  assert.equal(Core.validatePromptInput({ title: "t", template: "  " }).ok, false);
  assert.equal(
    Core.validatePromptInput({ title: "t", template: "x".repeat(Core.LIMITS.templateChars + 1) }).ok,
    false
  );
  assert.equal(Core.validatePromptInput({ title: "t", template: "ok" }).ok, true);
});

test("corrupt stored data is quarantined instead of overwritten", () => {
  const backing = new Map([["promptforge.library", "{not json"]]);
  const errors = [];
  const storage = Core.createSafeStorage(
    {
      getItem: (k) => (backing.has(k) ? backing.get(k) : null),
      setItem: (k, v) => backing.set(k, v),
      removeItem: (k) => backing.delete(k),
    },
    (error) => errors.push(error.message)
  );
  assert.deepEqual(storage.load("promptforge.library", []), []);
  assert.equal(backing.get("promptforge.library.corrupt-backup"), "{not json");
  assert.equal(errors.length, 1);
});

test("search over a large library stays fast and text stats are exact", () => {
  const prompts = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i),
    title: `Prompt ${i}`,
    tags: [i % 10 === 0 ? "coding" : "misc"],
    favorite: i % 100 === 0,
    template: `Template body ${i} with some searchable words and {{topic}}`,
    updatedAt: i,
  }));
  const start = performance.now();
  for (let i = 0; i < 20; i += 1) {
    assert.equal(Core.searchPrompts(prompts, "coding searchable", { tag: "coding" }).length, 500);
  }
  assert.ok(performance.now() - start < 1500, "large-library search must stay smooth");
  assert.deepEqual(Core.textStats("one two  three"), { chars: 14, words: 3, tokens: 4 });
  assert.deepEqual(Core.textStats(""), { chars: 0, words: 0, tokens: 0 });
});

test("static contracts: icons, precache, guide sync, CSP, and toast", async () => {
  const [html, css, sw, manifestRaw, guideMd, guideJs, readme] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8"),
    readFile(new URL("../manifest.json", import.meta.url), "utf8"),
    readFile(new URL("../GUIDE.md", import.meta.url), "utf8"),
    readFile(new URL("../guide.js", import.meta.url), "utf8"),
    readFile(new URL("../README.md", import.meta.url), "utf8"),
  ]);
  const manifest = JSON.parse(manifestRaw);
  // Every manifest icon must describe a real file of the declared type.
  for (const icon of manifest.icons) {
    const bytes = await readFile(new URL(`../${icon.src}`, import.meta.url));
    assert.ok(bytes.length > 0, `${icon.src} must exist`);
    if (icon.type === "image/png") {
      assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG", `${icon.src} must be a PNG`);
      const [w, h] = icon.sizes.split("x").map(Number);
      assert.equal(bytes.readUInt32BE(16), w, `${icon.src} width must match manifest`);
      assert.equal(bytes.readUInt32BE(20), h, `${icon.src} height must match manifest`);
    }
  }
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon\.png"/);
  assert.match(html, /type="image\/png" sizes="192x192" href="icon-192\.png"/);
  assert.match(html, /Content-Security-Policy/);
  assert.doesNotMatch(html, /sizes="192x192" href="icon\.svg"/);
  // The offline shell must precache everything the page loads.
  for (const file of ["index.html", "style.css", "core.js", "app.js", "guide.js", "manifest.json", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "favicon.ico"]) {
    assert.ok(sw.includes(`"./${file}"`), `service worker must precache ${file}`);
  }
  // In-app guide is generated from GUIDE.md and must contain its full text.
  assert.ok(guideJs.includes(JSON.stringify(guideMd)), "guide.js must embed GUIDE.md verbatim");
  assert.match(guideMd, /## Troubleshooting/);
  assert.match(guideMd, /A\.R\.J/);
  assert.doesNotMatch(guideMd + readme + html, /ARJO/);
  // Toast starts hidden; no always-visible empty pill.
  assert.match(css, /\.toast \{[^}]*opacity: 0;/s);
  assert.match(html, /id="toast"[^>]*hidden/);
});
