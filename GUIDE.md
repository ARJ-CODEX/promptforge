# PromptForge User Guide

PromptForge is an offline prompt-engineering workbench by A.R.J, published under the FORGE brand. You write reusable prompt templates once, fill in their variables each time, preview the finished prompt live, and copy it into any AI chat or tool. There is no account, no API key, and no tracking: your library, draft, and history stay in your own browser.

## Getting started

- Open PromptForge in a modern browser. No installation or build step is required.
- After the first successful load over HTTPS (or localhost), PromptForge works offline and can be installed as an app from the browser menu ("Install app" / "Add to Home Screen"), where the browser supports it.
- The Editor panel is first on phones; on desktop you see Library, Editor, and Preview side by side.
- Use the ☰ menu in the header to jump between Editor, Library, and Preview & history, start a new prompt, open this guide, or go Back. Every panel also has its own Back button. Press Escape to close the menu or this guide.

## Built-in templates

The Library panel lists built-in starter templates (code review, debugging, blog writing, email, concept explaining, image prompts, translation, and summarizing). Opening one loads an editable copy into the editor; the original template is never changed. Save your edited version to add it to My prompts.

## Creating and editing prompts

- **New Prompt** clears the editor for a fresh prompt. If the current draft has unsaved changes, PromptForge asks before replacing it.
- **Title** names the prompt (up to 80 characters).
- **Icon** is one emoji or short symbol shown next to the prompt in your library.
- **Tags** are comma-separated labels such as `coding, review`. Up to 12 tags per prompt. Tags are shown in the library, are searchable, and clicking a tag filters the library by it.
- **Template** is the prompt text itself, up to 100,000 characters. Your exact whitespace and indentation are preserved when you save, copy, and export.
- **Save** (or Ctrl+S / Cmd+S) stores the prompt in My prompts. Editing a saved prompt and saving again updates it in place and preserves its favorite state.
- **Duplicate** (⧉ in the library, or the Duplicate button in the editor) saves an independent copy named "… copy", so you can experiment without touching the original.
- The star (☆/★) marks favorites; favorites can be shown first or filtered on their own.
- The ✕ button deletes a prompt after confirmation. The toast that appears offers **Undo** for a few seconds.
- Your draft — title, icon, tags, template, and variable values — is autosaved in the browser as you type and restored after a refresh or restart. If the browser cannot save (for example storage is full), PromptForge warns you, and warns again before closing with unsaved work.

## Variables

Write placeholders in the template and a form field appears for each one:

- `{{name}}` — a plain text field. Names may contain letters (including accented and non-Latin letters), digits, spaces, underscores, and hyphens: `{{word count}}`, `{{café}}`.
- `{{name:default value}}` — pre-filled with a default. Leave the field empty to use the default, or type to override it. Example: `Write {{length:150}} words.`
- `{{name:choice one|choice two|choice three}}` — a dropdown. The first choice is used until you pick another. Example: `Tone: {{tone:clear|formal|playful}}.`
- Variables whose names suggest long text (code, text, content, notes, error, and similar) get a multiline field.
- The same variable used several times is filled everywhere from one field.
- If you copy or export while plain variables are still empty, PromptForge lists them and asks whether to proceed with the placeholders left in.

## Live preview and statistics

The Preview panel shows the finished prompt as you type, with filled values and remaining placeholders highlighted differently. Below it, character, word, and approximate token counts (roughly one token per four characters) help you judge length before pasting into an AI tool. The preview, the copied text, and the .txt export are identical.

## Copying and exporting one prompt

- **Copy** (or Ctrl+Enter / Cmd+Enter) copies the filled prompt. If the browser blocks clipboard access, PromptForge tries a fallback method and, if that also fails, tells you honestly so you can select the preview text and copy manually.
- **.txt** downloads the filled prompt as a text file named after its title.
- Every successful copy is added to **Recent copies** (the last 12), with its title, tags, icon, and variable values. Click an entry to restore it into the editor — restoring a copy of a saved prompt reconnects it to that library entry, so saving updates the original instead of creating a duplicate. **Clear history** empties the list after confirmation.

