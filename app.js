/* ============================================================
   PromptForge — Prompt engineering workbench logic
   Vanilla JavaScript. No dependencies. Offline after first load.
   ============================================================ */

"use strict";

const Core = window.PromptForgeCore;

/* ---------- Built-in starter templates ---------- */
const BUILT_INS = [
  { id: "bi-code-review", icon: "💻", title: "Code Reviewer", tags: ["coding"], template: "Act as a senior {{language}} developer.\nReview the following code and give me:\n1. Bugs and edge cases\n2. Performance issues\n3. Readability improvements\n4. Best-practice suggestions\n\nCode:\n```\n{{code}}\n```" },
  { id: "bi-blog-post", icon: "✍️", title: "Blog Post Writer", tags: ["writing"], template: "You are an expert {{niche}} blogger.\nWrite a {{word_count}}-word blog post titled \"{{title}}\".\nStart with an engaging hook, use clear headings, and end with a strong conclusion.\nTone: {{tone}}. Audience: {{audience}}." },
  { id: "bi-email", icon: "📧", title: "Email Composer", tags: ["writing"], template: "Write a professional {{email_type}} email to {{recipient}}.\nGoal: {{goal}}\nTone: {{tone}}\nKeep it under {{length}} words. End with a clear call to action." },
  { id: "bi-explainer", icon: "🎓", title: "Concept Explainer", tags: ["learning"], template: "Explain {{concept}} to a {{audience}}.\nStart with a simple analogy, then go deeper with the key details.\nEnd with 3 quick review questions I can test myself with." },
  { id: "bi-image-prompt", icon: "🖼️", title: "AI Image Prompt", tags: ["ai-art"], template: "Create a detailed image-generation prompt for: {{subject}}\nStyle: {{style}}\nInclude composition, lighting, color palette, and mood.\nReturn only the final prompt, ready to paste into an image AI tool." },
  { id: "bi-translator", icon: "🌍", title: "Translator & Polisher", tags: ["writing"], template: "Translate the following text into {{language}}, keeping the original tone and meaning.\nThen rewrite a second version with improved clarity and flow.\n\nText:\n{{text}}" },
];

const MAX_HISTORY = Core.LIMITS.historyEntries;
const MULTILINE_VARIABLE = /(code|text|content|description|details|notes|context|input|message|article|document)/i;

/* ---------- State ---------- */
let library = [];
let editingId = null;
let values = {};
let history = [];
let searchQuery = "";
let dirty = false;
const draft = { title: "", template: "", tags: [] };

/* ---------- DOM handles ---------- */
const $ = (id) => document.getElementById(id);
const builtinList = $("builtin-list");
const myList = $("my-list");
const myCount = $("my-count");
const searchInput = $("search-input");
const titleInput = $("prompt-title");
const tagsInput = $("prompt-tags");
const templateText = $("template-text");
const varsForm = $("vars-form");
const previewBox = $("preview-box");
const statChars = $("stat-chars");
const statWords = $("stat-words");
const statTokens = $("stat-tokens");
const historyList = $("history-list");
const historyEmpty = $("history-empty");
const themeToggle = $("theme-toggle");
const themeIcon = $("theme-icon");
const toastEl = $("toast");
const menuToggle = $("menu-toggle");
const appMenu = $("app-menu");

let toastTimer = null;
let storageWarningShown = false;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

