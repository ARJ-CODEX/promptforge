/* ============================================================
   PromptForge — Prompt engineering workbench logic
   Vanilla JavaScript. No dependencies. Offline after first load.
   ============================================================ */

"use strict";

const Core = window.PromptForgeCore;

/* ---------- Built-in starter templates ---------- */
const BUILT_INS = [
  { id: "bi-code-review", icon: "💻", title: "Code Reviewer", tags: ["coding"], template: "Act as a senior {{language}} developer.\nReview the following code and give me:\n1. Bugs and edge cases\n2. Performance issues\n3. Readability improvements\n4. Best-practice suggestions\n\nCode:\n```\n{{code}}\n```" },
  { id: "bi-blog-post", icon: "✍️", title: "Blog Post Writer", tags: ["writing"], template: "You are an expert {{niche}} blogger.\nWrite a {{word_count:800}}-word blog post titled \"{{title}}\".\nStart with an engaging hook, use clear headings, and end with a strong conclusion.\nTone: {{tone:clear|formal|playful|technical}}. Audience: {{audience}}." },
  { id: "bi-email", icon: "📧", title: "Email Composer", tags: ["writing"], template: "Write a professional {{email_type:follow-up|introduction|apology|request}} email to {{recipient}}.\nGoal: {{goal}}\nTone: {{tone:polite}}. Keep it under {{length:150}} words. End with a clear call to action." },
  { id: "bi-explainer", icon: "🎓", title: "Concept Explainer", tags: ["learning"], template: "Explain {{concept}} to a {{audience:beginner}}.\nStart with a simple analogy, then go deeper with the key details.\nEnd with 3 quick review questions I can test myself with." },
  { id: "bi-image-prompt", icon: "🖼️", title: "AI Image Prompt", tags: ["ai-art"], template: "Create a detailed image-generation prompt for: {{subject}}\nStyle: {{style:photorealistic|illustration|cinematic|minimal}}\nInclude composition, lighting, color palette, and mood.\nReturn only the final prompt, ready to paste into an image AI tool." },
  { id: "bi-translator", icon: "🌍", title: "Translator & Polisher", tags: ["writing"], template: "Translate the following text into {{language}}, keeping the original tone and meaning.\nThen rewrite a second version with improved clarity and flow.\n\nText:\n{{text}}" },
  { id: "bi-debug", icon: "🐛", title: "Bug Debugger", tags: ["coding"], template: "You are debugging a {{language}} program.\nError message:\n{{error}}\n\nRelevant code:\n```\n{{code}}\n```\n\nExplain the most likely root cause first, then give the smallest safe fix and a test that proves it." },
  { id: "bi-summary", icon: "🧾", title: "Text Summarizer", tags: ["writing", "learning"], template: "Summarize the following text for a {{audience:busy reader}}.\nGive: 1) a one-sentence summary, 2) the {{points:5}} most important points, 3) any decisions or deadlines.\n\nText:\n{{text}}" },
];

const MAX_HISTORY = Core.LIMITS.historyEntries;
const MULTILINE_VARIABLE = /(code|text|content|description|details|notes|context|input|message|article|document|error)/i;

/* ---------- State ---------- */
let library = [];
let editingId = null;
let values = Object.create(null);
let history = [];
let searchQuery = "";
let sortMode = "favorites";
let favoritesOnly = false;
let tagFilter = "";
let dirty = false;
let persistFailed = false;
let suppressDraftPersist = false;
let internalHistoryDepth = 0;
const draft = { title: "", template: "", tags: [], icon: "" };

/* ---------- DOM handles ---------- */
const $ = (id) => document.getElementById(id);
const builtinList = $("builtin-list");
const myList = $("my-list");
const myCount = $("my-count");
const searchInput = $("search-input");
const sortSelect = $("sort-select");
const favoritesToggle = $("favorites-toggle");
const activeFilter = $("active-filter");
const activeFilterTag = $("active-filter-tag");
const resultStatus = $("result-status");
const titleInput = $("prompt-title");
const iconInput = $("prompt-icon");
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
const toastText = $("toast-text");
const toastAction = $("toast-action");
const menuToggle = $("menu-toggle");
const appMenu = $("app-menu");