## Finding prompts

- **Search** (Ctrl+K / Cmd+K) matches every word you type against titles, tags, and template text, best matches first. It searches both built-in templates and your prompts.
- **Sort** orders My prompts by favorites first, recently updated, or title A–Z.
- **★ Favorites** shows only your favorites.
- Clicking a **tag chip** filters by that tag; **Clear filter** removes the filter. The result line under the controls states how many of your prompts match.
- Very large libraries stay fast: at most 100 matches are rendered at once, with a note when more exist — refine the search to see the rest.

## Import and export (backup and sharing)

- **Export library** downloads all your prompts as `promptforge-library.json`. Keep this file as your backup; it is also how you move your library to another browser or device.
- **Import library** reads a PromptForge export, a wrapped export from another tool (an object with a `prompts`, `library`, or `items` list), or a single prompt object. Imported entries are validated one by one: invalid entries are skipped, exact duplicates (same title and template) are ignored, fresh IDs are assigned, and limits apply (maximum 2 MB file, 1,000 entries per import, 5,000 prompts in the library). Your existing library is only replaced after the whole import validates and saves successfully, and the result message reports how many were imported, skipped, or ignored as duplicates. Import only files you trust; prompt text is always displayed as plain text, never executed.
- **Delete all local data** removes your library, draft, history, and theme from this browser after confirmation. Export a backup first if you may want the data again. This cannot be undone.

## Themes, keyboard, and accessibility

- The ☀️/🌙 button toggles the dark glossy-black FORGE theme and a light theme; your choice is remembered.
- Shortcuts: Ctrl/Cmd+Enter copies, Ctrl/Cmd+S saves, Ctrl/Cmd+K focuses library search, Escape closes the menu or guide.
- All actions are real buttons reachable by keyboard with a visible gold focus ring, touch targets are at least 44 pixels, and animations respect your system's reduced-motion setting.
- Browser Back returns to the previous editor state or panel inside PromptForge; it does not discard unsaved changes without asking.

## Data safety and privacy

- Everything is stored locally in your browser (`localStorage`): library, draft, recent copies, and theme. Nothing is sent to a server, and there are no accounts, ads, or analytics.
- Stored and imported data are validated before use. If saved data is ever corrupted, PromptForge keeps a quarantined backup copy instead of silently overwriting it, and starts from a safe empty state.
- Local storage is limited (typically a few megabytes per site). If saving fails because storage is full, export your library, then delete prompts or history you no longer need.
- Clearing your browser's site data deletes PromptForge data too — export a backup regularly if your library matters.

## Offline use and updates

After the first load, the app shell (page, styles, scripts, guide, and icons) is cached by a service worker, so PromptForge opens and works without a network connection. When a new version is available, a message offers a reload to update. Offline support needs a secure context (HTTPS or localhost); opening the file directly still works for editing, but installation and offline caching may not.

## Troubleshooting

- **My draft disappeared.** Check Recent copies and My prompts first. A draft is only replaced after you confirm discarding unsaved changes, restore history, or delete all local data. If the browser cleared site data, restore from your exported backup via Import library.
- **Copy failed.** Some browsers block clipboard access in insecure contexts or when the page is not focused. Click into the page and try again, or select the preview text and copy manually.
- **Import was rejected.** Check the file is JSON, under 2 MB, and contains prompts with a title and template. The message reports skipped and duplicate counts.
- **Save failed / storage full.** Export your library, then delete old prompts, clear history, or free browser storage.
- **A variable field is missing.** Check the placeholder syntax: `{{name}}`, `{{name:default}}`, or `{{name:a|b}}`. Names cannot contain characters such as `.`, `!`, or `:`.
- **The installed app looks outdated.** Reload once while online so the service worker can fetch the new version, then reopen the app.

## License

PromptForge is proprietary software. Copyright (c) A.R.J. All rights reserved. No use, copying, modification, distribution, sublicensing, or sale is permitted without prior written permission from A.R.J. See the `LICENSE` file in the repository.

A.R.J