const storage = Core.createSafeStorage(window.localStorage, () => {
  if (!storageWarningShown) {
    storageWarningShown = true;
    toast("Local storage is unavailable or full. Export your library to keep a backup ⚠️");
  }
});

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function timeAgo(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function saveJSON(key, value) {
  return storage.save(key, value);
}

/* ---------- Navigation / browser history ---------- */
function snapshotEditor() {
  return {
    editingId,
    title: draft.title,
    template: draft.template,
    tags: [...draft.tags],
    values: { ...values },
    dirty,
  };
}

function pushEditorHistory() {
  try {
    window.history.pushState({ promptForgeEditor: snapshotEditor() }, "", "#editor-panel");
  } catch {
    // History integration is progressive enhancement (for example, file://).
  }
}

function focusPanel(id) {
  const panel = $(id);
  if (!panel) return;
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
  panel.focus({ preventScroll: true });
}

function setMenuOpen(open, returnFocus) {
  appMenu.hidden = !open;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
  if (open) {
    const first = appMenu.querySelector("a, button");
    if (first) first.focus();
  } else if (returnFocus) {
    menuToggle.focus();
  }
}

function goBack() {
  if (window.history.length > 1) window.history.back();
  else focusPanel("library-panel");
}

/* ---------- Editor ---------- */
function hasUnsavedWork() {
  if (!dirty) return false;
  return Boolean(
    draft.title.trim() ||
      draft.template.trim() ||
      draft.tags.length ||
      Object.values(values).some((value) => String(value).trim())
  );
}

function confirmDiscard() {
  if (!hasUnsavedWork()) return true;
  return confirm("You have unsaved changes. Replace the current draft?");
}

function persistDraft() {
  saveJSON("promptforge.draft", {
    editingId,
    title: draft.title,
    template: draft.template,
    tags: draft.tags,
    values,
    dirty,
  });
}

let previewFrame = 0;
let persistTimer = 0;
function schedulePersistDraft() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persistDraft, 180);
}

function schedulePreview() {
  if (previewFrame) return;
  previewFrame = requestAnimationFrame(() => {
    previewFrame = 0;
    renderPreview();
  });
}

function loadIntoEditor(prompt, options) {
  const opts = options || {};
  editingId = opts.keepId ? prompt.id ?? null : null;
  draft.title = prompt.title || "";
  draft.template = prompt.template || "";
  draft.tags = Core.sanitizeTags(prompt.tags);
  if (opts.values) values = Core.sanitizeValues(opts.values);
  titleInput.value = draft.title;
  tagsInput.value = Core.formatTags(draft.tags);
  templateText.value = draft.template;
  dirty = Boolean(opts.dirty);
  renderVars();
  schedulePreview();
  persistDraft();
  renderLibrary();
}

function onEditorInput() {
  draft.title = titleInput.value;
  draft.template = templateText.value;
  draft.tags = Core.parseTags(tagsInput.value);
  dirty = true;
  renderVars();
  schedulePreview();
  schedulePersistDraft();
}

function renderVars() {
  const vars = Core.detectVariables(draft.template);
  const existing = new Map(
    [...varsForm.querySelectorAll("[data-variable]")].map((field) => [field.dataset.variable, field])
  );
  const wanted = new Set(vars);

  for (const [name, field] of existing) {
    if (!wanted.has(name)) field.remove();
  }

  let empty = varsForm.querySelector(".vars-empty");
  if (!vars.length) {
    if (!empty) {
      empty = document.createElement("p");
      empty.className = "vars-empty";
      empty.textContent = "No variables yet — add some like {{topic}} to your template and they will show up here.";
      varsForm.appendChild(empty);
    }
    return;
  }
  if (empty) empty.remove();

  vars.forEach((name, index) => {
    let field = existing.get(name);
    if (!field) {
      field = document.createElement("div");
      field.className = "var-field";
      field.dataset.variable = name;

      const label = document.createElement("label");
      label.textContent = `{{${name}}}`;

      const input = document.createElement(MULTILINE_VARIABLE.test(name) ? "textarea" : "input");
      if (input.tagName === "TEXTAREA") input.rows = 3;
      else input.type = "text";
      input.placeholder = `Value for ${name}`;
      input.addEventListener("input", () => {
        values[name] = input.value;
        dirty = true;
        schedulePreview();
        schedulePersistDraft();
      });

      field.append(label, input);
    }

    const label = field.querySelector("label");
    const input = field.querySelector("input, textarea");
    const id = `var-${index}`;
    label.htmlFor = id;
    input.id = id;
    if (document.activeElement !== input && input.value !== (values[name] ?? "")) {
      input.value = values[name] ?? "";
    }
    const currentAtIndex = varsForm.children[index];
    if (currentAtIndex !== field) varsForm.insertBefore(field, currentAtIndex || null);
  });
}

