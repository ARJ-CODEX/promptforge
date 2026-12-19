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
let externalDraftConflict = false;
let pendingOtherDraft = null;
let dataEpoch = null;
let deletedElsewhere = false;
const corruptExternalKeys = new Set();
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
const firstRun = $("first-run");
const versionList = $("version-list");
const versionCount = $("version-count");
const versionNote = $("version-note");
const diffView = $("diff-view");
const diffHeading = $("diff-heading");
const diffSummary = $("diff-summary");
const diffLinesEl = $("diff-lines");
let comparedVersionId = null;
let comparedVersion = null;
let diffExitTimer = 0;
let diffRefreshTimer = 0;
let entitlement = { ...Core.FREE_ENTITLEMENT, features: [] };
const proStatusPill = $("pro-status-pill");
const proEntitlementStatus = $("pro-entitlement-status");
const licenseKeyInput = $("license-key-input");
const licenseKeyResult = $("license-key-result");
const licenseRemoveBtn = $("license-remove-btn");
const srAnnouncer = $("sr-announcer");
const syncBannersEl = $("sync-banners");
const draftStatusEl = $("draft-status");
const recoveryPanel = $("recovery-panel");
const recoveryList = $("recovery-list");
const menuToggle = $("menu-toggle");
const appMenu = $("app-menu");

/* ---------- Motion: one reduced-motion source of truth ----------
 * CSS has a single matching @media (prefers-reduced-motion: reduce)
 * block at the end of style.css; JS reads the same query here for
 * scroll behavior, entrance assignment, and exit timing, so the two
 * can never drift apart. Entrance motion is transform/opacity only
 * and is limited to the first ENTER_LIMIT rows of a list, only when
 * the view actually changes (first render, sort/filter change, a
 * different prompt's versions) — never replayed for every row on
 * search typing, favorite toggles, or editor loads. */
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const prefersReducedMotion = () => reducedMotionQuery.matches;
const ENTER_LIMIT = 12;
function markEnter(el, index, animate) {
  if (!animate || index < 0 || index >= ENTER_LIMIT || prefersReducedMotion()) return;
  el.classList.add("enter");
  el.style.animationDelay = `${Math.min(index, ENTER_LIMIT - 1) * 18}ms`;
}
// Exit motion helper: run the CSS exit, then hide. Reduced motion (or
// a missing element) hides immediately; the returned timer lets a
// reopen cancel a pending hide.
function exitThenHide(el, durationMs, hide) {
  if (!el || prefersReducedMotion() || durationMs <= 0) {
    if (el) el.classList.remove("closing");
    hide();
    return 0;
  }
  el.classList.add("closing");
  return setTimeout(() => {
    el.classList.remove("closing");
    hide();
  }, durationMs);
}

/* ---------- Toast (with optional one-shot action such as Undo) ---------- */
let toastTimer = null;
let toastExitTimer = 0;
let toastActionHandler = null;
function hideToast() {
  clearTimeout(toastTimer);
  toastTimer = null;
  toastActionHandler = null;
  toastEl.classList.remove("show");
  // Exit motion: fade/slide out (transform/opacity) before hiding,
  // instead of vanishing. A new toast cancels the pending hide.
  clearTimeout(toastExitTimer);
  toastExitTimer = exitThenHide(toastEl, 260, () => {
    toastEl.hidden = true;
    toastAction.hidden = true;
  });
}
function announce(msg) {
  if (!srAnnouncer) return;
  // Clear first, then set on the next frame: a live region whose text is
  // replaced in the same frame it appears is often never announced, and
  // identical repeated messages must announce again.
  srAnnouncer.textContent = "";
  requestAnimationFrame(() => { srAnnouncer.textContent = msg; });
}
const syncBanners = new Map();
function renderSyncBanners() {
  if (!syncBannersEl) return;
  syncBannersEl.replaceChildren();
  for (const [id, banner] of syncBanners) {
    const box = document.createElement("div");
    box.className = "sync-banner";
    box.dataset.bannerId = id;
    const text = document.createElement("p");
    text.textContent = banner.text;
    box.appendChild(text);
    if (banner.actions && banner.actions.length) {
      const row = document.createElement("div");
      row.className = "sync-banner-actions";
      for (const action of banner.actions) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-ghost btn-tiny";
        btn.textContent = action.label;
        btn.addEventListener("click", action.handler);
        row.appendChild(btn);
      }
      box.appendChild(row);
    }
    syncBannersEl.appendChild(box);
  }
}
function showSyncBanner(id, text, actions) {
  const isNew = !syncBanners.has(id) || syncBanners.get(id).text !== text;
  syncBanners.set(id, { text, actions: actions || [] });
  renderSyncBanners();
  if (isNew) announce(text);
}
function clearSyncBanner(id) {
  if (syncBanners.delete(id)) renderSyncBanners();
}
function updateDraftStatus() {
  if (!draftStatusEl) return;
  let text = "";
  let kind = "";
  if (deletedElsewhere) {
    text = "Autosave paused: data was deleted in another tab. Choose an option in the banner above — nothing here has been overwritten.";
    kind = "warn";
  } else if (externalDraftConflict) {
    text = "Autosave paused: another tab saved a different draft. Choose an option in the banner above so neither draft is lost.";
    kind = "warn";
  } else if (corruptExternalKeys.size) {
    text = "Saving paused for corrupted data from another tab. Choose an option in the banner above.";
    kind = "warn";
  } else if (persistFailed) {
    text = "Draft could not be autosaved (storage full or blocked). Export a backup to keep your work.";
    kind = "warn";
  } else if (typeof storage !== "undefined" && storage && !storage.persistent) {
    text = "Browser storage is blocked: this session only. Export a backup before closing.";
    kind = "warn";
  }
  draftStatusEl.textContent = text;
  if (kind) draftStatusEl.dataset.kind = kind;
  else delete draftStatusEl.dataset.kind;
}
function toast(msg, action) {
  announce(msg);
  clearTimeout(toastExitTimer);
  toastExitTimer = 0;
  toastEl.classList.remove("closing");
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
const corruptDataKeys = [];
const corruptBackupFailedKeys = [];
function browserStorage() {
  try {
    const candidate = window.localStorage;
    candidate.getItem("promptforge.probe");
    return candidate;
  } catch {
    return null; // blocked storage: core falls back to session memory
  }
}
const storage = Core.createSafeStorage(
  browserStorage(),
  (error, key, info) => {
    if (error instanceof SyntaxError) {
      // Corrupt JSON quarantine was attempted by core.js; record whether
      // the backup write actually succeeded so the notice never claims a
      // backup that does not exist. Defer the notice to the end of init()
      // and never describe corruption as "storage full".
      if (key && !corruptDataKeys.includes(key)) corruptDataKeys.push(key);
      if (key && info && !info.quarantined && !corruptBackupFailedKeys.includes(key)) {
        corruptBackupFailedKeys.push(key);
      }
      return;
    }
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

function storedEpoch() {
  return storage.persistent ? storage.loadText("promptforge.dataEpoch", null) : dataEpoch;
}
function hasAnyLocalWork() {
  return Boolean(library.length || history.length || hasUnsavedWork() ||
    draft.title.trim() || draft.template.trim());
}
function enterDeletedElsewhere() {
  if (deletedElsewhere) return;
  deletedElsewhere = true;
  persistFailed = true;
  updateDraftStatus();
  showSyncBanner(
    "deleted-elsewhere",
    "All PromptForge data was deleted in another tab. This tab still shows its copy, but saving is paused so deleted data is not silently brought back. Keep this tab's work to restore it, or discard it to match the deletion.",
    [
      { label: "Keep this tab's work", handler: keepWorkAfterDeleteElsewhere },
      { label: "Discard this tab's work", handler: discardAfterDeleteElsewhere },
    ]
  );
}
function keepWorkAfterDeleteElsewhere() {
  dataEpoch = storedEpoch();
  deletedElsewhere = false;
  clearSyncBanner("deleted-elsewhere");
  const okLibrary = saveJSON("promptforge.library", library);
  const okHistory = saveJSON("promptforge.history", history);
  suppressDraftPersist = false;
  const okDraft = persistDraft();
  updateDraftStatus();
  toast(okLibrary && okHistory && okDraft
    ? "This tab's work was kept and saved again ✓"
    : "Some of this tab's work could not be saved — export a backup ⚠️");
}
function discardAfterDeleteElsewhere() {
  dataEpoch = storedEpoch();
  deletedElsewhere = false;
  clearSyncBanner("deleted-elsewhere");
  reloadFromStorage();
  toast("This tab now matches the other tab ✓");
}
function guardDataWrite(key) {
  if (key === "promptforge.dataEpoch") return true;
  if (deletedElsewhere) { updateDraftStatus(); return false; }
  const epoch = storedEpoch();
  if (epoch !== null && epoch !== dataEpoch) {
    // A stale tab (missed/slept through the storage event) must not
    // resurrect data another tab deleted.
    if (hasAnyLocalWork()) { enterDeletedElsewhere(); return false; }
    dataEpoch = epoch;
  }
  if (corruptExternalKeys.has(key)) { updateDraftStatus(); return false; }
  return true;
}
function saveJSON(key, value) {
  if (!guardDataWrite(key)) return false;
  return storage.save(key, value);
}
function handleCorruptExternal(key, raw) {
  if (raw !== undefined && raw !== null) storage.quarantine(key, String(raw));
  corruptExternalKeys.add(key);
  const names = {
    "promptforge.library": "library",
    "promptforge.history": "recent copies",
    "promptforge.draft": "draft",
    "promptforge.entitlement": "Pro state",
    "promptforge.theme": "theme",
  };
  showSyncBanner(
    `corrupt-${key}`,
    `Saved ${names[key] || key} data from another tab was corrupted or invalid, so it was not adopted and saving that data here is paused instead of overwriting it silently. Reload the stored data, or keep this tab's version.`,
    [
      { label: "Reload stored data", handler: () => {
          corruptExternalKeys.delete(key);
          clearSyncBanner(`corrupt-${key}`);
          reloadFromStorage();
          updateDraftStatus();
        } },
      { label: "Keep this tab's version", handler: () => {
          corruptExternalKeys.delete(key);
          clearSyncBanner(`corrupt-${key}`);
          if (key === "promptforge.library") saveJSON(key, library);
          else if (key === "promptforge.history") saveJSON(key, history);
          else if (key === "promptforge.draft") persistDraft();
          updateDraftStatus();
          toast("This tab's version was kept ✓");
        } },
    ]
  );
  updateDraftStatus();
  refreshRecoveryPanel();
}
function freshLibrary() {
  if (!guardDataWrite("promptforge.library")) return null;
  const raw = storage.load("promptforge.library", []);
  if (!Array.isArray(raw)) { handleCorruptExternal("promptforge.library", JSON.stringify(raw)); return null; }
  // Re-read before every mutation: applying a change to a stale
  // in-memory array would overwrite another tab's newer library.
  return Core.validateLibrary(raw, uid);
}
function freshHistory() {
  if (!guardDataWrite("promptforge.history")) return null;
  const raw = storage.load("promptforge.history", []);
  if (!Array.isArray(raw)) { handleCorruptExternal("promptforge.history", JSON.stringify(raw)); return null; }
  return Core.validateHistory(raw);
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
    // The snapshot belongs on the CURRENT entry (Back returns to it);
    // a fresh entry is pushed for the prompt about to load. Pushing
    // the snapshot itself inverted Back/Forward.
    window.history.replaceState({ promptForgeEditor: snapshotEditor() }, "", "#editor-panel");
    window.history.pushState({ promptForgePanel: "editor-panel" }, "", "#editor-panel");
    internalHistoryDepth += 1;
  } catch {
    // History integration is progressive enhancement (for example, file://).
  }
}

function focusPanel(id) {
  const panel = $(id);
  if (!panel) return;
  panel.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  panel.focus({ preventScroll: true });
}

let menuExitTimer = 0;
const isMenuOpen = () => !appMenu.hidden && !appMenu.classList.contains("closing");
function setMenuOpen(open, returnFocus) {
  clearTimeout(menuExitTimer);
  menuExitTimer = 0;
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
  if (open) {
    appMenu.classList.remove("closing");
    appMenu.hidden = false;
    const first = appMenu.querySelector("a, button");
    if (first) first.focus();
  } else {
    if (returnFocus) menuToggle.focus();
    if (!appMenu.hidden) {
      // Exit motion mirrors menu-in; focus and ARIA update immediately,
      // only the visual hide waits for the short animation.
      menuExitTimer = exitThenHide(appMenu, 170, () => { appMenu.hidden = true; });
    }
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
  if (externalDraftConflict || deletedElsewhere || corruptExternalKeys.has("promptforge.draft")) {
    // Another tab saved a different draft (or deleted/corrupted data).
    // Autosave pauses visibly until the user chooses in the banner;
    // typing alone never resolves the conflict by overwriting.
    persistFailed = true;
    updateDraftStatus();
    return false;
  }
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
  updateDraftStatus();
  return ok;
}

let previewFrame = 0;
let previewTimer = 0;
let persistTimer = 0;
function schedulePersistDraft() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = 0;
    persistDraft();
  }, 180);
}