/* ---------- Toast (with optional one-shot action such as Undo) ---------- */
let toastTimer = null;
let toastActionHandler = null;
function hideToast() {
  clearTimeout(toastTimer);
  toastTimer = null;
  toastActionHandler = null;
  toastEl.classList.remove("show");
  toastEl.hidden = true;
  toastAction.hidden = true;
}
function toast(msg, action) {
  toastText.textContent = msg;
  toastActionHandler = action && typeof action.handler === "function" ? action.handler : null;
  toastAction.hidden = !toastActionHandler;
  if (toastActionHandler) toastAction.textContent = action.label || "Undo";
  toastEl.hidden = false;
  // Force a frame so the entrance transition runs from the hidden state.
  requestAnimationFrame(() => toastEl.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, toastActionHandler ? 8000 : 2800);
}
toastAction.addEventListener("click", () => {
  const handler = toastActionHandler;
  hideToast();
  if (handler) handler();
});

/* ---------- Storage ---------- */
let storageWarningShown = false;
const storage = Core.createSafeStorage(
  window.localStorage,
  () => {
    if (!storageWarningShown) {
      storageWarningShown = true;
      toast("Local storage is unavailable or full. Export your library to keep a backup ⚠️");
    }
  },
  () => {
    // A later success re-arms the warning so new failures are not silent.
    storageWarningShown = false;
  }
);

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
    icon: draft.icon,
    values: { ...values },
    dirty,
  };
}

function pushEditorHistory() {
  try {
    window.history.pushState({ promptForgeEditor: snapshotEditor() }, "", "#editor-panel");
    internalHistoryDepth += 1;
  } catch {
    // History integration is progressive enhancement (for example, file://).
  }
}

function focusPanel(id) {
  const panel = $(id);
  if (!panel) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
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
  // Only step back through entries this app pushed; never leave the app
  // for whatever page happened to precede it in the browser history.
  if (internalHistoryDepth > 0) window.history.back();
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
  if (suppressDraftPersist) return true;
  const ok = saveJSON("promptforge.draft", {
    editingId,
    title: draft.title,
    template: draft.template,
    tags: draft.tags,
    icon: draft.icon,
    values,
    dirty,
  });
  persistFailed = !ok;
  return ok;
}

let previewFrame = 0;
let persistTimer = 0;
function schedulePersistDraft() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = 0;
    persistDraft();
  }, 180);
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
  draft.icon = typeof prompt.icon === "string" ? prompt.icon : "";
  values = Core.sanitizeValues(opts.values || {});
  titleInput.value = draft.title;
  iconInput.value = draft.icon;
  tagsInput.value = Core.formatTags(draft.tags);
  templateText.value = draft.template;
  dirty = Boolean(opts.dirty);
  renderVars();
  schedulePreview();
  persistDraft();
  renderLibrary();
}

function onEditorInput() {
  suppressDraftPersist = false;
  draft.title = titleInput.value;
  draft.template = templateText.value;
  draft.tags = Core.parseTags(tagsInput.value);
  draft.icon = iconInput.value.trim();
  dirty = true;
  renderVars();
  schedulePreview();
  schedulePersistDraft();
}

