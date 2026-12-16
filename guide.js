/* Complete in-app user guide by A.R.J.
   The text below is generated from GUIDE.md so the in-app guide and the
   repository guide cannot drift apart. Regenerate after editing GUIDE.md. */
(() => {
  "use strict";
  const guideText = "# PromptForge User Guide\n\nPromptForge is an offline prompt-engineering workbench by A.R.J, published under the FORGE brand. You write reusable prompt templates once, fill in their variables each time, preview the finished prompt live, and copy it into any AI chat or tool. There is no account, no API key, and no tracking: your library, draft, and history stay in your own browser.\n\n## Getting started\n\n- Open PromptForge in a modern browser. No installation or build step is required. On your first visit, a short \"Start in 3 steps\" note in the Editor explains the flow; it disappears once you save your first prompt.\n- After the first successful load over HTTPS (or localhost), PromptForge works offline and can be installed as an app from the browser menu (\"Install app\" / \"Add to Home Screen\"), where the browser supports it.\n- The Editor panel is first on phones; on desktop you see Library, Editor, and Preview side by side.\n- Use the ☰ menu in the header to jump between Editor, Library, Preview & history, Version history, and Pro & Support, start a new prompt, open this guide, or go Back. Every panel also has its own Back button. Press Escape to close the menu or this guide.\n\n## Built-in templates\n\nThe Library panel lists built-in starter templates (code review, debugging, blog writing, email, concept explaining, image prompts, translation, and summarizing). Opening one loads an editable copy into the editor; the original template is never changed. Save your edited version to add it to My prompts.\n\n## Creating and editing prompts\n\n- **New Prompt** clears the editor for a fresh prompt. If the current draft has unsaved changes, PromptForge asks before replacing it.\n- **Title** names the prompt (up to 80 characters).\n- **Icon** is one emoji or short symbol shown next to the prompt in your library.\n- **Tags** are comma-separated labels such as `coding, review`. Up to 12 tags per prompt. Tags are shown in the library, are searchable, and clicking a tag filters the library by it.\n- **Template** is the prompt text itself, up to 100,000 characters. Your exact whitespace and indentation are preserved when you save, copy, and export.\n- **Save** (or Ctrl+S / Cmd+S) stores the prompt in My prompts. Editing a saved prompt and saving again updates it in place and preserves its favorite state.\n- **Save copy** (the button in the editor, or ⧉ in the library) saves an independent copy named \"… copy\", so you can experiment without touching the original.\n- The star (☆/★) marks favorites; favorites can be shown first or filtered on their own.\n- The ✕ button deletes a prompt after confirmation. The toast that appears offers **Undo** for a few seconds.\n- Your draft — title, icon, tags, template, and variable values — is autosaved in the browser as you type and restored after a refresh or restart. If the browser cannot save (for example storage is full), PromptForge warns you, and warns again before closing with unsaved work.\n\n## Version history, compare, and restore\n\n- Every time you save over a prompt you already saved, the previous saved version — title, icon, tags, and the exact template text including whitespace — is kept in **Version history** under the editor. Up to 20 earlier versions are kept per prompt, newest first; older ones are dropped beyond that. Saving without changes creates no new version.\n- The library shows how many earlier versions a prompt has. Search only matches the current version, never old ones.\n- **Compare** shows a line-by-line diff between that saved version and the current editor text (so you can compare before saving, too): lines marked `−` exist only in the saved version, lines marked `+` exist only in the current editor, and title/tag/icon changes are summarized above the diff. Very long diffs show the first 1,000 lines with a note; the summary counts always cover the full text. Press **Close compare** or Escape to hide it.\n- **Restore** asks for confirmation (and first asks about unsaved editor changes), then makes that version the saved prompt. The version you replaced is kept in the history, and the toast offers **Undo**, so restoring is reversible. Your favorite state, prompt identity, and variable values are kept.\n- Versions are part of the prompt: **Export library** includes them in the backup, and **Import library** validates and restores them (invalid or duplicate versions are dropped; a version identical to the current prompt is not kept). **Duplicate** starts a clean history for the copy, while the original keeps its versions. Deleting a prompt deletes its versions too — Undo brings both back — and Delete all local data removes everything.\n- Versions use the same local storage as the library. Twenty versions of a very large template can fill browser storage; if a save fails, export a backup, then shorten the template or delete prompts you no longer need.\n\n## Variables\n\nWrite placeholders in the template and a form field appears for each one:\n\n- `{{name}}` — a plain text field. Names may contain letters (including accented and non-Latin letters), digits, spaces, underscores, and hyphens: `{{word count}}`, `{{café}}`.\n- `{{name:default value}}` — pre-filled with a default. Leave the field empty to use the default, or type to override it. Example: `Write {{length:150}} words.`\n- `{{name:choice one|choice two|choice three}}` — a dropdown. The first choice is used until you pick another. Example: `Tone: {{tone:clear|formal|playful}}.`\n- Variables whose names suggest long text (code, text, content, notes, error, and similar) get a multiline field.\n- The same variable used several times is filled everywhere from one field.\n- If you copy or export while plain variables are still empty, PromptForge lists them and asks whether to proceed with the placeholders left in.\n\n## Live preview and statistics\n\nThe Preview panel shows the finished prompt as you type, with filled values and remaining placeholders highlighted differently. Below it, character, word, and approximate token counts (labeled \"tokens (est.)\") help you judge length. The estimate is a rough heuristic — short words count as about one token, long words, numbers, punctuation, emoji, and CJK text are weighted differently — and real counts vary by AI model and tokenizer, so never use it for billing or exact context limits. It before pasting into an AI tool. For very large templates the preview display is truncated at 12,000 characters (with a note in the preview) so typing stays smooth; the statistics, the copied text, and the .txt export always cover the complete prompt exactly.\n\n## Copying and exporting one prompt\n\n- **Copy** (or Ctrl+Enter / Cmd+Enter) copies the filled prompt. If the browser blocks clipboard access, PromptForge tries a fallback method and, if that also fails, tells you honestly so you can select the preview text and copy manually.\n- **Export .txt** downloads the filled prompt as a text file named after its title.\n- Every successful copy is added to **Recent copies** (the last 12), with its title, tags, icon, and variable values. Click an entry to restore it into the editor — restoring a copy of a saved prompt reconnects it to that library entry, so saving updates the original instead of creating a duplicate. **Clear history** empties the list after confirmation.\n\n## Finding prompts\n\n- **Search** (Ctrl+K / Cmd+K) matches every word you type against titles, tags, and template text, best matches first. It searches both built-in templates and your prompts.\n- **Sort** orders My prompts by favorites first, recently updated, or title A–Z.\n- **★ Favorites** shows only your favorites.\n- Clicking a **tag chip** filters by that tag; **Clear filter** removes the filter. The result line under the controls states how many of your prompts match.\n- Very large libraries stay fast: at most 100 matches are rendered at once, with a note when more exist — refine the search to see the rest.\n\n## Import and export (backup and sharing)\n\n- **Export backup** (in the Preview panel, under Backup) downloads all your prompts, including their version history, as `promptforge-library.json`. Keep this file as your backup; it is also how you move your library to another browser or device.\n- **Import backup** reads a PromptForge export, a wrapped export from another tool (an object with a `prompts`, `library`, or `items` list), or a single prompt object. Imported entries are validated one by one: invalid entries are skipped, exact duplicates (same title and template) are ignored, fresh IDs are assigned, and limits apply (maximum 2 MB file, 1,000 entries per import, 5,000 prompts in the library). Your existing library is only replaced after the whole import validates and saves successfully, and the result message reports how many were imported, skipped, or ignored as duplicates. Import only files you trust; prompt text is always displayed as plain text, never executed.\n- **Delete all local data** removes your library, draft, history, theme, and Pro state from this browser after confirmation. Export a backup first if you may want the data again. This cannot be undone.\n\n## Pro & Support\n\n- **Everything in PromptForge today is free.** The library, variables, live preview, version history, backup import/export, and offline use are free with no account and no upgrade limits. The **★ Pro & Support** section (in the ☰ menu, or below the workbench) states this plainly so there is no confusion.\n- **PromptForge Pro is not available for purchase yet.** Planned Pro ideas — curated prompt packs by A.R.J, batch tools, and priority support — are listed as plans, not finished features. There is no price and no checkout, and nothing in the app can charge you.\n- **Sponsor and crypto payment are coming soon — placeholders only.** No sponsor page and no crypto wallet address have been published yet, so both buttons are disabled. Never send money or crypto to any address or page claiming to be PromptForge or A.R.J unless it is linked from this app or the official repository.\n- **License keys:** if A.R.J gave you a key (`PF-XXXX-XXXX-XXXX-XXXX`), the activation box checks its format locally so typing mistakes are caught early. License verification is not configured yet, so activation cannot complete today: your key is not stored, not sent anywhere, and checking it never charges you. When Pro launches, activation will verify the key with the license service and store only the verified entitlement on this device.\n- The section always shows your current status (for example \"Free plan\"). If stored Pro state is ever invalid or expired, PromptForge safely falls back to the free plan; your library and data are never affected. **Remove Pro state from this device** and **Delete all local data** both clear it.\n\n## Themes, keyboard, and accessibility\n\n- The ☀️/🌙 button toggles the dark glossy-black FORGE theme and a light theme; your choice is remembered.\n- Shortcuts: Ctrl/Cmd+Enter copies, Ctrl/Cmd+S saves, Ctrl/Cmd+K focuses library search, Escape closes the menu or guide.\n- All actions are real buttons reachable by keyboard with a visible gold focus ring, touch targets are at least 44 pixels, layouts wrap instead of overflowing on narrow phones (down to 320 pixels) and at large browser font sizes, very long variable names wrap inside their field, and animations respect your system's reduced-motion setting: with reduced motion on, entrance, exit, and hover animations and smooth scrolling are turned off throughout the app, including the menu, guide, and toasts.\n- Browser Back returns to the previous editor state or panel inside PromptForge; it does not discard unsaved changes without asking.\n\n## Data safety and privacy\n\n- Everything is stored locally in your browser (`localStorage`): library with version history, draft, recent copies, theme, and any Pro entitlement state. Nothing is sent to a server, and there are no accounts, ads, or analytics.\n- Stored and imported data are validated before use. If saved data is ever corrupted or invalid, PromptForge keeps a quarantined backup copy instead of silently overwriting it, tells you which data was affected, and starts from a safe state.\n- You can keep PromptForge open in more than one tab: library, recent copies, theme, and Pro state update across tabs. If another tab saves a different draft while you have unsaved work, PromptForge warns you and pauses autosave in this tab so neither draft is silently lost — use the toast action to load the other tab's draft, or keep editing here to make this tab's draft the saved one.\n- Local storage is limited (typically a few megabytes per site). If saving fails because storage is full, export your library, then delete prompts or history you no longer need.\n- Clearing your browser's site data deletes PromptForge data too — export a backup regularly if your library matters.\n\n## Offline use and updates\n\nAfter the first load, the app shell (page, styles, scripts, and guide) is cached by a service worker, so PromptForge opens and works without a network connection. Icons are cached best-effort: a missing icon can never block offline use. When a new version is available, a message offers a reload to update. Offline support needs a secure context (HTTPS or localhost); opening the file directly still works for editing, but installation and offline caching may not.\n\n## Troubleshooting\n\n- **My draft disappeared.** Check Recent copies and My prompts first. A draft is only replaced after you confirm discarding unsaved changes, restore history, or delete all local data. If the browser cleared site data, restore from your exported backup via Import backup.\n- **Copy failed.** Some browsers block clipboard access in insecure contexts or when the page is not focused. Click into the page and try again, or select the preview text and copy manually.\n- **Import was rejected.** Check the file is JSON, under 2 MB, and contains prompts with a title and template. The message reports skipped and duplicate counts.\n- **Save failed / storage full.** Export your library, then delete old prompts (their versions go too), clear history, or free browser storage.\n- **My license key did not activate Pro.** That is expected today: Pro is not available yet and license verification is not configured, so a well-formed key only passes the format check. Nothing was stored or charged, and every current feature remains free. Do not buy a \"PromptForge Pro\" key from anyone — A.R.J has not started selling Pro.\n- **An earlier version is missing.** Only the 20 newest earlier versions per prompt are kept, and only saves over an already-saved prompt create versions — unsaved draft edits and recent copies are separate. Check Recent copies for copied text.\n- **A variable field is missing.** Check the placeholder syntax: `{{name}}`, `{{name:default}}`, or `{{name:a|b}}`. Names cannot contain characters such as `.`, `!`, or `:`.\n- **The installed app looks outdated.** Reload once while online so the service worker can fetch the new version, then reopen the app.\n\n## License\n\nPromptForge is proprietary software. Copyright (c) A.R.J. All rights reserved. No use, copying, modification, distribution, sublicensing, or sale is permitted without prior written permission from A.R.J. See the `LICENSE` file in the repository at https://github.com/ARJ-CODEX/promptforge (A.R.J on GitHub: https://github.com/ARJ-CODEX).\n\nA.R.J\n";
  const style = document.createElement("style");
  style.textContent = `
    .arj-guide-button{min-height:44px;padding:0 14px;white-space:normal;overflow-wrap:anywhere;max-width:100%;border:1px solid #d4af37;border-radius:10px;background:#08080b;color:#f2c94c;font:700 .875rem system-ui;cursor:pointer;transition:transform .18s ease,background .18s ease}
    .arj-guide-button:hover{transform:translateY(-2px);background:#160006}
    .arj-guide-button:focus-visible{outline:3px solid #d4af37;outline-offset:2px}
    .arj-guide-floating{position:fixed;right:16px;bottom:16px;z-index:9998;box-shadow:0 10px 30px #0009}
    .arj-guide-backdrop{position:fixed;inset:0;z-index:9999;background:#000c;display:grid;place-items:center;padding:10px;box-sizing:border-box;animation:arjGuideFadeIn .2s ease-out}
    .arj-guide-backdrop.closing{animation:arjGuideFadeOut .18s ease-in both;pointer-events:none}
    .arj-guide-backdrop.closing .arj-guide-panel{animation:arjGuideOut .18s ease-in both}
    @keyframes arjGuideFadeIn{from{opacity:0}to{opacity:1}}
    @keyframes arjGuideFadeOut{from{opacity:1}to{opacity:0}}
    @keyframes arjGuideOut{from{opacity:1;transform:none}to{opacity:0;transform:translateY(10px) scale(.98)}}
    .arj-guide-panel{width:min(760px,100%);max-width:calc(100vw - 20px);box-sizing:border-box;max-height:min(92dvh,900px);overflow:auto;overflow-wrap:anywhere;background:#0b0b10;color:#f5f0df;border:1px solid #d4af37;border-radius:20px;padding:20px;box-shadow:0 24px 70px #000;animation:arjGuideIn .3s ease-out}
    @keyframes arjGuideIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
    .arj-guide-head{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;position:sticky;top:-20px;background:#0b0b10;padding:14px 0}
    .arj-guide-head button{min-height:44px;padding:6px 14px;flex:0 1 auto;max-width:100%;white-space:normal;overflow-wrap:anywhere;font:inherit;border-radius:999px;border:1px solid #d4af37;background:#160006;color:#f2c94c;font-weight:700;cursor:pointer}
    .arj-guide-head button:focus-visible{outline:3px solid #d4af37;outline-offset:2px}
    .arj-guide-body{white-space:pre-wrap;line-height:1.65;font:1rem system-ui;overflow-wrap:anywhere}
    @media(prefers-reduced-motion:reduce){.arj-guide-button,.arj-guide-backdrop,.arj-guide-panel{transition:none!important;animation:none!important}.arj-guide-button:hover{transform:none!important}}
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
  // Same reduced-motion query as app.js/style.css: one source of truth.
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function close() {
    if (!backdrop) return;
    const el = backdrop;
    backdrop = null;
    document.removeEventListener("keydown", onKey, true);
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
    // Exit motion mirrors the entrance; reduced motion removes the
    // dialog immediately. Focus/ARIA are already restored above.
    if (reducedMotionQuery.matches) { el.remove(); return; }
    el.classList.add("closing");
    setTimeout(() => el.remove(), 190);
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
    title.style.cssText = "flex:1 1 8em;min-width:0;text-align:center;overflow-wrap:anywhere";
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