function schedulePreview() {
  if (previewFrame || previewTimer) return;
  const run = () => {
    previewTimer = 0;
    previewFrame = requestAnimationFrame(() => {
      previewFrame = 0;
      renderPreview();
    });
  };
  // Small templates preview on the next frame. Very large ones are
  // debounced briefly so fast typing does not queue a long preview
  // task per keystroke; the render itself is also capped (core.js).
  if (draft.template.length > 20000) previewTimer = setTimeout(run, 120);
  else run();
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
  // A pending cross-tab draft conflict is NOT resolved by loading a
  // prompt here: the banner stays and autosave stays paused until the
  // user chooses which draft wins. Clearing it would silently discard
  // the other tab's draft.
  comparedVersionId = null;
  comparedVersion = null;
  clearTimeout(diffRefreshTimer);
  if (diffView) { clearTimeout(diffExitTimer); diffView.classList.remove("closing"); diffView.hidden = true; }
  renderVars(true);
  schedulePreview();
  persistDraft();
  renderLibrary();
  renderVersions();
}

function onEditorInput() {
  if (!deletedElsewhere) suppressDraftPersist = false;
  draft.title = titleInput.value;
  draft.template = templateText.value;
  draft.tags = Core.parseTags(tagsInput.value);
  draft.icon = iconInput.value.trim();
  dirty = true;
  renderVars();
  schedulePreview();
  schedulePersistDraft();
  scheduleDiffRefresh();
  updateDraftStatus();
}

