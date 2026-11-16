/* ============================================================
   PromptForge — Prompt engineering workbench logic
   Vanilla JavaScript. No dependencies. 100% offline.
   ============================================================ */

"use strict";

/* ---------- Built-in starter templates ---------- */
const BUILT_INS = [
  {
    id: "bi-code-review",
    icon: "💻",
    title: "Code Reviewer",
    tags: ["coding"],
    template:
      "Act as a senior {{language}} developer.\n" +
      "Review the following code and give me:\n" +
      "1. Bugs and edge cases\n2. Performance issues\n" +
      "3. Readability improvements\n4. Best-practice suggestions\n\n" +
      "Code:\n```\n{{code}}\n```",
  },
  {
    id: "bi-blog-post",
    icon: "✍️",
    title: "Blog Post Writer",
    tags: ["writing"],
    template:
      "You are an expert {{niche}} blogger.\n" +
      "Write a {{word_count}}-word blog post titled \"{{title}}\".\n" +
      "Start with an engaging hook, use clear headings, and end with a strong conclusion.\n" +
      "Tone: {{tone}}. Audience: {{audience}}.",
  },
  {
    id: "bi-email",
    icon: "📧",
    title: "Email Composer",
    tags: ["writing"],
    template:
      "Write a professional {{email_type}} email to {{recipient}}.\n" +
      "Goal: {{goal}}\n" +
      "Tone: {{tone}}\n" +
      "Keep it under {{length}} words. End with a clear call to action.",
  },
  {
    id: "bi-explainer",
    icon: "🎓",
    title: "Concept Explainer",
    tags: ["learning"],
    template:
      "Explain {{concept}} to a {{audience}}.\n" +
      "Start with a simple analogy, then go deeper with the key details.\n" +
      "End with 3 quick review questions I can test myself with.",
  },
  {
    id: "bi-image-prompt",
    icon: "🖼️",
    title: "AI Image Prompt",
    tags: ["ai-art"],
    template:
      "Create a detailed image-generation prompt for: {{subject}}\n" +
      "Style: {{style}}\n" +
      "Include composition, lighting, color palette, and mood.\n" +
      "Return only the final prompt, ready to paste into an image AI tool.",
  },
  {
    id: "bi-translator",
    icon: "🌍",
    title: "Translator & Polisher",
    tags: ["writing"],
    template:
      "Translate the following text into {{language}}, keeping the original tone and meaning.\n" +
      "Then rewrite a second version with improved clarity and flow.\n\n" +
      "Text:\n{{text}}",
  },
];

const VAR_RE = /\{\{\s*([A-Za-z0-9_\- ]+?)\s*\}\}/g;
const MAX_HISTORY = 12;

/* ---------- State ---------- */
let library = [];          // user-saved prompts
let editingId = null;      // library prompt currently loaded (null = new/draft)
let values = {};           // variable name → current value
let history = [];
let searchQuery = "";
let dirty = false; // unsaved editor changes

const draft = { title: "", template: "" };

/* ---------- DOM handles ---------- */
const $ = (id) => document.getElementById(id);

const builtinList = $("builtin-list");
const myList = $("my-list");
const myCount = $("my-count");
const searchInput = $("search-input");

const titleInput = $("prompt-title");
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

/* ---------- Utilities ---------- */
function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function detectVariables(template) {
  const found = [];
  let m;
  VAR_RE.lastIndex = 0;
  while ((m = VAR_RE.exec(template)) !== null) {
    if (!found.includes(m[1])) found.push(m[1]);
  }
  return found;
}

