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
  // Same title/template with different tags is a distinct prompt
  // (backup round-trip must not collapse it); exact duplicates dedupe.
  assert.equal(result.added, 3);
  assert.equal(result.skipped, 2);
  assert.equal(result.duplicates, 0);
  assert.deepEqual(existing, before, "existing library must not be mutated");
  assert.equal(result.library.at(-1).id, "old");
  assert.ok(result.library.slice(0, 3).every((prompt) => prompt.id !== "old"));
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
  assert.match(sw, /promptforge-v14/);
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
  assert.deepEqual(Core.textStats("one two  three"), { chars: 14, words: 3, tokens: 3 });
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


test("versioning keeps exact previous text, caps, dedupes, and restores reversibly", () => {
  const v1 = Core.sanitizePrompt(
    { id: "p1", title: "Draft", template: "  indented\nline one\n", tags: ["a"], icon: "🔥", favorite: true, createdAt: 10, updatedAt: 10 },
    { uid }
  );
  const v2 = { ...v1, title: "Draft two", template: "  indented\nline TWO\n", tags: ["a", "b"], updatedAt: 20,
    versions: Core.versionsAfterSave(v1, { ...v1, title: "Draft two", template: "  indented\nline TWO\n", tags: ["a", "b"] }, uid, 20) };
  assert.equal(v2.versions.length, 1);
  assert.equal(v2.versions[0].template, "  indented\nline one\n", "exact whitespace preserved");
  assert.deepEqual(v2.versions[0].tags, ["a"]);
  // Saving identical content creates no version churn.
  assert.equal(Core.versionsAfterSave(v2, v2, uid, 30).length, 1);
  // Restore swaps current into history, keeps identity/favorite/createdAt.
  const restored = Core.restoreVersion(v2, v2.versions[0].id, uid, 40);
  assert.equal(restored.id, "p1");
  assert.equal(restored.template, "  indented\nline one\n");
  assert.equal(restored.favorite, true);
  assert.equal(restored.createdAt, 10);
  assert.equal(restored.updatedAt, 40);
  assert.equal(restored.versions.length, 1);
  assert.equal(restored.versions[0].template, "  indented\nline TWO\n", "replaced version kept");
  assert.equal(Core.restoreVersion(v2, "missing", uid, 40), null);
  // Cap at 20, newest first.
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `v${i}`, title: `T${i}`, template: `body ${i}`, savedAt: i + 1 }));
  const capped = Core.validateVersions(many, uid, null);
  assert.equal(capped.length, Core.LIMITS.versionsPerPrompt);
  assert.equal(capped[0].title, "T29");
  assert.equal(capped.at(-1).title, "T10");
});

test("hostile imported versions are validated and exported with the prompt", () => {
  const result = Core.parseLibraryImport(
    [{ id: "attacker-id", title: "Safe", template: "current", versions: [
      { id: "dup", title: "<img src=x onerror=1>", template: "  old exact  ", savedAt: 5 },
      { id: "dup", title: "Older", template: "older", savedAt: 4 },
      { title: "", template: "invalid" },
      { title: "Huge", template: "x".repeat(Core.LIMITS.templateChars + 1) },
      null, "junk",
      { title: "Safe", template: "current", savedAt: 9 },
    ] }],
    [],
    uid
  );
  assert.equal(result.ok, true);
  const [prompt] = result.library;
  assert.notEqual(prompt.id, "attacker-id", "fresh prompt ID on import");
  assert.equal(prompt.versions.length, 2);
  assert.equal(prompt.versions[0].template, "  old exact  ");
  assert.notEqual(prompt.versions[0].id, prompt.versions[1].id, "duplicate version IDs repaired");
  // Export is the library JSON itself, so versions round-trip exactly.
  const roundTrip = Core.parseLibraryImport(JSON.parse(JSON.stringify(result.library)), [], uid);
  assert.equal(roundTrip.library[0].versions[0].template, "  old exact  ");
  // Duplicate starts a clean history; original keeps its versions.
  const copy = Core.duplicatePrompt(prompt, uid, 123);
  assert.deepEqual(copy.versions, []);
  assert.equal(prompt.versions.length, 2);
  // Legacy prompts without versions validate to an empty list.
  assert.deepEqual(Core.validateLibrary([{ id: "old", title: "t", template: "b" }], uid)[0].versions, []);
});