let lastVarsTemplate = null;
function renderVars(force) {
  // Title/tag/icon keystrokes do not change the variable form; parsing
  // a possibly 100k template for them was wasted work per keystroke.
  if (!force && draft.template === lastVarsTemplate) return;
  lastVarsTemplate = draft.template;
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
        if (!deletedElsewhere) suppressDraftPersist = false;
        values[name] = input.value;
        dirty = true;
        schedulePreview();
        schedulePersistDraft();
      });
      input.addEventListener("change", () => {
        if (!deletedElsewhere) suppressDraftPersist = false;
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
        input.replaceChildren();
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

let lastPreviewTemplate = null;
let lastPreviewValues = null;
function renderPreview() {
  // Skip identical renders (for example a scheduled frame landing
  // after the same state was already painted).
  const valueKeys = Object.keys(values);
  if (
    draft.template === lastPreviewTemplate &&
    lastPreviewValues &&
    valueKeys.length === Object.keys(lastPreviewValues).length &&
    valueKeys.every((key) => values[key] === lastPreviewValues[key])
  ) return;
  lastPreviewTemplate = draft.template;
  lastPreviewValues = { ...values };

  if (!draft.template) {
    previewBox.textContent = "";
    const placeholder = document.createElement("span");
    placeholder.className = "preview-placeholder";
    placeholder.textContent = "Your filled prompt will appear here as you type.";
    previewBox.appendChild(placeholder);
    statChars.textContent = "0";
    statWords.textContent = "0";
    statTokens.textContent = "~0";
    return;
  }

  // One capped pass builds the highlighted segments; the full filled
  // text still drives exact statistics, and copy/export always use
  // the complete prompt. Segments are DOM text nodes, never
  // innerHTML, so template/value markup can never execute. The box
  // uses white-space: pre-wrap, so newlines stay as text.
  const model = Core.previewModel(draft.template, values, Core.LIMITS.previewChars);
  const fragment = document.createDocumentFragment();
  for (const segment of model.segments) {
    if (segment.kind === "text") {
      fragment.appendChild(document.createTextNode(segment.text));
    } else {
      const span = document.createElement("span");
      span.className = segment.kind;
      span.textContent = segment.text;
      fragment.appendChild(span);
    }
  }
  if (model.truncated) {
    const note = document.createElement("span");
    note.className = "preview-truncated";
    note.textContent =
      `\n\n[Preview truncated at ${Core.LIMITS.previewChars.toLocaleString("en-US")} characters ` +
      "for performance. Copy and Export use the full prompt.]";
    fragment.appendChild(note);
  }
  previewBox.replaceChildren(fragment);

  const stats = Core.textStats(model.filled);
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

let copyInFlight = false;
async function copyPrompt() {
  if (copyInFlight) return;
  copyInFlight = true;
  try { await copyPromptInner(); } finally { copyInFlight = false; }
}
async function copyPromptInner() {
  // Snapshot history fields BEFORE any await: edits during a slow
  // clipboard prompt must not mismatch the copied text.
  const snapshot = {
    title: draft.title || "Untitled", template: draft.template,
    tags: [...draft.tags], icon: draft.icon || "⭐", editingId,
    values: currentVariableValues(),
  };
  // Copy the exact filled text: leading/trailing whitespace and indentation
  // can be intentional in code and structured prompts.
  const filled = Core.fillTemplateDetailed(draft.template, values);
  const text = filled.text;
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

  const fresh = freshHistory();
  if (fresh) history = fresh;
  history.unshift({ ...snapshot, at: Date.now() });
  history = Core.validateHistory(history).slice(0, MAX_HISTORY);
  if (!saveJSON("promptforge.history", history)) {
    toast("Copied, but recent-copy history could not be saved ⚠️");
  } else {
    toast(filled.truncated ? `Copied, truncated at ${Core.LIMITS.filledChars.toLocaleString("en-US")} characters ⚠️` : "Copied to clipboard ✓");
  }
  renderHistory({ animateCount: 1 });
}

function renderHistory(options) {
  const animateCount = options && Number.isFinite(options.animateCount) ? options.animateCount : 0;
  historyList.replaceChildren();
  historyEmpty.hidden = history.length > 0;
  const fragment = document.createDocumentFragment();

  history.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "history-item";
    // Only the requested leading rows enter (first load / a new copy);
    // re-renders never replay the whole list.
    markEnter(li, index, index < animateCount);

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
    fragment.appendChild(li);
  });
  historyList.appendChild(fragment);
}


/* ---------- Prompt version history, compare, and restore ---------- */
function currentSavedPrompt() {
  return editingId ? library.find((prompt) => prompt.id === editingId) || null : null;
}

function formatVersionDate(savedAt) {
  if (!savedAt) return "Imported version";
  try {
    return new Date(savedAt).toLocaleString("en-US", {
      year: "numeric", month: "short", day: "numeric",
      hour: "numeric", minute: "2-digit",
    });
  } catch {
    return "Saved version";
  }
}

let lastVersionsSignature = null;
function renderVersions() {
  if (!versionList) return;
  const prompt = currentSavedPrompt();
  const versions = prompt ? Core.validateVersions(prompt.versions, uid, prompt) : [];
  // Rebuilding identical version rows on every editor load replayed
  // their entrance animation; skip when nothing visible changed.
  const signature = prompt
    ? `${prompt.id}|${prompt.title}|${versions.map((v) => `${v.id}:${v.savedAt}`).join(",")}`
    : "none";
  const viewChanged = signature !== lastVersionsSignature;
  if (!viewChanged) return;
  lastVersionsSignature = signature;
  versionCount.textContent = versions.length ? String(versions.length) : "";
  versionList.replaceChildren();
  if (!prompt) {
    if (comparedVersionId) closeDiff(false);
    versionNote.textContent = "Save this prompt first. Later edits keep each previous saved version here (up to 20) for compare and restore.";
    return;
  }
  if (!versions.length) {
    versionNote.textContent = "No earlier versions yet. Edit this saved prompt and save again — the version you replace will appear here.";
    return;
  }
  versionNote.textContent = "Compare any earlier version with the current editor text, or restore it. Restoring keeps the replaced version here, so it is reversible.";
  const fragment = document.createDocumentFragment();
  versions.forEach((version, index) => {
    const li = document.createElement("li");
    li.className = "version-item";
    markEnter(li, index, viewChanged && index < 8);
    const meta = document.createElement("div");
    meta.className = "version-meta";
    const title = document.createElement("span");
    title.className = "version-title";
    // All user/imported text goes through textContent, never innerHTML.
    title.textContent = `${version.icon} ${version.title}`;
    const when = document.createElement("span");
    when.className = "version-time";
    when.textContent = `Version ${versions.length - index} · ${formatVersionDate(version.savedAt)}`;
    const preview = document.createElement("span");
    preview.className = "version-preview";
    preview.textContent = version.template.replace(/\s+/g, " ").trim().slice(0, 140);
    meta.append(title, when, preview);
    const actions = document.createElement("div");
    actions.className = "version-actions";
    const compare = document.createElement("button");
    compare.type = "button";
    compare.className = "btn btn-ghost btn-tiny";
    compare.textContent = "Compare";
    compare.dataset.versionId = version.id;
    compare.setAttribute("aria-label", `Compare version ${versions.length - index} of ${prompt.title} with current editor text`);
    compare.addEventListener("click", () => showVersionDiff(version));
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "btn btn-ghost btn-tiny version-restore";
    restore.textContent = "Restore";
    restore.setAttribute("aria-label", `Restore version ${versions.length - index} of ${prompt.title}`);
    restore.addEventListener("click", () => restorePromptVersion(version.id));
    actions.append(compare, restore);
    li.append(meta, actions);
    fragment.appendChild(li);
  });
  versionList.appendChild(fragment);
}

function closeDiff(returnFocus) {
  const versionId = comparedVersionId;
  comparedVersionId = null;
  comparedVersion = null;
  clearTimeout(diffRefreshTimer);
  if (diffView.hidden) return;
  clearTimeout(diffExitTimer);
  diffExitTimer = exitThenHide(diffView, 180, () => { diffView.hidden = true; });
  if (returnFocus !== false) {
    // Focus must not fall to <body> when the Close button hides.
    const target =
      (versionId && versionList.querySelector(`[data-version-id="${CSS.escape(versionId)}"]`)) ||
      versionList.querySelector("button") ||
      $("version-heading");
    if (target) target.focus();
  }
}
function scheduleDiffRefresh() {
  if (!comparedVersion || diffView.hidden) return;
  // The heading says "current editor", so the diff must track edits:
  // mark it updating immediately and recompute shortly after typing.
  if (!diffHeading.textContent.includes("updating")) {
    diffHeading.textContent = `${diffHeading.textContent} (updating…)`;
  }
  clearTimeout(diffRefreshTimer);
  diffRefreshTimer = setTimeout(() => {
    diffRefreshTimer = 0;
    if (comparedVersion && !diffView.hidden) showVersionDiff(comparedVersion, { keepScroll: true });
  }, 250);
}

function showVersionDiff(version, options) {
  const opts = options || {};
  clearTimeout(diffExitTimer);
  diffView.classList.remove("closing");
  comparedVersionId = version.id;
  comparedVersion = version;
  const lines = Core.diffLines(version.template, draft.template);
  const stats = Core.diffStats(lines);
  diffHeading.textContent = `Compare: “${version.title}” (${formatVersionDate(version.savedAt)}) → current editor`;
  const metaChanges = [];
  if (version.title !== draft.title.trim()) metaChanges.push(`title “${version.title}” → “${draft.title.trim() || "Untitled prompt"}”`);
  if (Core.formatTags(version.tags) !== Core.formatTags(draft.tags)) {
    metaChanges.push(`tags “${Core.formatTags(version.tags) || "none"}” → “${Core.formatTags(draft.tags) || "none"}”`);
  }
  if ((version.icon || "") !== (draft.icon || "")) metaChanges.push(`icon ${version.icon} → ${draft.icon || "⭐"}`);
  diffSummary.textContent =
    `${stats.added} line${stats.added === 1 ? "" : "s"} added, ${stats.removed} removed, ${stats.unchanged} unchanged. ` +
    "Lines marked − are only in the saved version; lines marked + are only in the current editor." +
    (metaChanges.length ? ` Also changed: ${metaChanges.join("; ")}.` : "");
  diffLinesEl.replaceChildren();
  const fragment = document.createDocumentFragment();
  const MAX_DIFF_ROWS = 1000;
  for (const line of lines.slice(0, MAX_DIFF_ROWS)) {
    const row = document.createElement("div");
    row.className = `diff-line diff-${line.type}`;
    const sign = line.type === "add" ? "+ " : line.type === "remove" ? "− " : "  ";
    row.textContent = sign + line.text;
    fragment.appendChild(row);
  }
  if (lines.length > MAX_DIFF_ROWS) {
    const note = document.createElement("div");
    note.className = "diff-line diff-note";
    note.textContent = `… ${lines.length - MAX_DIFF_ROWS} more lines not shown. Restore or export to inspect the full exact text.`;
    fragment.appendChild(note);
  }
  diffLinesEl.appendChild(fragment);
  diffView.hidden = false;
  if (!opts.keepScroll) {
    diffView.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "nearest" });
    announce(`Compare open. ${diffSummary.textContent}`);
  }
}