function fillTemplate(template, vals) {
  return template.replace(VAR_RE, (whole, name) => {
    const v = (vals[name] ?? "").trim();
    return v || whole;
  });
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function timeAgo(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
}

/* ---------- Editor ---------- */
function confirmDiscard() {
  if (!dirty) return true;
  if (!draft.title.trim() && !draft.template.trim()) return true;
  return confirm("You have unsaved changes. Replace the current draft?");
}

function loadIntoEditor({ id, title, template }) {
  editingId = id ?? null;
  draft.title = title || "";
  draft.template = template || "";
  titleInput.value = draft.title;
  templateText.value = draft.template;
  dirty = false;
  renderVars();
  renderPreview();
  persistDraft();
}

function persistDraft() {
  saveJSON("promptforge.draft", {
    editingId,
    title: draft.title,
    template: draft.template,
    values,
  });
}

function onEditorInput() {
  draft.title = titleInput.value;
  draft.template = templateText.value;
  dirty = true;
  renderVars();
  renderPreview();
  persistDraft();
}

function renderVars() {
  const vars = detectVariables(draft.template);
  varsForm.innerHTML = "";

  if (!vars.length) {
    const p = document.createElement("p");
    p.className = "vars-empty";
    p.textContent =
      "No variables yet — add some like {{topic}} to your template and they will show up here.";
    varsForm.appendChild(p);
    return;
  }

  for (const name of vars) {
    const field = document.createElement("div");
    field.className = "var-field";

    const label = document.createElement("label");
    label.textContent = `{{${name}}}`;
    label.htmlFor = `var-${name}`;

    const input = document.createElement("input");
    input.id = `var-${name}`;
    input.type = "text";
    input.value = values[name] ?? "";
    input.placeholder = `Value for ${name}`;
    input.addEventListener("input", () => {
      values[name] = input.value;
      renderPreview();
      persistDraft();
    });

    field.append(label, input);
    varsForm.appendChild(field);
  }
}

function renderPreview() {
  const escaped = escapeHtml(draft.template || "");
  const html = escaped.replace(VAR_RE, (whole, name) => {
    const v = (values[name] ?? "").trim();
    if (!v) return `<span class="empty">${escapeHtml(whole)}</span>`;
    return `<span class="filled">${escapeHtml(v)}</span>`;
  });
  previewBox.innerHTML = html.replace(/\n/g, "<br>");

  const finalText = fillTemplate(draft.template, values);
  statChars.textContent = finalText.length;
  statWords.textContent =
    finalText.trim() ? finalText.trim().split(/\s+/).length : 0;
  statTokens.textContent = `~${Math.ceil(finalText.length / 4)}`;
}

/* ---------- Copy & history ---------- */
async function copyPrompt() {
  const text = fillTemplate(draft.template, values).trim();
  if (!text) {
    toast("Nothing to copy — write a template first ✏️");
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // fallback for older browsers
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }

  history.unshift({
    title: draft.title || "Untitled",
    template: draft.template,
    values: { ...values },
    at: Date.now(),
  });
  history = history.slice(0, MAX_HISTORY);
  saveJSON("promptforge.history", history);
  renderHistory();

  toast("Copied to clipboard ✓");
}

function renderHistory() {
  historyList.innerHTML = "";
  historyEmpty.hidden = history.length > 0;

  for (const item of history) {
    const li = document.createElement("li");
    li.className = "history-item";
    li.title = "Click to restore";

    const name = document.createElement("span");
    name.className = "history-name";
    name.textContent = item.title;

    const time = document.createElement("span");
    time.className = "history-time";
    time.textContent = timeAgo(item.at);

    li.append(name, time);
    li.addEventListener("click", () => {
      values = { ...item.values };
      loadIntoEditor({ title: item.title, template: item.template });
      toast("Restored from history ↩️");
    });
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

  const entry = {
    id: editingId ?? uid(),
    icon: "⭐",
    title: draft.title.trim() || "Untitled prompt",
    tags: [],
    favorite: false,
    template,
  };

  const existing = library.find((p) => p.id === entry.id);
  if (existing) {
    Object.assign(existing, entry);
    toast("Prompt updated ✓");
  } else {
    library.unshift(entry);
    editingId = entry.id;
    toast("Saved to library 💾");
  }

  saveJSON("promptforge.library", library);
  dirty = false;
  persistDraft();
  renderLibrary();
}

function toggleFavorite(id) {
  const p = library.find((x) => x.id === id);
  if (!p) return;
  p.favorite = !p.favorite;
  saveJSON("promptforge.library", library);
  renderLibrary();
}

function deletePrompt(id) {
  if (!confirm("Delete this prompt from your library?")) return;
  library = library.filter((x) => x.id !== id);
  if (editingId === id) editingId = null;
  saveJSON("promptforge.library", library);
  renderLibrary();
  persistDraft();
  toast("Deleted 🗑️");
}

function newPrompt() {
  if (!confirmDiscard()) return;
  editingId = null;
  values = {};
  loadIntoEditor({ title: "", template: "" });
  titleInput.focus();
}

function matchesSearch(p) {
  if (!searchQuery) return true;
  const q = searchQuery.toLowerCase();
  return (
    p.title.toLowerCase().includes(q) ||
    p.template.toLowerCase().includes(q) ||
    (p.tags ?? []).some((t) => t.toLowerCase().includes(q))
  );
}

function makeListItem({ id, icon, title, tags, favorite }, isMine) {
  const li = document.createElement("li");
  li.className = "lib-item" + (id === editingId ? " active" : "");
  li.title = "Click to open in editor";

  const ic = document.createElement("span");
  ic.className = "lib-icon";
  ic.textContent = icon || "📄";

  const name = document.createElement("span");
  name.className = "lib-name";
  name.textContent = title;

  li.append(ic, name);

  if (isMine) {
    const fav = document.createElement("button");
    fav.className = "lib-fav" + (favorite ? " faved" : "");
    fav.textContent = favorite ? "★" : "☆";
    fav.title = favorite ? "Remove from favorites" : "Add to favorites";
    fav.setAttribute("aria-label", `Toggle favorite for ${title}`);
    fav.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFavorite(id);
    });
    li.appendChild(fav);

    const del = document.createElement("button");
    del.className = "lib-delete";
    del.textContent = "✕";
    del.title = "Delete prompt";
    del.setAttribute("aria-label", `Delete ${title}`);
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      deletePrompt(id);
    });
    li.appendChild(del);
  }

  li.addEventListener("click", () => {
    const p = isMine ? library.find((x) => x.id === id) : BUILT_INS.find((x) => x.id === id);
    if (!p) return;
    if (!confirmDiscard()) return;
    values = {};
    if (isMine) {
      loadIntoEditor(p);
      toast("Loaded from library 📂");
    } else {
      // built-ins open as a fresh draft; saving creates a new library entry
      loadIntoEditor({ title: p.title, template: p.template });
      toast("Template loaded — fill the variables ✏️");
    }
  });

  return li;
}