test("line diff is exact, signed, and bounded on huge inputs", () => {
  const lines = Core.diffLines("a\nb\nc\n", "a\nx\nc");
  assert.deepEqual(lines.map((l) => `${l.type}:${l.text}`),
    ["same:a", "remove:b", "add:x", "same:c", "remove:"]);
  assert.deepEqual(Core.diffStats(lines), { added: 1, removed: 2, unchanged: 2 });
  assert.deepEqual(Core.diffLines("", ""), [{ type: "same", text: "" }]);
  assert.deepEqual(Core.diffLines("same", "same"), [{ type: "same", text: "same" }]);
  // Reordered lines use LCS, not a naive position compare.
  const moved = Core.diffLines("one\ntwo\nthree", "two\nthree\none");
  assert.equal(Core.diffStats(moved).unchanged, 2);
  const huge = Array.from({ length: 5000 }, (_, i) => `line ${i}`).join("\n");
  const huge2 = Array.from({ length: 5000 }, (_, i) => `other ${i}`).join("\n");
  const start = performance.now();
  const big = Core.diffLines(huge, huge2);
  assert.ok(performance.now() - start < 1000, "huge diff must not freeze");
  assert.equal(Core.diffStats(big).removed, 5000);
  assert.equal(Core.diffStats(big).added, 5000);
});

test("static contracts: version history UI is wired and text-safe", async () => {
  const [html, app] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../app.js", import.meta.url), "utf8"),
  ]);
  assert.match(html, /id="version-panel"/);
  assert.match(html, /id="version-list"/);
  assert.match(html, /id="diff-view"/);
  assert.match(html, /data-nav-target="version-panel"/);
  assert.match(app, /versionsAfterSave/);
  assert.match(app, /restoreVersion/);
  assert.match(app, /diffLines/);
  // Diff/version rows render user text with textContent only.
  assert.match(app, /row\.textContent = sign \+ line\.text/);
  assert.doesNotMatch(app, /diffLinesEl\.innerHTML = [^"]/);
});

test("entitlements: free is fully useful and planned Pro is always off", () => {
  // Commerce is placeholders only: no provider, sponsor, or wallet.
  assert.equal(Core.COMMERCE.paymentProvider, null);
  assert.equal(Core.COMMERCE.sponsorUrl, null);
  assert.deepEqual(Core.COMMERCE.cryptoWallets, []);
  assert.equal(Core.COMMERCE.licenseVerification, "not-configured");
  const free = Core.resolveFeatureFlags(null);
  for (const feature of Core.FEATURES) {
    if (feature.plan === "free") {
      assert.equal(feature.status, "available", `${feature.id} must exist today`);
      assert.equal(free[feature.id], true, `${feature.id} is free`);
    } else {
      assert.equal(feature.status, "planned", `${feature.id} must not pretend to exist`);
      assert.equal(free[feature.id], false);
    }
  }
  assert.equal(Core.hasFeature(null, "prompt-library"), true);
  assert.equal(Core.hasFeature(null, "no-such-feature"), false);
});

test("entitlement state validation: stored Pro is unverifiable until verification is configured", () => {
  const now = 1_700_000_000_000;
  assert.equal(Core.validateEntitlementState(null, now).status, "free");
  assert.equal(Core.validateEntitlementState("pro", now).status, "free");
  // Hand-edited local state claiming Pro is invalid, never active.
  for (const forged of [
    { plan: "pro" },
    { plan: "pro", source: "local", verifiedAt: now },
    { plan: "pro", source: "license-server" },
    { plan: "pro", source: "license-server", verifiedAt: now + 10 * 60 * 1000 },
    { plan: "pro", source: "license-server", verifiedAt: "yesterday" },
  ]) {
    const state = Core.validateEntitlementState(forged, now);
    assert.equal(state.status, "invalid", JSON.stringify(forged));
    assert.equal(state.plan, "free");
  }
  // Even a perfectly shaped hand-written record is forgeable in
  // localStorage, so without configured verification it is invalid.
  const forgedPerfect = Core.validateEntitlementState(
    { plan: "pro", source: "license-server", verifiedAt: now - 1000, features: ["batch-tools"] },
    now
  );
  assert.equal(forgedPerfect.status, "invalid");
  assert.equal(forgedPerfect.plan, "free");
  const active = Core.validateEntitlementState(
    { plan: "pro", source: "license-server", verifiedAt: now - 1000, features: ["batch-tools", "bogus", "prompt-library"] },
    now,
    { verificationConfigured: true }
  );
  assert.equal(active.status, "active");
  assert.deepEqual(active.features, ["batch-tools"], "only known Pro features survive");
  // Planned features stay off even for active Pro until they ship.
  assert.equal(Core.hasFeature(active, "batch-tools", now, { verificationConfigured: true }), false);
  assert.equal(Core.hasFeature(active, "prompt-library", now), true);
  const expired = Core.validateEntitlementState(
    { plan: "pro", source: "license-server", verifiedAt: now - 2000, expiresAt: now - 1000 },
    now,
    { verificationConfigured: true }
  );
  assert.equal(expired.status, "expired");
  assert.equal(expired.plan, "free");
  assert.equal(Core.hasFeature(expired, "prompt-library", now), true, "expiry never locks free features");
});

