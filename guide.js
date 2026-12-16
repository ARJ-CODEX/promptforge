/* Complete in-app user guide by A.R.J.
   The text below is generated from GUIDE.md so the in-app guide and the
   repository guide cannot drift apart. Regenerate after editing GUIDE.md. */
(() => {
  "use strict";
  const guideText = "# PromptForge User Guide\n\nPromptForge is an offline prompt-engineering workbench by A.R.J, published under the FORGE brand. You write reusable prompt templates once, fill in their variables each time, preview the finished prompt live, and copy it into any AI chat or tool. There is no account, no API key, and no tracking: your library, draft, and history stay in your own browser.\n\n## Getting started\n\n- Open PromptForge in a modern browser. No installation or build step is required.\n- After the first successful load over HTTPS (or localhost), PromptForge works offline and can be installed as an app from the browser menu (\"Install app\" / \"Add to Home Screen\"), where the browser supports it.\n- The Editor panel is first on phones; on desktop you see Library, Editor, and Preview side by side.\n- Use the ☰ menu in the header to jump between Editor, Library, and Preview & history, start a new prompt, open this guide, or go Back. Every panel also has its own Back button. Press Escape to close the menu or this guide.\n\n## Built-in templates\n\nThe Library panel lists built-in starter templates (code review, debugging, blog writing, email, concept explaining, image prompts, translation, and summarizing). Opening one loads an editable copy into the editor; the original template is never changed. Save your edited version to add it to My prompts.\n\n## Creating and editing prompts\n\n- **New Prompt** clears the editor for a fresh prompt. If the current draft has unsaved changes, PromptForge asks before replacing it.\n- **Title** names the prompt (up to 80 characters).\n- **Icon** is one emoji or short symbol shown next to the prompt in your library.\n- **Tags** are comma-separated labels such as `coding, review`. Up to 12 tags per prompt. Tags are shown in the library, are searchable, and clicking a tag filters the library by it.\n- **Template** is the prompt text itself, up to 100,000 characters. Your exact whitespace and indentation are preserved when you save, copy, and export.\n- **Save** (or Ctrl+S / Cmd+S) stores the prompt in My prompts. Editing a saved prompt and saving again updates it in place and preserves its favorite state.\n- **Duplicate** (⧉ in the library, or the Duplicate button in the editor) saves an independent copy named \"… copy\", so you can experiment without touching the original.\n- The star (☆/★) marks favorites; favorites can be shown first or filtered on their own.\n- The ✕ button deletes a prompt after confirmation. The toast that appears offers **Undo** for a few seconds.\n- Your draft — title, icon, tags, template, and variable values — is autosaved in the browser as you type and restored after a refresh or restart. If the browser cannot save (for example storage is full), PromptForge warns you, and warns again before closing with unsaved work.\n\n## Variables\n\nWrite placeholders in the template and a form field appears for each one:\n\n- `{{name}}` — a plain text field. Names may contain letters (including accented and non-Latin letters), digits, spaces, underscores, and hyphens: `{{word count}}`, `{{café}}`.\n- `{{name:default value}}` — pre-filled with a default. Leave the field empty to use the default, or type to override it. Example: `Write {{length:150}} words.`\n- `{{name:choice one|choice two|choice three}}` — a dropdown. The first choice is used until you pick another. Example: `Tone: {{tone:clear|formal|playful}}.`\n- Variables whose names suggest long text (code, text, content, notes, error, and similar) get a multiline field.\n- The same variable used several times is filled everywhere from one field.\n- If you copy or export while plain variables are still empty, PromptForge lists them and asks whether to proceed with the placeholders left in.\n\n## Live preview and statistics\n\nThe Preview panel shows the finished prompt as you type, with filled values and remaining placeholders highlighted differently. Below it, character, word, and approximate token counts (roughly one token per four characters) help you judge length before pasting into an AI tool. The preview, the copied text, and the .txt export are identical.\n\n## Copying and exporting one prompt\n\n- **Copy** (or Ctrl+Enter / Cmd+Enter) copies the filled prompt. If the browser blocks clipboard access, PromptForge tries a fallback method and, if that also fails, tells you honestly so you can select the preview text and copy manually.\n- **.txt** downloads the filled prompt as a text file named after its title.\n- Every successful copy is added to **Recent copies** (the last 12), with its title, tags, icon, and variable values. Click an entry to restore it into the editor — restoring a copy of a saved prompt reconnects it to that library entry, so saving updates the original instead of creating a duplicate. **Clear history** empties the list after confirmation.\n\n## Finding prompts\n\n- **Search** (Ctrl+K / Cmd+K) matches every word you type against titles, tags, and template text, best matches first. It searches both built-in templates and your prompts.\n- **Sort** orders My prompts by favorites first, recently updated, or title A–Z.\n- **★ Favorites** shows only your favorites.\n- Clicking a **tag chip** filters by that tag; **Clear filter** removes the filter. The result line under the controls states how many of your prompts match.\n- Very large libraries stay fast: at most 100 matches are rendered at once, with a note when more exist — refine the search to see the rest.\n\n## Import and export (backup and sharing)\n\n- **Export library** downloads all your prompts as `promptforge-library.json`. Keep this file as your backup; it is also how you move your library to another browser or device.\n- **Import library** reads a PromptForge export, a wrapped export from another tool (an object with a `prompts`, `library`, or `items` list), or a single prompt object. Imported entries are validated one by one: invalid entries are skipped, exact duplicates (same title and template) are ignored, fresh IDs are assigned, and limits apply (maximum 2 MB file, 1,000 entries per import, 5,000 prompts in the library). Your existing library is only replaced after the whole import validates and saves successfully, and the result message reports how many were imported, skipped, or ignored as duplicates. Import only files you trust; prompt text is always displayed as plain text, never executed.\n- **Delete all local data** removes your library, draft, history, and theme from this browser after confirmation. Export a backup first if you may want the data again. This cannot be undone.\n\n## Themes, keyboard, and accessibility\n\n- The ☀️/🌙 button toggles the dark glossy-black FORGE theme and a light theme; your choice is remembered.\n- Shortcuts: Ctrl/Cmd+Enter copies, Ctrl/Cmd+S saves, Ctrl/Cmd+K focuses library search, Escape closes the menu or guide.\n- All actions are real buttons reachable by keyboard with a visible gold focus ring, touch targets are at least 44 pixels, and animations respect your system's reduced-motion setting.\n- Browser Back returns to the previous editor state or panel inside PromptForge; it does not discard unsaved changes without asking.\n\n## Data safety and privacy\n\n- Everything is stored locally in your browser (`localStorage`): library, draft, recent copies, and theme. Nothing is sent to a server, and there are no accounts, ads, or analytics.\n- Stored and imported data are validated before use. If saved data is ever corrupted, PromptForge keeps a quarantined backup copy instead of silently overwriting it, and starts from a safe empty state.\n- Local storage is limited (typically a few megabytes per site). If saving fails because storage is full, export your library, then delete prompts or history you no longer need.\n- Clearing your browser's site data deletes PromptForge data too — export a backup regularly if your library matters.\n\n## Offline use and updates\n\nAfter the first load, the app shell (page, styles, scripts, guide, and icons) is cached by a service worker, so PromptForge opens and works without a network connection. When a new version is available, a message offers a reload to update. Offline support needs a secure context (HTTPS or localhost); opening the file directly still works for editing, but installation and offline caching may not.\n\n## Troubleshooting\n\n- **My draft disappeared.** Check Recent copies and My prompts first. A draft is only replaced after you confirm discarding unsaved changes, restore history, or delete all local data. If the browser cleared site data, restore from your exported backup via Import library.\n- **Copy failed.** Some browsers block clipboard access in insecure contexts or when the page is not focused. Click into the page and try again, or select the preview text and copy manually.\n- **Import was rejected.** Check the file is JSON, under 2 MB, and contains prompts with a title and template. The message reports skipped and duplicate counts.\n- **Save failed / storage full.** Export your library, then delete old prompts, clear history, or free browser storage.\n- **A variable field is missing.** Check the placeholder syntax: `{{name}}`, `{{name:default}}`, or `{{name:a|b}}`. Names cannot contain characters such as `.`, `!`, or `:`.\n- **The installed app looks outdated.** Reload once while online so the service worker can fetch the new version, then reopen the app.\n\n## License\n\nPromptForge is proprietary software. Copyright (c) A.R.J. All rights reserved. No use, copying, modification, distribution, sublicensing, or sale is permitted without prior written permission from A.R.J. See the `LICENSE` file in the repository.\n\nA.R.J\n";
  const style = document.createElement("style");
  style.textContent = `
    .arj-guide-button{min-height:44px;padding:0 14px;white-space:nowrap;border:1px solid #d4af37;border-radius:10px;background:#08080b;color:#f2c94c;font:700 14px system-ui;cursor:pointer;transition:transform .18s ease,background .18s ease}
    .arj-guide-button:hover{transform:translateY(-2px);background:#160006}
    .arj-guide-button:focus-visible{outline:3px solid #d4af37;outline-offset:2px}
    .arj-guide-floating{position:fixed;right:16px;bottom:16px;z-index:9998;box-shadow:0 10px 30px #0009}
    .arj-guide-backdrop{position:fixed;inset:0;z-index:9999;background:#000c;display:grid;place-items:center;padding:16px}
    .arj-guide-panel{width:min(760px,100%);max-height:min(88vh,900px);overflow:auto;background:#0b0b10;color:#f5f0df;border:1px solid #d4af37;border-radius:20px;padding:20px;box-shadow:0 24px 70px #000;animation:arjGuideIn .3s ease-out}
    @keyframes arjGuideIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
    .arj-guide-head{display:flex;gap:12px;align-items:center;justify-content:space-between;position:sticky;top:-20px;background:#0b0b10;padding:14px 0}
    .arj-guide-head button{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid #d4af37;background:#160006;color:#f2c94c;font-weight:700;cursor:pointer}
    .arj-guide-head button:focus-visible{outline:3px solid #d4af37;outline-offset:2px}
    .arj-guide-body{white-space:pre-wrap;line-height:1.65;font:16px system-ui;overflow-wrap:break-word}
    @media(prefers-reduced-motion:reduce){.arj-guide-button,.arj-guide-panel{transition:none;animation:none}}
  `;
  document.head.append(style);

  const button = document.createElement("button");
  button.className = "arj-guide-button";
  button.type = "button";
  button.textContent = "📖 Guide";
  button.setAttribute("aria-label", "Open complete user guide");
  button.setAttribute("aria-haspopup", "dialog");
  // Sit in the header next to the other controls instead of floating over
  // panel content (a fixed button covered the Back button on phones).
  const headerActions = document.querySelector(".header-actions");
  if (headerActions) headerActions.prepend(button);
  else { button.classList.add("arj-guide-floating"); document.body.append(button); }

  let backdrop = null;
  let lastFocus = null;

  function close() {
    if (!backdrop) return;
    backdrop.remove();
    backdrop = null;
    document.removeEventListener("keydown", onKey, true);
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  function onKey(event) {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "Tab" || !backdrop) return;
    // Keep keyboard focus inside the modal guide while it is open.
    const focusable = [...backdrop.querySelectorAll("button")].filter((el) => !el.disabled);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function open() {
    if (backdrop) return;
    lastFocus = document.activeElement;
    backdrop = document.createElement("div");
    backdrop.className = "arj-guide-backdrop";
    const panel = document.createElement("section");
    panel.className = "arj-guide-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "arj-guide-title");
    const head = document.createElement("div");
    head.className = "arj-guide-head";
    const back = document.createElement("button");
    back.type = "button";
    back.textContent = "← Back";
    back.addEventListener("click", close);
    const title = document.createElement("strong");
    title.id = "arj-guide-title";
    title.textContent = "Complete Guide";
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "Close ✕";
    closeButton.addEventListener("click", close);
    head.append(back, title, closeButton);
    const body = document.createElement("div");
    body.className = "arj-guide-body";
    body.textContent = guideText
      .replace(/^#{1,3} /gm, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1");
    panel.append(head, body);
    backdrop.append(panel);
    backdrop.addEventListener("click", (event) => { if (event.target === backdrop) close(); });
    document.body.append(backdrop);
    document.addEventListener("keydown", onKey, true);
    closeButton.focus();
  }

  button.addEventListener("click", open);
})();