function renderPreview() {
  const escaped = Core.escapeHtml(draft.template || "");
  const html = escaped.replace(Core.VAR_RE, (whole, rawName) => {
    const value = values[rawName.trim()] ?? "";
    if (!String(value).trim()) return `<span class="empty">${Core.escapeHtml(whole)}</span>`;
    return `<span class="filled">${Core.escapeHtml(value)}</span>`;
  });
  previewBox.innerHTML = html.replace(/\n/g, "<br>");

  const finalText = Core.fillTemplate(draft.template, values);
  statChars.textContent = finalText.length;
  statWords.textContent = finalText.trim() ? finalText.trim().split(/\s+/).length : 0;
  statTokens.textContent = `~${Math.ceil(finalText.length / 4)}`;
}

/* ---------- Copy & history ---------- */
function fallbackCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy") === true;
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

async function copyPrompt() {
  const text = Core.fillTemplate(draft.template, values).trim();
  if (!text) {
    toast("Nothing to copy — write a template first ✏️");
    return;
  }

  const missing = Core.missingVariables(draft.template, values);
  if (missing.length) {
    const proceed = confirm(
      `These variables are still empty: ${missing.map((name) => `{{${name}}}`).join(", ")}.\n\nCopy the prompt with placeholders anyway?`
    );
    if (!proceed) return;
  }

  const copied = await Core.performCopy(text, navigator.clipboard, fallbackCopy);
  if (!copied) {
    toast("Copy failed — select the preview text and copy it manually ⚠️");
    return;
  }

  history.unshift({
    title: draft.title || "Untitled",
    template: draft.template,
    values: { ...values },
    at: Date.now(),
  });
  history = Core.validateHistory(history).slice(0, MAX_HISTORY);
  if (!saveJSON("promptforge.history", history)) {
    toast("Copied, but recent-copy history could not be saved ⚠️");
  } else {
    toast("Copied to clipboard ✓");
  }
  renderHistory();
}

function renderHistory() {
  historyList.innerHTML = "";
  historyEmpty.hidden = history.length > 0;

  for (const item of history) {
    const li = document.createElement("li");
    li.className = "history-item";

    const open = document.createElement("button");
    open.type = "button";
    open.className = "history-open";
    open.setAttribute("aria-label", `Restore ${item.title} from recent copies`);

    const name = document.createElement("span");
    name.className = "history-name";
    name.textContent = item.title;

    const time = document.createElement("span");
    time.className = "history-time";
    time.textContent = timeAgo(item.at);

    open.append(name, time);
    open.addEventListener("click", () => {
      if (!confirmDiscard()) return;
      pushEditorHistory();
      values = { ...item.values };
      loadIntoEditor({ title: item.title, template: item.template, tags: [] }, { values });
      focusPanel("editor-panel");
      toast("Restored from history ↩️");
    });

    li.appendChild(open);
    historyList.appendChild(li);
  }
}

/* ---------- Library ---------- */
function saveToLibrary() {
  const template = draft.template.trim();
  if (!template) {
    toast("Write a template first ✏️");
    return;
  }

  draft.tags = Core.parseTags(tagsInput.value);
  const existing = library.find((prompt) => prompt.id === editingId);
  const entry = {
    id: existing ? existing.id : uid(),
    icon: existing ? existing.icon : "⭐",
    title: draft.title.trim().slice(0, Core.LIMITS.titleChars) || "Untitled prompt",
    tags: draft.tags,
    favorite: existing ? existing.favorite : false,
    template,
  };

  const nextLibrary = existing
    ? library.map((prompt) => (prompt.id === existing.id ? entry : prompt))
    : [entry, ...library];

  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Save failed — local storage is unavailable or full ⚠️");
    return;
  }

  library = nextLibrary;
  editingId = entry.id;
  dirty = false;
  persistDraft();
  renderLibrary();
  toast(existing ? "Prompt updated ✓" : "Saved to library 💾");
}