function renderVars() {
  const variables = Core.parseVariables(draft.template);
  const existing = new Map(
    [...varsForm.querySelectorAll("[data-variable]")].map((field) => [field.dataset.variable, field])
  );
  const wanted = new Set(variables.map((variable) => variable.name));

  for (const [name, field] of existing) {
    if (!wanted.has(name)) field.remove();
  }

  let empty = varsForm.querySelector(".vars-empty");
  if (!variables.length) {
    if (!empty) {
      empty = document.createElement("p");
      empty.className = "vars-empty";
      empty.textContent = "No variables yet — add some like {{topic}} to your template and they will show up here.";
      varsForm.appendChild(empty);
    }
    return;
  }
  if (empty) empty.remove();

  variables.forEach((variable, index) => {
    const { name } = variable;
    const kind = variable.choices.length ? "select" : MULTILINE_VARIABLE.test(name) ? "textarea" : "input";
    let field = existing.get(name);
    // Rebuild only when the field kind changes (for example the user just
    // turned {{tone}} into {{tone:a|b}} while typing the template).
    if (field && field.dataset.kind !== kind) {
      field.remove();
      field = null;
    }
    if (!field) {
      field = document.createElement("div");
      field.className = "var-field";
      field.dataset.variable = name;
      field.dataset.kind = kind;

      const label = document.createElement("label");
      label.textContent = `{{${name}}}`;

      const input = document.createElement(kind);
      if (kind === "textarea") input.rows = 3;
      else if (kind === "input") input.type = "text";
      input.addEventListener("input", () => {
        suppressDraftPersist = false;
        values[name] = input.value;
        dirty = true;
        schedulePreview();
        schedulePersistDraft();
      });
      input.addEventListener("change", () => {
        suppressDraftPersist = false;
        values[name] = input.value;
        dirty = true;
        schedulePreview();
        schedulePersistDraft();
      });

      field.append(label, input);
    }

    const label = field.querySelector("label");
    const input = field.querySelector("input, textarea, select");
    const id = `var-${index}`;
    label.htmlFor = id;
    input.id = id;

    if (kind === "select") {
      const signature = variable.choices.join("\u0000");
      if (input.dataset.signature !== signature) {
        input.dataset.signature = signature;
        input.innerHTML = "";
        for (const choice of variable.choices) {
          const option = document.createElement("option");
          option.value = choice;
          option.textContent = choice;
          input.appendChild(option);
        }
      }
      const current = values[name] ?? "";
      input.value = variable.choices.includes(current) ? current : variable.choices[0];
    } else {
      input.placeholder = variable.defaultValue
        ? `Default: ${variable.defaultValue}`
        : `Value for ${name}`;
      if (document.activeElement !== input && input.value !== (values[name] ?? "")) {
        input.value = values[name] ?? "";
      }
    }

    const currentAtIndex = varsForm.children[index];
    if (currentAtIndex !== field) varsForm.insertBefore(field, currentAtIndex || null);
  });
}

function renderPreview() {
  if (!draft.template) {
    previewBox.innerHTML = "";
    const placeholder = document.createElement("span");
    placeholder.className = "preview-placeholder";
    placeholder.textContent = "Your filled prompt will appear here as you type.";
    previewBox.appendChild(placeholder);
  } else {
    const specs = new Map(Core.parseVariables(draft.template).map((v) => [v.name, v]));
    const escaped = Core.escapeHtml(draft.template);
    // The preview box uses white-space: pre-wrap, so newlines must stay as
    // text; adding <br> as well would double every line break.
    previewBox.innerHTML = escaped.replace(Core.VAR_RE, (whole, rawName) => {
      const variable = specs.get(rawName.trim());
      const value = values[rawName.trim()] ?? "";
      const shown = String(value).trim() && (!variable || !variable.choices.length || variable.choices.includes(value))
        ? value
        : variable
          ? variable.choices[0] || variable.defaultValue
          : "";
      if (!String(shown).trim()) return `<span class="empty">${Core.escapeHtml(whole)}</span>`;
      return `<span class="filled">${Core.escapeHtml(shown)}</span>`;
    });
  }

  const stats = Core.textStats(Core.fillTemplate(draft.template, values));
  statChars.textContent = stats.chars.toLocaleString("en-US");
  statWords.textContent = stats.words.toLocaleString("en-US");
  statTokens.textContent = `~${stats.tokens.toLocaleString("en-US")}`;
}

/* ---------- Copy & history ---------- */
function fallbackCopy(text) {
  const previouslyFocused = document.activeElement;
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
  if (previouslyFocused && typeof previouslyFocused.focus === "function") previouslyFocused.focus();
  return ok;
}

function currentVariableValues() {
  const picked = Object.create(null);
  for (const variable of Core.parseVariables(draft.template)) {
    if (typeof values[variable.name] === "string" && values[variable.name]) {
      picked[variable.name] = values[variable.name];
    }
  }
  return picked;
}