test("license keys: format is checked locally and never activates Pro", () => {
  assert.deepEqual(Core.validateLicenseKeyFormat(""), { ok: false, code: "empty", error: "Enter a license key first." });
  assert.equal(Core.validateLicenseKeyFormat("hello").code, "invalid-format");
  assert.equal(Core.validateLicenseKeyFormat("PF-ABCD-1234-EFGH-567").code, "invalid-format");
  assert.equal(Core.validateLicenseKeyFormat("PF-ABCD-1234-EFGH-56789").code, "invalid-format");
  assert.equal(Core.validateLicenseKeyFormat("PF-ABCD-1234-EFGH-56!8").code, "invalid-format");
  assert.equal(Core.validateLicenseKeyFormat(null).code, "empty");
  const good = Core.validateLicenseKeyFormat(" pf-abcd 1234-efgh-5678 ");
  assert.equal(good.ok, true);
  assert.equal(good.normalized, "PF-ABCD-1234-EFGH-5678");
  assert.equal(Core.maskLicenseKey("PF-ABCD-1234-EFGH-5678"), "PF-••••-••••-••••-5678");
  assert.equal(Core.maskLicenseKey("junk"), "");
  // With verification not configured, even a perfect key cannot activate.
  const plan = Core.planLicenseActivation("PF-ABCD-1234-EFGH-5678");
  assert.equal(plan.ok, false);
  assert.equal(plan.status, "verification-unavailable");
  assert.match(plan.message, /not available yet/);
  assert.match(plan.message, /Nothing was stored and no payment was taken/);
  assert.equal(Core.planLicenseActivation("junk").status, "invalid-format");
  // Only an explicitly configured verification service may proceed.
  const ready = Core.planLicenseActivation("PF-ABCD-1234-EFGH-5678", { licenseVerification: "configured" });
  assert.equal(ready.ok, true);
  assert.equal(ready.status, "ready-to-verify");
});