function restorePromptVersion(versionId) {
  const fresh = freshLibrary();
  if (!fresh) return;
  library = fresh;
  const prompt = currentSavedPrompt();
  if (!prompt) { renderLibrary(); renderVersions(); return; }
  if (!confirmDiscard()) return;
  const version = Core.validateVersions(prompt.versions, uid, prompt).find((item) => item.id === versionId);
  if (!version) {
    toast("That version is no longer available ⚠️");
    renderVersions();
    return;
  }
  if (!confirm(`Restore “${version.title}” from ${formatVersionDate(version.savedAt)}? The current saved version will be kept in version history.`)) return;
  const restored = Core.restoreVersion(prompt, versionId, uid, Date.now());
  if (!restored) {
    toast("Restore could not be prepared ⚠️");
    return;
  }
  const previousPrompt = prompt;
  const nextLibrary = library.map((item) => (item.id === prompt.id ? restored : item));
  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Restore was not saved — local storage is unavailable or full ⚠️");
    return;
  }
  library = nextLibrary;
  const keptValues = { ...values };
  loadIntoEditor(restored, { keepId: true, values: keptValues });
  focusPanel("editor-panel");
  toast("Version restored ✓", {
    label: "Undo",
    handler: () => {
      const current = freshLibrary();
      if (!current) return;
      const reverted = current.map((item) => (item.id === prompt.id ? previousPrompt : item));
      if (!saveJSON("promptforge.library", reverted)) {
        toast("Undo could not be saved ⚠️");
        return;
      }
      library = reverted;
      const original = library.find((item) => item.id === prompt.id);
      if (original) loadIntoEditor(original, { keepId: true, values: keptValues });
      toast("Restore undone ✓");
    },
  });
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

  const fresh = freshLibrary();
  if (!fresh) { toast("Save paused — resolve the banner above first ⚠️"); return; }
  library = fresh;
  const existing = library.find((prompt) => prompt.id === editingId);
  if (!existing && library.length >= Core.LIMITS.libraryEntries) {
    toast(`Library is full (maximum ${Core.LIMITS.libraryEntries.toLocaleString("en-US")} prompts). Export a backup and delete some prompts ⚠️`);
    return;
  }

  const now = Date.now();
  const entry = {
    id: existing ? existing.id : uid(),
    icon: draft.icon || "⭐",
    title: Core.sliceChars(draft.title.trim(), Core.LIMITS.titleChars) || "Untitled prompt",
    tags: draft.tags,
    favorite: existing ? existing.favorite : false,
    // Preserve the template exactly as written; trimming here would make
    // the saved copy differ silently from what the editor still shows.
    template: draft.template,
    createdAt: existing ? existing.createdAt || now : now,
    updatedAt: now,
    versions: [],
  };
  if (existing && Core.contentFingerprint(existing) === Core.contentFingerprint(entry)) {
    dirty = false;
    persistDraft();
    renderVersions();
    toast("No changes to save ✓");
    return;
  }
  // The replaced saved content becomes the newest restorable version.
  entry.versions = existing ? Core.versionsAfterSave(existing, entry, uid, now) : [];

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
  renderVersions();
  toast(existing ? "Prompt updated — previous version kept ✓" : "Saved to library 💾");
}

function duplicateCurrent() {
  draft.tags = Core.parseTags(tagsInput.value);
  draft.icon = iconInput.value.trim();
  const check = Core.validatePromptInput({ title: draft.title, template: draft.template });
  if (!check.ok) {
    toast(`${check.error} ⚠️`);
    return;
  }
  const fresh = freshLibrary();
  if (!fresh) { toast("Save copy paused — resolve the banner above first ⚠️"); return; }
  library = fresh;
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
  // Save-copy is Save-As: the editor now edits the copy, linked and
  // clean, instead of leaving a dirty draft still tied to the original.
  editingId = copy.id;
  draft.title = copy.title;
  draft.tags = [...copy.tags];
  draft.icon = copy.icon;
  titleInput.value = copy.title;
  tagsInput.value = Core.formatTags(copy.tags);
  iconInput.value = copy.icon;
  dirty = false;
  persistDraft();
  renderLibrary();
  renderVersions();
  toast(`Saved copy “${copy.title}” — now editing the copy ⧉`);
}

function duplicatePromptById(id) {
  const fresh = freshLibrary();
  if (!fresh) return;
  library = fresh;
  const prompt = library.find((item) => item.id === id);
  if (!prompt) { renderLibrary(); toast("That prompt is no longer in the library ⚠️"); return; }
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
  const fresh = freshLibrary();
  if (!fresh) return;
  library = fresh;
  if (!library.some((prompt) => prompt.id === id)) { renderLibrary(); return; }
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
  const fresh = freshLibrary();
  if (!fresh) return;
  library = fresh;
  const index = library.findIndex((item) => item.id === id);
  const prompt = library[index];
  if (!prompt || !confirm(`Delete “${prompt.title}” from your library?`)) return;
  // Re-read after the dialog: another tab may have changed the library
  // while confirm() was open; saving the pre-dialog snapshot would
  // silently remove its newer work.
  const freshAfter = freshLibrary();
  if (!freshAfter) return;
  library = freshAfter;
  if (!library.some((item) => item.id === id)) { renderLibrary(); return; }
  const nextLibrary = library.filter((item) => item.id !== id);
  if (!saveJSON("promptforge.library", nextLibrary)) {
    toast("Delete could not be saved ⚠️");
    return;
  }
  library = nextLibrary;
  const wasEditing = editingId === id;
  if (wasEditing) {
    // The editor text stays, but as an explicitly unsaved draft: it must
    // never look saved while its library entry is gone.
    editingId = null;
    dirty = true;
    closeDiff(false);
  }
  renderLibrary();
  renderVersions();
  persistDraft();
  // Focus lands on the next prompt (or New Prompt), never on <body>.
  const openButtons = [...myList.querySelectorAll('[data-focus-kind="open"]')];
  const focusTarget = openButtons[Math.min(index, openButtons.length - 1)] || $("new-prompt-btn");
  if (focusTarget) focusTarget.focus();
  toast(
    wasEditing
      ? `Deleted “${prompt.title}” — its text remains in the editor as an unsaved draft 🗑️`
      : `Deleted “${prompt.title}” 🗑️`,
    {
      label: "Undo",
      handler: () => {
        const current = freshLibrary();
        if (!current) return;
        if (current.some((item) => item.id === prompt.id)) { library = current; renderLibrary(); return; }
        const restored = [...current];
        restored.splice(Math.min(index, restored.length), 0, prompt);
        if (!saveJSON("promptforge.library", restored)) {
          toast("Undo could not be saved ⚠️");
          return;
        }
        library = restored;
        if (wasEditing && !editingId &&
            Core.contentFingerprint({ title: draft.title, template: draft.template, tags: draft.tags, icon: draft.icon }) ===
            Core.contentFingerprint(prompt)) {
          editingId = prompt.id;
          dirty = false;
          persistDraft();
        }
        renderLibrary({ focusId: prompt.id, focusKind: "open" });
        renderVersions();
        toast("Delete undone ✓");
      },
    }
  );
}