async function copyPrompt() {
  // Copy the exact filled text: leading/trailing whitespace and indentation
  // can be intentional in code and structured prompts.
  const text = Core.fillTemplate(draft.template, values);
  if (!text.trim()) {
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
    tags: [...draft.tags],
    icon: draft.icon || "⭐",
    editingId,
    values: currentVariableValues(),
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
      const stillSaved = item.editingId && library.some((prompt) => prompt.id === item.editingId);
      loadIntoEditor(
        {
          id: stillSaved ? item.editingId : null,
          title: item.title,
          template: item.template,
          tags: item.tags,
          icon: item.icon,
        },
        { keepId: Boolean(stillSaved), values: item.values }
      );
      focusPanel("editor-panel");
      toast("Restored from history ↩️");
    });

    li.appendChild(open);
    historyList.appendChild(li);
  }
}

/* ---------- Library ---------- */
function saveToLibrary() {
  draft.tags = Core.parseTags(tagsInput.value);
  draft.icon = iconInput.value.trim();
  const check = Core.validatePromptInput({ title: draft.title, template: draft.template });
  if (!check.ok) {
    toast(`${check.error} ⚠️`);
    return;
  }

  const existing = library.find((prompt) => prompt.id === editingId);
  if (!existing && library.length >= Core.LIMITS.libraryEntries) {
    toast(`Library is full (maximum ${Core.LIMITS.libraryEntries.toLocaleString("en-US")} prompts). Export a backup and delete some prompts ⚠️`);
    return;
  }

  const now = Date.now();
  const entry = {
    id: existing ? existing.id : uid(),
    icon: draft.icon || (existing ? existing.icon : "⭐"),
    title: Core.sliceChars(draft.title.trim(), Core.LIMITS.titleChars) || "Untitled prompt",
    tags: draft.tags,
    favorite: existing ? existing.favorite : false,
    // Preserve the template exactly as written; trimming here would make
    // the saved copy differ silently from what the editor still shows.
    template: draft.template,
    createdAt: existing ? existing.createdAt || now : now,
    updatedAt: now,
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

function duplicateCurrent() {
  const check = Core.validatePromptInput({ title: draft.title, template: draft.template });
  if (!check.ok) {
    toast(`${check.error} ⚠️`);
    return;
  }
  if (library.length >= Core.LIMITS.libraryEntries) {
    toast("Library is full — export a backup and delete some prompts ⚠️");
    return;
  }
  const source = {
    title: draft.title.trim() || "Untitled prompt",
    template: draft.template,
    tags: Core.parseTags(tagsInput.value),
    icon: iconInput.value.trim() || "⭐",
    favorite: false,
  };
  const copy = Core.duplicatePrompt(source, uid, Date.now());
  if (!copy) {
    toast("Duplicate could not be created ⚠️");
    return;
  }
  const nextLibrary = [copy, ...library];
  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Duplicate could not be saved ⚠️");
    return;
  }
  library = nextLibrary;
  renderLibrary();
  toast(`Duplicated as “${copy.title}” ⧉`);
}

function duplicatePromptById(id) {
  const prompt = library.find((item) => item.id === id);
  if (!prompt) return;
  if (library.length >= Core.LIMITS.libraryEntries) {
    toast("Library is full — export a backup and delete some prompts ⚠️");
    return;
  }
  const copy = Core.duplicatePrompt(prompt, uid, Date.now());
  if (!copy) return;
  const nextLibrary = [copy, ...library];
  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Duplicate could not be saved ⚠️");
    return;
  }
  library = nextLibrary;
  renderLibrary({ focusId: copy.id, focusKind: "open" });
  toast(`Duplicated as “${copy.title}” ⧉`);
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
  // Rebuilding the list would drop keyboard focus to <body>; restore it.
  renderLibrary({ focusId: id, focusKind: "fav" });
}

function deletePrompt(id) {
  const index = library.findIndex((item) => item.id === id);
  const prompt = library[index];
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
  toast(`Deleted “${prompt.title}” 🗑️`, {
    label: "Undo",
    handler: () => {
      const restored = [...library];
      restored.splice(Math.min(index, restored.length), 0, prompt);
      if (!saveJSON("promptforge.library", restored)) {
        toast("Undo could not be saved ⚠️");
        return;
      }
      library = restored;
      renderLibrary({ focusId: prompt.id, focusKind: "open" });
      toast("Delete undone ✓");
    },
  });
}