function toggleFavorite(id) {
  const nextLibrary = library.map((prompt) =>
    prompt.id === id ? { ...prompt, favorite: !prompt.favorite } : prompt
  );
  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Favorite could not be saved ⚠️");
    return;
  }
  library = nextLibrary;
  renderLibrary();
}

function deletePrompt(id) {
  const prompt = library.find((item) => item.id === id);
  if (!prompt || !confirm(`Delete “${prompt.title}” from your library?`)) return;
  const nextLibrary = library.filter((item) => item.id !== id);
  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Delete could not be saved ⚠️");
    return;
  }
  library = nextLibrary;
  if (editingId === id) editingId = null;
  renderLibrary();
  persistDraft();
  toast("Deleted 🗑️");
}

function newPrompt() {
  if (!confirmDiscard()) return;
  pushEditorHistory();
  values = {};
  loadIntoEditor({ title: "", template: "", tags: [] }, { values });
  focusPanel("editor-panel");
  titleInput.focus();
}

function matchesSearch(prompt) {
  if (!searchQuery) return true;
  const query = searchQuery.toLowerCase();
  return (
    prompt.title.toLowerCase().includes(query) ||
    prompt.template.toLowerCase().includes(query) ||
    Core.sanitizeTags(prompt.tags).some((tag) => tag.toLowerCase().includes(query))
  );
}

function makeListItem(prompt, isMine) {
  const li = document.createElement("li");
  li.className = "lib-item" + (prompt.id === editingId ? " active" : "");

  const open = document.createElement("button");
  open.type = "button";
  open.className = "lib-open";
  open.setAttribute("aria-label", `Open ${prompt.title} in editor`);
  if (prompt.id === editingId) open.setAttribute("aria-current", "true");

  const icon = document.createElement("span");
  icon.className = "lib-icon";
  icon.textContent = prompt.icon || "📄";
  icon.setAttribute("aria-hidden", "true");

  const text = document.createElement("span");
  text.className = "lib-text";
  const name = document.createElement("span");
  name.className = "lib-name";
  name.textContent = prompt.title;
  text.appendChild(name);

  const tags = Core.sanitizeTags(prompt.tags);
  if (tags.length) {
    const tagLine = document.createElement("span");
    tagLine.className = "lib-tags";
    for (const tag of tags) {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tag;
      tagLine.appendChild(chip);
    }
    text.appendChild(tagLine);
  }

  open.append(icon, text);
  open.addEventListener("click", () => {
    if (!confirmDiscard()) return;
    pushEditorHistory();
    values = {};
    if (isMine) {
      loadIntoEditor(prompt, { keepId: true, values });
      toast("Loaded from library 📂");
    } else {
      loadIntoEditor(
        { title: prompt.title, template: prompt.template, tags: prompt.tags },
        { values }
      );
      toast("Template loaded — fill the variables ✏️");
    }
    focusPanel("editor-panel");
  });
  li.appendChild(open);

  if (isMine) {
    const fav = document.createElement("button");
    fav.type = "button";
    fav.className = "lib-fav" + (prompt.favorite ? " faved" : "");
    fav.textContent = prompt.favorite ? "★" : "☆";
    fav.title = prompt.favorite ? "Remove from favorites" : "Add to favorites";
    fav.setAttribute("aria-label", `${prompt.favorite ? "Remove" : "Add"} ${prompt.title} ${prompt.favorite ? "from" : "to"} favorites`);
    fav.setAttribute("aria-pressed", String(Boolean(prompt.favorite)));
    fav.addEventListener("click", () => toggleFavorite(prompt.id));

    const del = document.createElement("button");
    del.type = "button";
    del.className = "lib-delete";
    del.textContent = "✕";
    del.title = "Delete prompt";
    del.setAttribute("aria-label", `Delete ${prompt.title}`);
    del.addEventListener("click", () => deletePrompt(prompt.id));

    li.append(fav, del);
  }

  return li;
}