function newPrompt() {
  if (!confirmDiscard()) return;
  pushEditorHistory();
  loadIntoEditor({ title: "", template: "", tags: [], icon: "" }, { values: {} });
  focusPanel("editor-panel");
  titleInput.focus();
}

function makeListItem(prompt, isMine, enterIndex) {
  const li = document.createElement("li");
  li.className = "lib-item" + (prompt.id === editingId ? " active" : "");
  if (Number.isFinite(enterIndex) && enterIndex >= 0) markEnter(li, enterIndex, true);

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
  let tagLine = null;
  if (tags.length) {
    tagLine = document.createElement("div");
    tagLine.className = "lib-tags";
    for (const tag of tags) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tag-chip" + (tagFilter && tag.toLowerCase() === tagFilter.toLowerCase() ? " tag-chip-active" : "");
      chip.textContent = tag;
      chip.title = `Filter by tag “${tag}”`;
      chip.setAttribute("aria-label", `Filter library by tag ${tag}`);
      chip.setAttribute("aria-pressed", String(Boolean(tagFilter && tag.toLowerCase() === tagFilter.toLowerCase())));
      chip.addEventListener("click", () => {
        setTagFilter(tagFilter.toLowerCase() === tag.toLowerCase() ? "" : tag);
      });
      tagLine.appendChild(chip);
    }
  }

  const versionTotal = Array.isArray(prompt.versions) ? prompt.versions.length : 0;
  if (isMine && versionTotal) {
    const badge = document.createElement("span");
    badge.className = "version-badge";
    badge.textContent = `🕘 ${versionTotal} earlier version${versionTotal === 1 ? "" : "s"}`;
    text.appendChild(badge);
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
  const mainRow = document.createElement("div");
  mainRow.className = "lib-main";
  mainRow.appendChild(open);
  li.appendChild(mainRow);
  if (tagLine) li.appendChild(tagLine);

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

    mainRow.append(fav, dup, del);
  }

  return li;
}

function setTagFilter(tag) {
  tagFilter = tag || "";
  activeFilter.hidden = !tagFilter;
  activeFilterTag.textContent = tagFilter;
  renderLibrary({ animate: true });
  if (tagFilter) toast(`Filtering by tag “${tagFilter}”`);
}