function newPrompt() {
  if (!confirmDiscard()) return;
  pushEditorHistory();
  loadIntoEditor({ title: "", template: "", tags: [], icon: "" }, { values: {} });
  focusPanel("editor-panel");
  titleInput.focus();
}

function makeListItem(prompt, isMine) {
  const li = document.createElement("li");
  li.className = "lib-item" + (prompt.id === editingId ? " active" : "");

  const open = document.createElement("button");
  open.type = "button";
  open.className = "lib-open";
  open.dataset.focusKind = "open";
  open.dataset.promptId = prompt.id;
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
      chip.className = "tag-chip" + (tagFilter && tag.toLowerCase() === tagFilter.toLowerCase() ? " tag-chip-active" : "");
      chip.textContent = tag;
      chip.title = `Filter by tag “${tag}”`;
      chip.addEventListener("click", (event) => {
        event.stopPropagation();
        setTagFilter(tagFilter.toLowerCase() === tag.toLowerCase() ? "" : tag);
      });
      tagLine.appendChild(chip);
    }
    text.appendChild(tagLine);
  }

  open.append(icon, text);
  open.addEventListener("click", () => {
    if (!confirmDiscard()) return;
    pushEditorHistory();
    if (isMine) {
      loadIntoEditor(prompt, { keepId: true, values: {} });
      toast("Loaded from library 📂");
    } else {
      loadIntoEditor(
        { title: prompt.title, template: prompt.template, tags: prompt.tags, icon: prompt.icon },
        { values: {} }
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
    fav.dataset.focusKind = "fav";
    fav.dataset.promptId = prompt.id;
    fav.textContent = prompt.favorite ? "★" : "☆";
    fav.title = prompt.favorite ? "Remove from favorites" : "Add to favorites";
    fav.setAttribute("aria-label", `${prompt.favorite ? "Remove" : "Add"} ${prompt.title} ${prompt.favorite ? "from" : "to"} favorites`);
    fav.setAttribute("aria-pressed", String(Boolean(prompt.favorite)));
    fav.addEventListener("click", () => toggleFavorite(prompt.id));

    const dup = document.createElement("button");
    dup.type = "button";
    dup.className = "lib-dup";
    dup.dataset.focusKind = "dup";
    dup.dataset.promptId = prompt.id;
    dup.textContent = "⧉";
    dup.title = "Duplicate prompt";
    dup.setAttribute("aria-label", `Duplicate ${prompt.title}`);
    dup.addEventListener("click", () => duplicatePromptById(prompt.id));

    const del = document.createElement("button");
    del.type = "button";
    del.className = "lib-delete";
    del.dataset.focusKind = "delete";
    del.dataset.promptId = prompt.id;
    del.textContent = "✕";
    del.title = "Delete prompt";
    del.setAttribute("aria-label", `Delete ${prompt.title}`);
    del.addEventListener("click", () => deletePrompt(prompt.id));

    li.append(fav, dup, del);
  }

  return li;
}

function setTagFilter(tag) {
  tagFilter = tag || "";
  activeFilter.hidden = !tagFilter;
  activeFilterTag.textContent = tagFilter;
  renderLibrary();
  if (tagFilter) toast(`Filtering by tag “${tagFilter}”`);
}

function renderLibrary(options) {
  const opts = options || {};
  const cap = Core.LIMITS.renderEntries;

  const builtins = favoritesOnly
    ? []
    : Core.searchPrompts(BUILT_INS, searchQuery, { tag: tagFilter });
  const mineAll = Core.sortPrompts(
    Core.searchPrompts(library, searchQuery, { favoritesOnly, tag: tagFilter }),
    sortMode
  );
  // Rendering thousands of rows (each with buttons and animation) makes
  // search typing jank; show the best matches and say how to narrow down.
  const mine = mineAll.slice(0, cap);

  builtinList.innerHTML = "";
  myList.innerHTML = "";
  const builtinFragment = document.createDocumentFragment();
  for (const prompt of builtins.slice(0, cap)) builtinFragment.appendChild(makeListItem(prompt, false));
  builtinList.appendChild(builtinFragment);

  const myFragment = document.createDocumentFragment();
  for (const prompt of mine) myFragment.appendChild(makeListItem(prompt, true));
  myList.appendChild(myFragment);

  myCount.textContent = library.length ? String(library.length) : "";

  if (!mine.length) {
    const empty = document.createElement("li");
    empty.className = "vars-empty";
    empty.textContent = searchQuery || tagFilter || favoritesOnly
      ? "No matches in your prompts."
      : "Save your first prompt and it will appear here.";
    myList.appendChild(empty);
  } else if (mineAll.length > mine.length) {
    const note = document.createElement("li");
    note.className = "vars-empty render-note";
    note.textContent = `Showing ${mine.length} of ${mineAll.length} matches — refine your search to see the rest.`;
    myList.appendChild(note);
  }

  const filtering = Boolean(searchQuery || tagFilter || favoritesOnly);
  resultStatus.textContent = filtering
    ? `${mineAll.length} of your prompts match${favoritesOnly ? " (favorites only)" : ""}${tagFilter ? ` with tag “${tagFilter}”` : ""}.`
    : "";

  if (opts.focusId) {
    const target = myList.querySelector(
      `[data-prompt-id="${CSS.escape(opts.focusId)}"][data-focus-kind="${opts.focusKind || "open"}"]`
    );
    if (target) target.focus();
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
  if (!library.length) {
    toast("Your library is empty — save a prompt first 📚");
    return;
  }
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
  // Cancel pending timers first so a debounced draft save cannot recreate
  // data after deletion, and suppress draft persistence until new input.
  clearTimeout(persistTimer);
  persistTimer = 0;
  suppressDraftPersist = true;
  const keys = [
    "promptforge.library",
    "promptforge.history",
    "promptforge.draft",
    "promptforge.theme",
    "promptforge.library.corrupt-backup",
    "promptforge.history.corrupt-backup",
    "promptforge.draft.corrupt-backup",
  ];
  const results = keys.map((key) => storage.remove(key));
  library = [];
  history = [];
  searchQuery = "";
  searchInput.value = "";
  tagFilter = "";
  activeFilter.hidden = true;
  favoritesOnly = false;
  favoritesToggle.setAttribute("aria-pressed", "false");
  favoritesToggle.classList.remove("filter-on");
  loadIntoEditor({ title: "", template: "", tags: [], icon: "" }, { values: {} });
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
iconInput.addEventListener("input", onEditorInput);
tagsInput.addEventListener("input", onEditorInput);
templateText.addEventListener("input", onEditorInput);
$("save-btn").addEventListener("click", saveToLibrary);
$("duplicate-btn").addEventListener("click", duplicateCurrent);
$("copy-btn").addEventListener("click", copyPrompt);
$("new-prompt-btn").addEventListener("click", newPrompt);
$("export-btn").addEventListener("click", exportLibrary);
$("clear-history-btn").addEventListener("click", clearHistory);
$("delete-data-btn").addEventListener("click", deleteAllData);
$("clear-filter-btn").addEventListener("click", () => setTagFilter(""));

sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value;
  renderLibrary();
});
favoritesToggle.addEventListener("click", () => {
  favoritesOnly = !favoritesOnly;
  favoritesToggle.setAttribute("aria-pressed", String(favoritesOnly));
  favoritesToggle.classList.toggle("filter-on", favoritesOnly);
  renderLibrary();
});

$("txt-btn").addEventListener("click", () => {
  const text = Core.fillTemplate(draft.template, values);
  if (!text.trim()) {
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
$("menu-guide").addEventListener("click", () => {
  setMenuOpen(false);
  const guideButton = document.querySelector(".arj-guide-button");
  if (guideButton) guideButton.click();
});
appMenu.querySelectorAll("[data-nav-target]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setMenuOpen(false);
    focusPanel(link.dataset.navTarget);
    try {
      window.history.pushState({ promptForgePanel: link.dataset.navTarget }, "", `#${link.dataset.navTarget}`);
      internalHistoryDepth += 1;
    } catch { /* progressive enhancement */ }
  });
});
appMenu.addEventListener("focusout", (event) => {
  if (!appMenu.hidden && !appMenu.contains(event.relatedTarget) && event.relatedTarget !== menuToggle) {
    setMenuOpen(false);
  }
});
document.querySelectorAll("[data-back-to]").forEach((button) => {
  button.addEventListener("click", () => focusPanel(button.dataset.backTo));
});
$("editor-back-btn").addEventListener("click", goBack);
document.querySelector(".brand").addEventListener("click", (event) => {
  // The brand is a home affordance, not a reload: reloading would discard
  // focus and re-run boot for no benefit. Draft data is already persisted.
  event.preventDefault();
  focusPanel("editor-panel");
});

document.addEventListener("click", (event) => {
  if (!appMenu.hidden && !appMenu.contains(event.target) && !menuToggle.contains(event.target)) {
    setMenuOpen(false);
  }
});

document.addEventListener("keydown", (event) => {
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.key === "Enter") {
    event.preventDefault();
    copyPrompt();
    return;
  }
  if (mod && event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveToLibrary();
    return;
  }
  if (mod && event.key.toLowerCase() === "k") {
    event.preventDefault();
    focusPanel("library-panel");
    searchInput.focus();
    searchInput.select();
    return;
  }
  if (event.key === "Escape" && !appMenu.hidden) {
    event.preventDefault();
    setMenuOpen(false, true);
  }
});

window.addEventListener("popstate", (event) => {
  internalHistoryDepth = Math.max(0, internalHistoryDepth - 1);
  const state = event.state;
  if (state && state.promptForgeEditor) {
    if (!confirmDiscard()) {
      // The user chose to keep the current draft: restore the history
      // entry we just left so Back remains available and consistent.
      try {
        window.history.pushState(state, "", "#editor-panel");
        internalHistoryDepth += 1;
      } catch { /* ignore */ }
      return;
    }
    const snapshot = Core.validateDraft(
      { ...state.promptForgeEditor, tags: state.promptForgeEditor.tags },
      library
    );
    if (snapshot) {
      loadIntoEditor(
        {
          id: snapshot.editingId,
          title: snapshot.title,
          template: snapshot.template,
          tags: snapshot.tags,
          icon: snapshot.icon,
        },
        { keepId: true, values: snapshot.values, dirty: snapshot.dirty }
      );
      focusPanel("editor-panel");
      return;
    }
  }
  if (state && state.promptForgePanel) focusPanel(state.promptForgePanel);
});

window.addEventListener("beforeunload", (event) => {
  clearTimeout(persistTimer);
  persistTimer = 0;
  persistDraft();
  // The draft is autosaved, so only warn when that save actually failed
  // (for example storage quota) and closing would really lose work.
  if (dirty && persistFailed && hasUnsavedWork()) {
    event.preventDefault();
    event.returnValue = "";
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") persistDraft();
});

/* ---------- Boot ---------- */
function init() {
  library = Core.validateLibrary(storage.load("promptforge.library", []), uid);
  history = Core.validateHistory(storage.load("promptforge.history", []));
  const saved = Core.validateDraft(storage.load("promptforge.draft", null), library);

  if (saved) {
    loadIntoEditor(
      {
        id: saved.editingId,
        title: saved.title,
        template: saved.template,
        tags: saved.tags,
        icon: saved.icon,
      },
      { keepId: true, values: saved.values, dirty: saved.dirty }
    );
  } else {
    const first = BUILT_INS[0];
    loadIntoEditor(
      { title: first.title, template: first.template, tags: first.tags, icon: first.icon },
      { values: {} }
    );
  }

  applyTheme(storage.loadText("promptforge.theme", "dark"), false);
  renderLibrary();
  renderHistory();
  schedulePreview();

  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").then((registration) => {
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              toast("A PromptForge update is ready — reload to use it 🔄");
            }
          });
        });
      }).catch(() => {
        // Offline support is progressive enhancement; the app remains usable.
      });
    });
  }
}

init();