test("static contracts: Pro/Support section is clear, honest, and wired", async () => {
  const [html, app, css, guideMd, readme] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../GUIDE.md", import.meta.url), "utf8"),
    readFile(new URL("../README.md", import.meta.url), "utf8"),
  ]);
  assert.match(html, /id="pro-panel"/);
  assert.match(html, /data-nav-target="pro-panel"/);
  assert.match(html, /free and fully useful today/);
  assert.match(html, /not available for purchase\s+yet/);
  assert.match(html, /No payment is taken in this app/);
  // Support goes through the coffee icon / official donate page only.
  assert.doesNotMatch(html, /id="sponsor-btn"|id="crypto-btn"|Sponsor — coming soon/);
  assert.match(html, /coffee icon/);
  assert.match(html, /arj-donate\.pages\.dev/);
  assert.match(html, /Never send money or crypto/);
  assert.doesNotMatch(html + app, /stripe|paypal|checkout\.|0x[0-9a-fA-F]{40}|bc1[a-z0-9]{20,}/i);
  // Every registry feature is listed in the section, and vice versa.
  const listed = [...html.matchAll(/data-feature-id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...listed].sort(), Core.FEATURES.map((f) => f.id).sort());
  // License UI is wired, status is announced, keys are never persisted.
  assert.match(html, /id="license-key-input"/);
  assert.match(html, /id="license-key-result" role="status" aria-live="polite"/);
  assert.match(app, /planLicenseActivation/);
  assert.match(app, /validateEntitlementState\(storage\.load\("promptforge\.entitlement"/);
  assert.doesNotMatch(app, /saveJSON\("promptforge\.entitlement"|storage\.save\("promptforge\.entitlement"/);
  assert.match(app, /listKeys\("promptforge\."\)/, "delete-all clears every PromptForge key including Pro state");
  assert.match(css, /\.pro-panel \{/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(guideMd, /## Pro & Support/);
  assert.match(guideMd, /not available for purchase yet/);
  assert.match(readme, /## ★ Pro & Support/);
  assert.match(readme, /not available for purchase yet/);
  assert.doesNotMatch(html + guideMd + readme, /ARJO/);
});


test("preview model is capped, exact, and segment-safe for large templates", () => {
  const small = Core.previewModel("Hi {{name}} and {{missing}} {{tone:clear|formal}}", { name: "A.R.J" });
  assert.equal(small.filled, "Hi A.R.J and {{missing}} clear");
  assert.equal(small.filled, Core.fillTemplate("Hi {{name}} and {{missing}} {{tone:clear|formal}}", { name: "A.R.J" }));
  assert.equal(small.truncated, false);
  assert.deepEqual(small.segments.filter((seg) => seg.kind !== "text").map((seg) => [seg.kind, seg.text]),
    [["filled", "A.R.J"], ["empty", "{{missing}}"], ["filled", "clear"]]);
  // Stale choice values and whitespace values match fillTemplate exactly.
  const stale = Core.previewModel("{{tone:clear|formal}} {{x:def}}", { tone: "bogus", x: "  " });
  assert.equal(stale.filled, "clear def");

  const bigTemplate = ("word ".repeat(30000)) + "{{topic}} " + ("tail ".repeat(1000));
  const start = performance.now();
  const big = Core.previewModel(bigTemplate, { topic: "offline" }, Core.LIMITS.previewChars);
  const elapsed = performance.now() - start;
  assert.equal(big.truncated, true);
  assert.ok(big.shownChars <= Core.LIMITS.previewChars, `shown ${big.shownChars}`);
  assert.equal(big.segments.map((seg) => seg.text).join("").length, big.shownChars);
  // Full filled text and statistics remain exact despite the display cap.
  assert.equal(big.filled, Core.fillTemplate(bigTemplate, { topic: "offline" }));
  assert.equal(Core.textStats(big.filled).chars, big.filled.length);
  assert.ok(elapsed < 500, `preview model took ${elapsed.toFixed(1)}ms`);
  // Cap boundary never splits a surrogate pair.
  const emoji = Core.previewModel("😀".repeat(10), {}, 5);
  assert.ok(!/[\uD800-\uDBFF]$/.test(emoji.segments.map((seg) => seg.text).join("")));
});

test("search treats tokens literally and stays fast on large templates", () => {
  const prompts = [
    { id: "1", title: "Regex notes", tags: [], template: "Use a+b and (group) [class] $^.* safely" },
    { id: "2", title: "Other", tags: [], template: "aaab group class" },
    { id: "3", title: "Café prompt", tags: ["CAFÉ"], template: "body" },
  ];
  assert.deepEqual(Core.searchPrompts(prompts, "a+b (group)").map((p) => p.id), ["1"]);
  assert.deepEqual(Core.searchPrompts(prompts, "café").map((p) => p.id), ["3"]);
  const large = Array.from({ length: 200 }, (_, i) => ({
    id: String(i), title: `Large ${i}`, tags: ["misc"],
    template: ("filler text ".repeat(800)) + (i === 199 ? " needle" : ""),
  }));
  const start = performance.now();
  for (let i = 0; i < 10; i += 1) {
    assert.deepEqual(Core.searchPrompts(large, "needle").map((p) => p.id), ["199"]);
  }
  assert.ok(performance.now() - start < 1500, "large-template search must stay smooth");
  assert.deepEqual(Core.textStats("  one\n\ttwo   three  "), { chars: 20, words: 3, tokens: 3 });
});

test("static contracts: motion system is limited, unified, and blur-free", async () => {
  const [app, css, guideJs, guideMd] = await Promise.all([
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../guide.js", import.meta.url), "utf8"),
    readFile(new URL("../GUIDE.md", import.meta.url), "utf8"),
  ]);
  // No large-area backdrop blur and no jumping content-visibility rows
  // (comments explaining the removal may name the properties).
  const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(cssCode, /backdrop-filter/);
  assert.doesNotMatch(cssCode, /content-visibility/);
  // Entrance is opt-in per row, never a blanket list animation.
  assert.doesNotMatch(cssCode, /\.lib-item, \.history-item \{ animation/);
  assert.match(cssCode, /\.lib-item\.enter, \.history-item\.enter, \.version-item\.enter/);
  assert.match(app, /const ENTER_LIMIT = 12;/);
  assert.match(app, /animateRows/);
  // Exactly one spaced reduced-motion block in style.css plus the guide
  // block (guide CSS lives in style.css for strict CSP), and JS reads the
  // same query through one helper.
  assert.equal((css.match(/@media \(prefers-reduced-motion: reduce\)/g) || []).length, 1);
  assert.equal((css.match(/prefers-reduced-motion:reduce/g) || []).length, 1);
  assert.match(app, /const reducedMotionQuery = window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.equal((app.match(/matchMedia\(/g) || []).length, 1);
  // Exit motion exists for menu, diff panel, toast, and guide dialog.
  assert.match(cssCode, /\.app-menu\.closing/);
  assert.match(cssCode, /\.diff-view\.closing/);
  assert.match(cssCode, /\.toast\.closing/);
  assert.match(css, /arj-guide-backdrop\.closing/); // guide CSS lives in style.css (strict CSP)
  assert.match(app, /exitThenHide\(appMenu/);
  assert.match(app, /exitThenHide\(diffView/);
  assert.match(app, /exitThenHide\(toastEl/);
  // Large preview/search work is capped and debounced.
  assert.match(app, /Core\.previewModel\(draft\.template, values, Core\.LIMITS\.previewChars\)/);
  assert.match(app, /searchTimer = setTimeout/);
  assert.match(guideMd, /preview display is truncated at 12,000 characters/);
});

test("token estimate is a labeled heuristic, not flat chars/4", async () => {
  // Short English words ~1 token; CJK ~1 per character (chars/4 would
  // claim 3 for this 11-character string); digit runs split by three.
  assert.equal(Core.textStats("Hello world").tokens, 2);
  assert.equal(Core.textStats("你好世界，这是一个测试").tokens, 11);
  assert.equal(Core.textStats("1234567").tokens, 3);
  assert.ok(Core.textStats("internationalization").tokens >= 4);
  const [html, guideMd, readme] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../GUIDE.md", import.meta.url), "utf8"),
    readFile(new URL("../README.md", import.meta.url), "utf8"),
  ]);
  assert.match(html, /tokens \(est\.\)/);
  assert.match(guideMd, /real counts vary by AI model and tokenizer/);
  assert.match(readme, /Suggested GitHub topics/);
});

test("static contracts: tolerant precache, overflow hardening, multi-tab, corrupt notice", async () => {
  const [app, css, sw, guideJs] = await Promise.all([
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8"),
    readFile(new URL("../guide.js", import.meta.url), "utf8"),
  ]);
  // Optional icons can never veto offline installation.
  assert.match(sw, /REQUIRED_SHELL/);
  assert.match(sw, /OPTIONAL_SHELL/);
  assert.match(sw, /Promise\.allSettled\(OPTIONAL_SHELL/);
  assert.doesNotMatch(sw, /cache\.addAll/);
  assert.match(sw, /cachedIndex\(\)/);
  // Narrow/large-font wrapping instead of off-screen controls.
  assert.match(css, /\.header \{ flex-wrap: wrap; \}/);
  assert.match(css, /\.panel-heading-row \{ flex-wrap: wrap; \}/);
  assert.match(css, /\.var-field label \{ overflow-wrap: anywhere; \}/);
  assert.match(css, /minmax\(min\(150px, 100%\), 1fr\)/);
  assert.match(css, /@media \(max-width: 61\.25em\)/);
  assert.match(css, /z-index: 10001;/); // toast above guide backdrop
  assert.match(css, /\.arj-guide-head\{display:flex;flex-wrap:wrap/); // guide CSS lives in style.css (strict CSP)
  // Multi-tab sync and explicit corrupt-data notice.
  assert.match(app, /addEventListener\("storage"/);
  assert.match(app, /externalDraftConflict/);
  assert.match(app, /Load other tab draft/);
  assert.match(app, /Keep this tab's draft/);
  assert.match(app, /corruptDataKeys/);
  assert.match(app, /quarantineInvalid\("promptforge\.library"/);
  assert.match(app, /was corrupted or invalid/);
});

test("safe storage: blocked storage falls back to session memory", () => {
  const storage = Core.createSafeStorage(null, () => {}, () => {});
  assert.equal(storage.persistent, false);
  assert.equal(storage.save("k", { a: 1 }), true);
  assert.deepEqual(storage.load("k", null), { a: 1 });
  assert.deepEqual(storage.listKeys(""), ["k"]);
  assert.equal(storage.remove("k"), true);
  assert.equal(storage.load("k", "fallback"), "fallback");
});

test("safe storage: quarantine failure is reported, earlier copies kept", () => {
  const backing = new Map([["promptforge.library", "{broken"]]);
  const reports = [];
  const full = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: () => { throw new Error("quota"); },
    removeItem: (k) => backing.delete(k),
  };
  const storage = Core.createSafeStorage(full, (e, k, info) => reports.push(info), () => {});
  assert.deepEqual(storage.load("promptforge.library", []), []);
  assert.equal(reports[0].quarantined, false, "failed backup write must not claim success");

  const backing2 = new Map([
    ["promptforge.library", "{new broken"],
    ["promptforge.library.corrupt-backup", "{old broken"],
  ]);
  const ok = {
    getItem: (k) => (backing2.has(k) ? backing2.get(k) : null),
    setItem: (k, v) => backing2.set(k, v),
    removeItem: (k) => backing2.delete(k),
    get length() { return backing2.size; },
    key: (i) => [...backing2.keys()][i],
  };
  const storage2 = Core.createSafeStorage(ok, () => {}, () => {});
  storage2.load("promptforge.library", []);
  assert.equal(backing2.get("promptforge.library.corrupt-backup"), "{old broken");
  assert.equal(backing2.get("promptforge.library.corrupt-backup.2"), "{new broken");
  assert.ok(storage2.listKeys("promptforge.").includes("promptforge.library.corrupt-backup.2"));
});

test("static contracts: second MiniMax pass (SW scope, banners, focus, sizes)", async () => {
  const [html, app, css, sw, guideJs, guideMd] = await Promise.all([
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../app.js", import.meta.url), "utf8"),
    readFile(new URL("../style.css", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8"),
    readFile(new URL("../guide.js", import.meta.url), "utf8"),
    readFile(new URL("../GUIDE.md", import.meta.url), "utf8"),
  ]);
  // SW only deletes/matches its own caches.
  assert.match(sw, /key\.startsWith\("promptforge-"\)/);
  assert.doesNotMatch(sw, /caches\.match\(/);
  assert.match(sw, /promptforge-v14/);
  // Persistent conflict/delete/corrupt handling, not toast-only.
  for (const needle of [
    "sync-banners", "draft-status", "sr-announcer", "recovery-panel",
    "promptforge.dataEpoch", "enterDeletedElsewhere", "handleCorruptExternal",
    "freshLibrary()", "Keep this tab's work", "Discard this tab's work",
    "scheduleDiffRefresh", "now editing the copy", "unsaved draft",
    "refreshRecoveryPanel", "storage-blocked",
  ]) {
    assert.ok((html + app).includes(needle), `missing ${needle}`);
  }
  // Typing must not resolve a draft conflict.
  assert.doesNotMatch(app, /function onEditorInput\(\) \{[^}]*externalDraftConflict = false/);
  // Pro UI never claims local state is verified.
  assert.doesNotMatch(app, /verified \$\{new Date\(entitlement\.verifiedAt\)/);
  assert.match(app, /could not be verified and was ignored/);
  // Guide modal keys do not leak; focus returns to a visible opener.
  assert.match(guideJs, /event\.stopPropagation\(\)/);
  assert.match(guideJs, /closest\("\[hidden\]"\)/);
  assert.match(app, /guideButton\.focus\(\);\s+guideButton\.click\(\)/);
  // No visible text below 12px (0.75rem) and 44px targets.
  for (const match of css.matchAll(/font-size: ?([0-9.]+)rem/g)) {
    assert.ok(Number(match[1]) >= 0.75, `font-size ${match[1]}rem below 12px`);
  }
  assert.match(css, /button \{ min-height: 44px; \}/);
  assert.match(css, /\.btn \{[^}]*min-height: 44px/);
  assert.match(css, /\.tag-chip \{[^}]*min-height: 44px/);
  assert.match(app, /chip = document\.createElement\("button"\)/);
  // Guide sentence fixed and in-app guide regenerated from GUIDE.md.
  assert.doesNotMatch(guideMd, /limits\. It before pasting/);
  assert.match(guideMd, /rough guide before pasting/);
  assert.ok(guideJs.includes("Quarantined data"), "guide.js regenerated");
  assert.ok(guideJs.includes("download-status:start"), "download section preserved in guide.js");
});