function renderLibrary() {
  const sorted = [...library].sort((a, b) => Number(b.favorite) - Number(a.favorite));
  builtinList.innerHTML = "";
  myList.innerHTML = "";

  for (const prompt of BUILT_INS.filter(matchesSearch)) {
    builtinList.appendChild(makeListItem(prompt, false));
  }

  const mine = sorted.filter(matchesSearch);
  for (const prompt of mine) myList.appendChild(makeListItem(prompt, true));
  myCount.textContent = library.length ? String(library.length) : "";

  if (!mine.length) {
    const empty = document.createElement("li");
    empty.className = "vars-empty";
    empty.textContent = searchQuery
      ? "No matches in your prompts."
      : "Save your first prompt and it will appear here.";
    myList.appendChild(empty);
  }
}

/* ---------- Import / export / data controls ---------- */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportLibrary() {
  downloadBlob(
    new Blob([JSON.stringify(library, null, 2)], { type: "application/json" }),
    "promptforge-library.json"
  );
  toast("Library exported 📤");
}

function importLibrary(file) {
  if (!file) return;
  if (file.size > Core.LIMITS.importBytes) {
    toast("Import file is too large (maximum 2 MB) ⚠️");
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => toast("Import file could not be read ⚠️");
  reader.onload = () => {
    let data;
    try {
      data = JSON.parse(String(reader.result || ""));
    } catch {
      toast("Invalid library file ⚠️");
      return;
    }

    const result = Core.parseLibraryImport(data, library, uid);
    if (!result.ok) {
      toast(`${result.error} ⚠️`);
      return;
    }
    if (!saveJSON("promptforge.library", result.library)) {
      toast("Import was not saved — local storage is unavailable or full ⚠️");
      return;
    }

    library = result.library;
    renderLibrary();
    const details = [
      result.skipped ? `${result.skipped} skipped` : "",
      result.duplicates ? `${result.duplicates} duplicates ignored` : "",
    ].filter(Boolean);
    toast(
      `Imported ${result.added} prompt${result.added === 1 ? "" : "s"} ✓` +
        (details.length ? ` (${details.join(", ")})` : "")
    );
  };
  reader.readAsText(file);
}

function clearHistory() {
  if (!history.length) {
    toast("Recent-copy history is already empty");
    return;
  }
  if (!confirm("Clear all recent-copy history?")) return;
  if (!saveJSON("promptforge.history", [])) {
    toast("History could not be cleared ⚠️");
    return;
  }
  history = [];
  renderHistory();
  toast("History cleared ✓");
}

function deleteAllData() {
  if (!confirm("Delete your library, draft, recent-copy history, and theme from this browser? This cannot be undone.")) return;
  const keys = [
    "promptforge.library",
    "promptforge.history",
    "promptforge.draft",
    "promptforge.theme",
  ];
  const results = keys.map((key) => storage.remove(key));
  library = [];
  history = [];
  values = {};
  searchQuery = "";
  searchInput.value = "";
  loadIntoEditor({ title: "", template: "", tags: [] }, { values });
  storage.remove("promptforge.draft");
  applyTheme("dark", false);
  renderLibrary();
  renderHistory();
  toast(results.every(Boolean) ? "All local PromptForge data deleted ✓" : "Some local data could not be deleted ⚠️");
}

/* ---------- Theme ---------- */
function applyTheme(theme, persist) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  themeIcon.textContent = next === "dark" ? "☀️" : "🌙";
  if (persist !== false) storage.saveText("promptforge.theme", next);
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
}

/* ---------- Events ---------- */
titleInput.addEventListener("input", onEditorInput);
tagsInput.addEventListener("input", onEditorInput);
templateText.addEventListener("input", onEditorInput);
$("save-btn").addEventListener("click", saveToLibrary);
$("copy-btn").addEventListener("click", copyPrompt);
$("new-prompt-btn").addEventListener("click", newPrompt);
$("export-btn").addEventListener("click", exportLibrary);
$("clear-history-btn").addEventListener("click", clearHistory);
$("delete-data-btn").addEventListener("click", deleteAllData);