function renderLibrary() {
  const sorted = [...library].sort(
    (a, b) => Number(b.favorite) - Number(a.favorite)
  );

  builtinList.innerHTML = "";
  myList.innerHTML = "";

  for (const p of BUILT_INS.filter(matchesSearch)) {
    builtinList.appendChild(makeListItem(p, false));
  }

  const mine = sorted.filter(matchesSearch);
  for (const p of mine) {
    myList.appendChild(makeListItem(p, true));
  }

  myCount.textContent = library.length ? String(library.length) : "";

  if (!mine.length) {
    const empty = document.createElement("p");
    empty.className = "vars-empty";
    empty.textContent = searchQuery
      ? "No matches in your prompts."
      : "Save your first prompt and it will appear here.";
    myList.appendChild(empty);
  }
}

/* ---------- Import / export ---------- */
function exportLibrary() {
  const blob = new Blob([JSON.stringify(library, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.download = "promptforge-library.json";
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("Library exported 📤");
}

function importLibrary(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data)) throw new Error("bad format");

      let added = 0;
      for (const p of data) {
        if (typeof p.template !== "string" || !p.template.trim()) continue;
        if (typeof p.title !== "string" || !p.title.trim()) continue;
        const clean = {
          id: uid(), // always fresh ids to avoid collisions
          icon: p.icon || "⭐",
          title: p.title.slice(0, 80),
          tags: Array.isArray(p.tags) ? p.tags.slice(0, 6) : [],
          favorite: Boolean(p.favorite),
          template: p.template,
        };
        library.unshift(clean);
        added += 1;
      }

      saveJSON("promptforge.library", library);
      renderLibrary();
      toast(`Imported ${added} prompt${added === 1 ? "" : "s"} ✓`);
    } catch {
      toast("Invalid library file ⚠️");
    }
  };
  reader.readAsText(file);
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
  localStorage.setItem("promptforge.theme", theme);
}

function toggleTheme() {
  const next =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
}

/* ---------- Events ---------- */
titleInput.addEventListener("input", onEditorInput);
templateText.addEventListener("input", onEditorInput);

$("save-btn").addEventListener("click", saveToLibrary);
$("copy-btn").addEventListener("click", copyPrompt);
$("new-prompt-btn").addEventListener("click", newPrompt);
$("export-btn").addEventListener("click", exportLibrary);

$("txt-btn").addEventListener("click", () => {
  const text = fillTemplate(draft.template, values).trim();
  if (!text) {
    toast("Nothing to export ✏️");
    return;
  }
  const blob = new Blob([text], { type: "text/plain" });
  const a = document.createElement("a");
  const safeTitle = (draft.title || "prompt").replace(/[^\w\-]+/g, "-").toLowerCase();
  a.download = `${safeTitle}.txt`;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("Prompt exported as .txt ⬇");
});

$("import-btn").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (file) importLibrary(file);
  e.target.value = "";
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim();
  renderLibrary();
});

themeToggle.addEventListener("click", toggleTheme);

document.addEventListener("keydown", (e) => {
  // Ctrl+Enter copies — deliberately works even while typing in the editor
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    copyPrompt();
  }
});

/* ---------- Boot ---------- */
function init() {
  library = loadJSON("promptforge.library", []);
  history = loadJSON("promptforge.history", []);

  const saved = loadJSON("promptforge.draft", null);
  if (saved && saved.template) {
    editingId = saved.editingId ?? null;
    draft.title = saved.title || "";
    draft.template = saved.template;
    values = saved.values || {};
    titleInput.value = draft.title;
    templateText.value = draft.template;
  } else {
    loadIntoEditor(BUILT_INS[0]); // start with the first template as a demo
  }

  applyTheme(localStorage.getItem("promptforge.theme") ?? "dark");
  renderVars();
  renderPreview();
  renderLibrary();
  renderHistory();
}

init();