let libraryRenderedOnce = false;
let lastLibrarySignature = null;
let searchTimer = 0;
function renderLibrary(options) {
  const opts = options || {};
  // A direct render supersedes any debounced search render.
  clearTimeout(searchTimer);
  searchTimer = 0;
  const cap = Core.LIMITS.renderEntries;

  const builtins = favoritesOnly
    ? []
    : Core.searchPrompts(BUILT_INS, searchQuery, { tag: tagFilter });
  const mineAll = Core.sortPrompts(
    Core.searchPrompts(library, searchQuery, { favoritesOnly, tag: tagFilter }),
    sortMode
  );
  // Rendering thousands of rows (each with buttons) makes search
  // typing jank; show the best matches and say how to narrow down.
  const mine = mineAll.slice(0, cap);
  const shownBuiltins = builtins.slice(0, cap);

  myCount.textContent = library.length ? String(library.length) : "";
  if (firstRun) firstRun.hidden = library.length > 0;
  const filtering = Boolean(searchQuery || tagFilter || favoritesOnly);
  resultStatus.textContent = filtering
    ? `${mineAll.length} of your prompts match${favoritesOnly ? " (favorites only)" : ""}${tagFilter ? ` with tag “${tagFilter}”` : ""}.`
    : "";

  // Skip the DOM rebuild entirely when the visible rows are unchanged
  // (editor loads, redundant search frames): rebuilding up to 108
  // rows replayed entrance motion and dropped focus for no benefit.
  const rowSignature = (prompt) =>
    `${prompt.id}:${prompt.title}:${prompt.icon || ""}:${prompt.favorite ? 1 : 0}:` +
    `${Core.sanitizeTags(prompt.tags).join(",")}:` +
    `${Array.isArray(prompt.versions) ? prompt.versions.length : 0}:` +
    `${prompt.updatedAt || 0}:${(prompt.template || "").length}:` +
    `${(prompt.template || "").slice(0, 64)}`;
  const signature = [
    shownBuiltins.map(rowSignature).join("|"),
    mine.map(rowSignature).join("|"),
    mineAll.length,
    editingId || "",
    tagFilter.toLowerCase(),
    favoritesOnly ? "fav" : "",
    searchQuery ? "q" : "",
  ].join("\u0000");
  if (signature === lastLibrarySignature && libraryRenderedOnce) {
    if (opts.focusId) {
      const target = myList.querySelector(
        `[data-prompt-id="${CSS.escape(opts.focusId)}"][data-focus-kind="${opts.focusKind || "open"}"]`
      );
      if (target) target.focus();
    }
    return;
  }
  lastLibrarySignature = signature;

  // Entrance motion: first render and discrete view changes
  // (sort / favorites / tag filter) animate at most ENTER_LIMIT rows
  // across both lists. Search typing and row actions never replay it.
  const animateRows = opts.animate === true || !libraryRenderedOnce;
  libraryRenderedOnce = true;
  let enterIndex = 0;
  const nextEnter = () => (animateRows && enterIndex < ENTER_LIMIT ? enterIndex++ : -1);

  builtinList.replaceChildren();
  myList.replaceChildren();
  const builtinFragment = document.createDocumentFragment();
  for (const prompt of shownBuiltins) builtinFragment.appendChild(makeListItem(prompt, false, nextEnter()));
  builtinList.appendChild(builtinFragment);

  const myFragment = document.createDocumentFragment();
  for (const prompt of mine) myFragment.appendChild(makeListItem(prompt, true, nextEnter()));
  myList.appendChild(myFragment);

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
  const fresh = freshLibrary();
  if (!fresh) { toast("Export paused — resolve the banner above first ⚠️"); return; }
  library = fresh;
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

    const fresh = freshLibrary();
    if (!fresh) { toast("Import paused — resolve the banner above first ⚠️"); return; }
    const result = Core.parseLibraryImport(data, fresh, uid);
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
    renderVersions();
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
  const fresh = freshHistory();
  if (!fresh) return;
  history = fresh;
  if (!history.length) { renderHistory();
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

function refreshRecoveryPanel() {
  if (!recoveryPanel || !recoveryList) return;
  const keys = storage.listKeys("promptforge.")
    .filter((key) => key.includes(".corrupt-backup"))
    .sort();
  recoveryPanel.hidden = keys.length === 0;
  recoveryList.replaceChildren();
  for (const key of keys) {
    const item = document.createElement("li");
    item.className = "recovery-item";
    const label = document.createElement("span");
    label.textContent = key.replace("promptforge.", "").replace(".corrupt-backup", " (quarantined copy)");
    const download = document.createElement("button");
    download.type = "button";
    download.className = "btn btn-ghost btn-tiny";
    download.textContent = "Download";
    download.setAttribute("aria-label", `Download quarantined data ${key}`);
    download.addEventListener("click", () => {
      const raw = storage.loadText(key, "");
      downloadBlob(new Blob([raw], { type: "text/plain;charset=utf-8" }),
        `${key.replace(/[^\w.-]+/g, "-")}.txt`);
      toast("Quarantined data downloaded — inspect it before trusting any of it ⬇");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-ghost btn-tiny";
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete quarantined data ${key}`);
    remove.addEventListener("click", () => {
      if (!confirm("Delete this quarantined copy permanently?")) return;
      if (!storage.remove(key)) { toast("Quarantined copy could not be deleted ⚠️"); return; }
      refreshRecoveryPanel();
      const next = recoveryList.querySelector("button") || $("export-btn");
      if (next) next.focus();
      toast("Quarantined copy deleted ✓");
    });
    item.append(label, download, remove);
    recoveryList.appendChild(item);
  }
}

function reloadFromStorage() {
  const rawLibrary = storage.load("promptforge.library", []);
  library = Array.isArray(rawLibrary) ? Core.validateLibrary(rawLibrary, uid) : [];
  const rawHistory = storage.load("promptforge.history", []);
  history = Array.isArray(rawHistory) ? Core.validateHistory(rawHistory) : [];
  const saved = Core.validateDraft(storage.load("promptforge.draft", null), library);
  suppressDraftPersist = false;
  if (saved) {
    loadIntoEditor(
      { id: saved.editingId, title: saved.title, template: saved.template, tags: saved.tags, icon: saved.icon },
      { keepId: true, values: saved.values, dirty: saved.dirty }
    );
  } else {
    loadIntoEditor({ title: "", template: "", tags: [], icon: "" }, { values: {} });
  }
  entitlement = Core.validateEntitlementState(storage.load("promptforge.entitlement", null));
  renderProSection();
  applyTheme(storage.loadText("promptforge.theme", "dark"), false);
  renderLibrary();
  renderHistory();
  refreshRecoveryPanel();
  updateDraftStatus();
}

function deleteAllData() {
  if (!confirm("Delete your library, draft, recent-copy history, theme, quarantined copies, and Pro state from this browser? Other open PromptForge tabs will pause instead of bringing the data back. A small deletion marker is kept for that protection. This cannot be undone.")) return;
  // Cancel pending timers first so a debounced draft save cannot recreate
  // data after deletion, and suppress draft persistence until new input.
  clearTimeout(persistTimer);
  persistTimer = 0;
  suppressDraftPersist = true;
  // Write the deletion epoch first: other tabs enter their paused
  // "deleted elsewhere" state before the individual keys disappear, so
  // they neither lose unsaved work silently nor resurrect deleted data.
  const epoch = `${Date.now().toString(36)}-${uid()}`;
  dataEpoch = epoch;
  const epochOk = storage.saveText("promptforge.dataEpoch", epoch);
  const keys = storage.listKeys("promptforge.")
    .filter((key) => key !== "promptforge.dataEpoch");
  for (const key of [
    "promptforge.library", "promptforge.history", "promptforge.draft",
    "promptforge.theme", "promptforge.entitlement",
  ]) {
    if (!keys.includes(key)) keys.push(key);
  }
  const results = keys.map((key) => storage.remove(key));
  deletedElsewhere = false;
  externalDraftConflict = false;
  pendingOtherDraft = null;
  corruptExternalKeys.clear();
  corruptDataKeys.length = 0;
  corruptBackupFailedKeys.length = 0;
  for (const id of [...syncBanners.keys()]) {
    if (id !== "storage-blocked") clearSyncBanner(id);
  }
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
  entitlement = { ...Core.FREE_ENTITLEMENT, features: [] };
  licenseKeyInput.value = "";
  licenseKeyResult.textContent = "";
  renderProSection();
  applyTheme("dark", false);
  renderLibrary();
  renderHistory();
  refreshRecoveryPanel();
  updateDraftStatus();
  toast(results.every(Boolean) && epochOk
    ? "All local PromptForge data deleted ✓"
    : "Some local data could not be deleted — check browser storage settings ⚠️");
}


/* ---------- Pro & Support: entitlements and license keys ----------
 * No payment provider, sponsor page, crypto wallet, or license
 * verification service is configured (Core.COMMERCE holds null
 * placeholders), so this section can never take payment or unlock
 * anything. Checking a key validates its format locally only; the
 * key is never stored or sent. A future verified entitlement record
 * from the license service is the only thing that can activate Pro,
 * and stored state is re-validated on every load. */
function renderProSection() {
  const labels = {
    free: "Free plan",
    active: "Pro active",
    expired: "Pro expired — free plan",
    invalid: "Free plan",
  };
  proStatusPill.textContent = labels[entitlement.status] || "Free plan";
  proStatusPill.dataset.status = entitlement.status;
  const details = {
    free: "Free plan — no Pro entitlement on this device. Every current feature is free.",
    active: "Pro is active on this device.",
    expired: "The Pro entitlement on this device has expired, so the free plan applies. Your library and data are unaffected.",
    invalid: "Stored Pro state on this device could not be verified and was ignored — editing local storage cannot activate Pro. The free plan applies; every current feature is free.",
  };
  proEntitlementStatus.textContent = details[entitlement.status] || details.free;
  licenseRemoveBtn.hidden = entitlement.status === "free";
  // Feature flags are the single gating source: annotate each listed
  // feature with its live flag so UI and core logic cannot drift.
  const flags = Core.resolveFeatureFlags(entitlement);
  document.querySelectorAll("[data-feature-id]").forEach((item) => {
    item.dataset.enabled = String(flags[item.dataset.featureId] === true);
  });
}

function checkLicenseKey() {
  const plan = Core.planLicenseActivation(licenseKeyInput.value);
  licenseKeyResult.textContent = plan.message || "";
  licenseKeyResult.dataset.kind = plan.status === "verification-unavailable" ? "info" : "error";
  licenseKeyInput.setAttribute("aria-invalid", String(plan.status !== "verification-unavailable"));
  if (plan.status === "verification-unavailable") {
    // Valid format, but unverifiable today: clear the key so it is
    // never left sitting in the page, stored, or sent anywhere.
    licenseKeyInput.value = "";
    toast("Key format is valid — Pro activation is not available yet");
  }
}

function removeProState() {
  if (!guardDataWrite("promptforge.entitlement")) return;
  if (!storage.remove("promptforge.entitlement")) {
    toast("Pro state could not be removed — local storage is unavailable ⚠️");
    return;
  }
  entitlement = { ...Core.FREE_ENTITLEMENT, features: [] };
  licenseKeyResult.textContent = "Pro state removed from this device. The free plan applies; your library and data are unaffected.";
  licenseKeyResult.dataset.kind = "info";
  renderProSection();
}

/* ---------- Theme ---------- */
function applyTheme(theme, persist) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  themeIcon.textContent = next === "dark" ? "☀️" : "🌙";
  if (persist !== false && guardDataWrite("promptforge.theme")) {
    storage.saveText("promptforge.theme", next);
  }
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
$("license-activate-btn").addEventListener("click", checkLicenseKey);
licenseKeyInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); checkLicenseKey(); }
});
licenseKeyInput.addEventListener("input", () => {
  licenseKeyInput.removeAttribute("aria-invalid");
  licenseKeyResult.textContent = "";
  delete licenseKeyResult.dataset.kind;
});
licenseRemoveBtn.addEventListener("click", removeProState);
$("diff-close").addEventListener("click", closeDiff);

sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value;
  renderLibrary({ animate: true });
});
favoritesToggle.addEventListener("click", () => {
  favoritesOnly = !favoritesOnly;
  favoritesToggle.setAttribute("aria-pressed", String(favoritesOnly));
  favoritesToggle.classList.toggle("filter-on", favoritesOnly);
  renderLibrary({ animate: true });
});

$("txt-btn").addEventListener("click", () => {
  const filled = Core.fillTemplateDetailed(draft.template, values);
  const text = filled.text;
  if (!text.trim()) {
    toast("Nothing to export ✏️");
    return;
  }
  const missing = Core.missingVariables(draft.template, values);
  if (missing.length && !confirm(`These variables are still empty: ${missing.map((name) => `{{${name}}}`).join(", ")}.\n\nExport with placeholders anyway?`)) return;
  const safeTitle = (draft.title || "prompt").replace(/[^\w\-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "prompt";
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), `${safeTitle}.txt`);
  toast(filled.truncated ? `Exported, truncated at ${Core.LIMITS.filledChars.toLocaleString("en-US")} characters ⚠️` : "Prompt exported as .txt ⬇");
});

$("import-btn").addEventListener("click", () => $("import-file").click());
$("import-file").addEventListener("change", (event) => {
  importLibrary(event.target.files?.[0]);
  event.target.value = "";
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim();
  // Debounce: searching a large library on every keystroke queued
  // long tasks while typing. 120ms still feels instant, and any
  // direct render (sort, filter, save) cancels the pending one.
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchTimer = 0;
    requestAnimationFrame(() => renderLibrary());
  }, 120);
});

themeToggle.addEventListener("click", toggleTheme);
menuToggle.addEventListener("click", () => setMenuOpen(!isMenuOpen()));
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
  if (guideButton) {
    // Focus the Guide button first so the dialog returns focus there,
    // not to a now-hidden menu item.
    guideButton.focus();
    guideButton.click();
  }
});
document.querySelectorAll("[data-nav-target]").forEach((link) => {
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
  if (isMenuOpen() && !appMenu.contains(event.relatedTarget) && event.relatedTarget !== menuToggle) {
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
  if (isMenuOpen() && !appMenu.contains(event.target) && !menuToggle.contains(event.target)) {
    setMenuOpen(false);
  }
});

document.addEventListener("keydown", (event) => {
  // App shortcuts never fire behind the modal guide dialog.
  if (document.querySelector(".arj-guide-backdrop")) return;
  const mod = (event.ctrlKey || event.metaKey) && !event.altKey;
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
  if (event.key === "Escape" && !diffView.hidden && !diffView.classList.contains("closing")) {
    event.preventDefault();
    closeDiff();
    return;
  }
  if (event.key === "Escape" && isMenuOpen()) {
    event.preventDefault();
    setMenuOpen(false, true);
  }
});

window.addEventListener("popstate", (event) => {
  if (document.querySelector(".arj-guide-backdrop:not(.closing)")) {
    // Browser Back while the guide is open closes the guide instead of
    // changing panels/editor state behind the modal.
    if (typeof window.__arjCloseGuide === "function") window.__arjCloseGuide();
    return;
  }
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
  if ((dirty || deletedElsewhere || externalDraftConflict) && persistFailed && hasUnsavedWork()) {
    event.preventDefault();
    event.returnValue = "";
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") persistDraft();
});

/* ---------- Multi-tab sync ----------
 * Without this, two open tabs each hold a stale in-memory library and
 * draft, and whichever saves last silently clobbers the other. Library,
 * history, theme, and Pro state adopt the other tab's saved value; a
 * draft is adopted only when this tab has no unsaved work, otherwise
 * the user chooses via the toast and autosave pauses meanwhile. */
window.addEventListener("storage", (event) => {
  if (!event.key) {
    // localStorage.clear() in another tab.
    if (hasAnyLocalWork()) enterDeletedElsewhere();
    else reloadFromStorage();
    return;
  }
  if (event.key === "promptforge.dataEpoch") {
    if (event.newValue && event.newValue !== dataEpoch) {
      if (hasAnyLocalWork()) enterDeletedElsewhere();
      else { dataEpoch = event.newValue; reloadFromStorage(); }
    }
    return;
  }
  if (!event.key.startsWith("promptforge.")) return;
  if (deletedElsewhere) return; // preserve this tab's copy for the user's choice
  if (event.key.includes(".corrupt-backup")) { refreshRecoveryPanel(); return; }
  let parsed = null;
  if (event.newValue !== null) {
    if (event.key === "promptforge.theme") {
      if (event.newValue === "dark" || event.newValue === "light") {
        applyTheme(event.newValue, false);
      } else {
        handleCorruptExternal(event.key, event.newValue);
      }
      return;
    }
    try { parsed = JSON.parse(event.newValue); } catch {
      // Corrupt cross-tab data is surfaced and quarantined, never ignored
      // while this tab keeps overwriting from stale memory.
      handleCorruptExternal(event.key, event.newValue);
      return;
    }
  }
  if (event.key === "promptforge.library") {
    if (event.newValue !== null && !Array.isArray(parsed)) {
      handleCorruptExternal(event.key, event.newValue);
      return;
    }
    const wasEditing = editingId;
    library = Core.validateLibrary(parsed || [], uid);
    if (wasEditing && !library.some((prompt) => prompt.id === wasEditing)) {
      editingId = null;
      if (draft.title.trim() || draft.template.trim()) dirty = true;
      closeDiff(false);
      toast("The prompt you were editing was deleted in another tab — its text remains here as an unsaved draft ⚠️");
    } else {
      toast("Library updated in another tab ✓");
    }
    renderLibrary();
    renderVersions();
    // Do not persistDraft here: the other tab may have written a newer
    // draft right after the library, and this stale draft would clobber
    // it before its storage event arrives.
  } else if (event.key === "promptforge.history") {
    if (event.newValue !== null && !Array.isArray(parsed)) {
      handleCorruptExternal(event.key, event.newValue);
      return;
    }
    history = Core.validateHistory(parsed || []);
    renderHistory();
  } else if (event.key === "promptforge.entitlement") {
    if (event.newValue !== null && !Core.isPlainObject(parsed)) {
      handleCorruptExternal(event.key, event.newValue);
      return;
    }
    entitlement = Core.validateEntitlementState(parsed);
    renderProSection();
  } else if (event.key === "promptforge.draft") {
    if (event.newValue !== null && !Core.isPlainObject(parsed)) {
      handleCorruptExternal(event.key, event.newValue);
      return;
    }
    const saved = parsed ? Core.validateDraft(parsed, library) : null;
    if (parsed && !saved) {
      handleCorruptExternal(event.key, event.newValue);
      return;
    }
    const incoming = saved
      ? { editingId: saved.editingId, title: saved.title, template: saved.template,
          tags: saved.tags, icon: saved.icon, values: saved.values, dirty: saved.dirty }
      : { editingId: null, title: "", template: "", tags: [], icon: "", values: {}, dirty: false };
    const current = { editingId, title: draft.title, template: draft.template,
      tags: draft.tags, icon: draft.icon, values, dirty };
    if (JSON.stringify(incoming) === JSON.stringify(current)) return;
    const adopt = () => {
      externalDraftConflict = false;
      pendingOtherDraft = null;
      clearSyncBanner("draft-conflict");
      suppressDraftPersist = false;
      loadIntoEditor(
        { id: incoming.editingId, title: incoming.title, template: incoming.template,
          tags: incoming.tags, icon: incoming.icon },
        { keepId: true, values: incoming.values, dirty: incoming.dirty }
      );
      updateDraftStatus();
    };
    if (!hasUnsavedWork()) {
      adopt();
      toast("Draft updated in another tab ✓");
    } else {
      // Persistent banner, not a disappearing toast: autosave stays
      // paused and visible until the user explicitly chooses. Typing
      // does not resolve it.
      externalDraftConflict = true;
      pendingOtherDraft = incoming;
      persistFailed = true;
      showSyncBanner(
        "draft-conflict",
        "Another tab saved a different draft. Autosave here is paused so neither draft is lost. Load the other tab's draft, or keep this tab's draft and overwrite the other one.",
        [
          { label: "Load other tab draft", handler: adopt },
          { label: "Keep this tab's draft", handler: () => {
              externalDraftConflict = false;
              pendingOtherDraft = null;
              clearSyncBanner("draft-conflict");
              suppressDraftPersist = false;
              persistDraft();
              toast("This tab's draft is now the saved draft ✓");
            } },
        ]
      );
      updateDraftStatus();
    }
  }
});

/* ---------- Boot ---------- */
function quarantineInvalid(key, raw) {
  const backupKey = storage.quarantine(key, JSON.stringify(raw));
  if (!corruptDataKeys.includes(key)) corruptDataKeys.push(key);
  if (!backupKey && !corruptBackupFailedKeys.includes(key)) {
    corruptBackupFailedKeys.push(key);
  }
  return backupKey;
}

function init() {
  dataEpoch = storedEpoch();
  const rawLibrary = storage.load("promptforge.library", []);
  library = Core.validateLibrary(rawLibrary, uid);
  if (!Array.isArray(rawLibrary) || library.length < rawLibrary.length) {
    quarantineInvalid("promptforge.library", rawLibrary);
  }
  const rawHistory = storage.load("promptforge.history", []);
  history = Core.validateHistory(rawHistory);
  if (!Array.isArray(rawHistory) || history.length < rawHistory.length) {
    quarantineInvalid("promptforge.history", rawHistory);
  }
  const rawDraft = storage.load("promptforge.draft", null);
  const saved = Core.validateDraft(rawDraft, library);
  if (rawDraft !== null && !saved) quarantineInvalid("promptforge.draft", rawDraft);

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

  entitlement = Core.validateEntitlementState(storage.load("promptforge.entitlement", null));
  renderProSection();
  applyTheme(storage.loadText("promptforge.theme", "dark"), false);
  renderLibrary();
  renderHistory({ animateCount: 6 });
  schedulePreview();
  refreshRecoveryPanel();
  if (!storage.persistent) {
    showSyncBanner(
      "storage-blocked",
      "Browser storage is blocked, so PromptForge is running for this session only and nothing will be saved after you close it. Export a backup to keep your work, or allow site data/storage for this site and reload.",
      [
        { label: "Export backup", handler: exportLibrary },
        { label: "Dismiss", handler: () => clearSyncBanner("storage-blocked") },
      ]
    );
  }
  updateDraftStatus();
  if (corruptDataKeys.length) {
    const names = {
      "promptforge.library": "library",
      "promptforge.history": "recent copies",
      "promptforge.draft": "draft",
      "promptforge.entitlement": "Pro state",
    };
    const labels = corruptDataKeys.map((key) => names[key] || key).join(", ");
    const backupKept = corruptDataKeys.some((key) => !corruptBackupFailedKeys.includes(key));
    const backupFailed = corruptBackupFailedKeys.length > 0;
    toast(
      `Some saved data (${labels}) was corrupted or invalid and PromptForge started safely. ` +
      (backupKept ? "A quarantined copy is under Backup → Quarantined data, where you can download it. " : "") +
      (backupFailed ? "A quarantined backup could not be kept because storage is full or blocked. " : "") +
      "⚠️"
    );
    refreshRecoveryPanel();
  }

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

/* ---- Back law (2026-12-17) by A.R.J ----
   Internal Back is immediate unless unsaved data or a running operation
   would be lost. Back on the root screen (Android) and closing the desktop
   window ask Stay/Exit first. The Android shell calls __arjBack(); the
   desktop shell calls __arjRequestExit() and closes only if it resolves
   true. */
(function () {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  var NAME = "PromptForge", RED_DOMINANT = false;
  var open = false, settle = null, backdropEl = null, lastFocus = null;

  function warning() { try { return (persistFailed && hasUnsavedWork() ? "Your draft could not be autosaved, so exiting may lose unsaved changes." : null) || null; } catch (e) { return null; } }
  function flush() { try { persistDraft(); } catch (e) { /* best effort before exit */ } }
  function onDocKey(e) {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeDialog(false); }
    if (e.key === "Tab") {
      e.preventDefault(); e.stopPropagation();
      var btns = backdropEl ? backdropEl.querySelectorAll("button") : [];
      if (btns.length) (document.activeElement === btns[0] ? btns[btns.length-1] : btns[0]).focus();
    }
  }
  function closeDialog(result) {
    if (!open) return;
    open = false;
    document.removeEventListener("keydown", onDocKey, true);
    document.body.style.overflow = "";
    if (backdropEl) { backdropEl.remove(); backdropEl = null; }
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    var s = settle; settle = null;
    if (s) s(result);
  }
  function exitNow() {
    flush();
    closeDialog(true);
    try {
      if (window.ArjNative && window.ArjNative.exitApp) { window.ArjNative.exitApp(); return; }
      var cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (cap && cap.exitApp) { cap.exitApp(); return; }
    } catch (e) { /* desktop shell closes via the resolved promise */ }
  }
  function showDialog(title, body, stayLabel, exitLabel, onExit) {
    if (open) return Promise.resolve(false);
    open = true;
    document.addEventListener("keydown", onDocKey, true);
    document.body.style.overflow = "hidden";
    lastFocus = document.activeElement;
    return new Promise(function (resolve) {
      settle = resolve;
      var gold = "#f5c542", red = "#e8102e";
      backdropEl = document.createElement("div");
      backdropEl.setAttribute("role", "alertdialog");
      backdropEl.setAttribute("aria-modal", "true");
      backdropEl.setAttribute("aria-label", title);
      backdropEl.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;" +
        "align-items:center;justify-content:center;padding:20px;box-sizing:border-box;" +
        "background:rgba(0,0,0,.66)";
      var panel = document.createElement("div");
      panel.style.cssText = "max-width:420px;width:100%;box-sizing:border-box;border-radius:18px;" +
        "padding:24px;color:#fff;font:inherit;border:1px solid " + gold + ";" +
        "box-shadow:0 24px 60px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.25);" +
        "background:" + (RED_DOMINANT
          ? "linear-gradient(150deg,#5c0a12 0%,#a30d20 34%,#160507 72%,#0b0b0f 100%)"
          : "linear-gradient(150deg,#26262e 0%,#0b0b0f 55%,#1a0508 100%)");
      var h = document.createElement("h2");
      h.textContent = title;
      h.style.cssText = "margin:0 0 10px;font-size:1.35rem;line-height:1.25;color:" + gold;
      var p = document.createElement("p");
      p.textContent = body;
      p.style.cssText = "margin:0 0 20px;line-height:1.55;font-size:1rem";
      var row = document.createElement("div");
      row.style.cssText = "display:flex;gap:12px;flex-wrap:wrap;justify-content:flex-end";
      function button(label, primary) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = label;
        b.style.cssText = "min-height:48px;padding:12px 26px;border-radius:999px;cursor:pointer;" +
          "font:inherit;font-weight:700;font-size:1rem;" +
          (primary
            ? "border:1px solid " + gold + ";color:#fff;background:linear-gradient(180deg,#ff3350," + red + " 55%,#8f0a1d);box-shadow:0 8px 22px rgba(232,16,46,.45),inset 0 1px 0 rgba(255,255,255,.5)"
            : "border:1px solid " + gold + ";color:" + gold + ";background:linear-gradient(180deg,#2c2c34,#0b0b0f);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)");
        return b;
      }
      var stay = button(stayLabel, false), exit = button(exitLabel, true);
      stay.addEventListener("click", function () { closeDialog(false); });
      exit.addEventListener("click", function () { onExit(); });
      backdropEl.addEventListener("mousedown", function (e) { if (e.target === backdropEl) closeDialog(false); });
      backdropEl.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeDialog(false); }
        if (e.key === "Tab") {
          e.preventDefault();
          (document.activeElement === stay ? exit : stay).focus();
        }
      });
      row.appendChild(stay); row.appendChild(exit);
      panel.appendChild(h); panel.appendChild(p); panel.appendChild(row);
      backdropEl.appendChild(panel);
      document.body.appendChild(backdropEl);
      stay.focus();
    });
  }
  function showExit() {
    var w = warning();
    return showDialog("Exit " + NAME + "?",
      w ? w + " Exit anyway, or stay?" : "You are on the main screen. Exit " + NAME + ", or stay?",
      "Stay", "Exit", exitNow);
  }
  function showDiscard(onDiscard) {
    return showDialog("Discard unsaved changes?",
      "These settings have not been saved. Discard them, or keep editing?",
      "Keep editing", "Discard changes", function () { closeDialog(true); onDiscard(); });
  }
  window.__arjRequestExit = function () { return showExit(); };
  window.__arjBack = function () {
    if (open) { closeDialog(false); return true; }
    if (document.querySelector(".arj-guide-backdrop:not(.closing)")) { if (typeof window.__arjCloseGuide === "function") window.__arjCloseGuide(); return true; }
    if (isMenuOpen()) { setMenuOpen(false, true); return true; }
    if (!diffView.hidden && !diffView.classList.contains("closing")) { closeDiff(); return true; }
    if (internalHistoryDepth > 0) { goBack(); return true; }
    showExit();
    return true;
  };
})();