$("txt-btn").addEventListener("click", () => {
  const text = Core.fillTemplate(draft.template, values).trim();
  if (!text) {
    toast("Nothing to export ✏️");
    return;
  }
  const missing = Core.missingVariables(draft.template, values);
  if (missing.length && !confirm(`These variables are still empty: ${missing.map((name) => `{{${name}}}`).join(", ")}.\n\nExport with placeholders anyway?`)) return;
  const safeTitle = (draft.title || "prompt").replace(/[^\w\-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "prompt";
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), `${safeTitle}.txt`);
  toast("Prompt exported as .txt ⬇");
});

$("import-btn").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", (event) => {
  importLibrary(event.target.files?.[0]);
  event.target.value = "";
});

let searchFrame = 0;
searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim();
  if (searchFrame) return;
  searchFrame = requestAnimationFrame(() => {
    searchFrame = 0;
    renderLibrary();
  });
});

themeToggle.addEventListener("click", toggleTheme);
menuToggle.addEventListener("click", () => setMenuOpen(appMenu.hidden));
$("menu-close").addEventListener("click", () => setMenuOpen(false, true));
$("menu-back").addEventListener("click", () => {
  setMenuOpen(false);
  goBack();
});
$("menu-new-prompt").addEventListener("click", () => {
  setMenuOpen(false);
  newPrompt();
});
appMenu.querySelectorAll("[data-nav-target]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setMenuOpen(false);
    focusPanel(link.dataset.navTarget);
    try { window.history.pushState({ promptForgePanel: link.dataset.navTarget }, "", `#${link.dataset.navTarget}`); } catch {}
  });
});
document.querySelectorAll("[data-back-to]").forEach((button) => {
  button.addEventListener("click", () => focusPanel(button.dataset.backTo));
});
$("editor-back-btn").addEventListener("click", goBack);

document.addEventListener("click", (event) => {
  if (!appMenu.hidden && !appMenu.contains(event.target) && !menuToggle.contains(event.target)) {
    setMenuOpen(false);
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    copyPrompt();
    return;
  }
  if (event.key === "Escape" && !appMenu.hidden) {
    event.preventDefault();
    setMenuOpen(false, true);
  }
});

window.addEventListener("popstate", (event) => {
  const state = event.state;
  if (state && state.promptForgeEditor) {
    const snapshot = Core.validateDraft(
      { ...state.promptForgeEditor, tags: state.promptForgeEditor.tags },
      library
    );
    if (snapshot) {
      values = snapshot.values;
      loadIntoEditor(
        { id: snapshot.editingId, title: snapshot.title, template: snapshot.template, tags: snapshot.tags },
        { keepId: true, values, dirty: snapshot.dirty }
      );
      focusPanel("editor-panel");
      return;
    }
  }
  if (state && state.promptForgePanel) focusPanel(state.promptForgePanel);
});

window.addEventListener("beforeunload", persistDraft);

/* ---------- Boot ---------- */
function init() {
  library = Core.validateLibrary(storage.load("promptforge.library", []), uid);
  history = Core.validateHistory(storage.load("promptforge.history", []));
  const saved = Core.validateDraft(storage.load("promptforge.draft", null), library);

  if (saved) {
    values = saved.values;
    loadIntoEditor(
      { id: saved.editingId, title: saved.title, template: saved.template, tags: saved.tags },
      { keepId: true, values, dirty: saved.dirty }
    );
  } else {
    const first = BUILT_INS[0];
    values = {};
    loadIntoEditor(
      { title: first.title, template: first.template, tags: first.tags },
      { values }
    );
  }

  applyTheme(storage.loadText("promptforge.theme", "dark"), false);
  renderLibrary();
  renderHistory();
  schedulePreview();

  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // Offline support is progressive enhancement; the app remains usable.
      });
    });
  }
}

init();
