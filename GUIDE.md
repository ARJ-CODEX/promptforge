# PromptForge User Guide

PromptForge is an offline prompt-engineering workbench by A.R.J, published under the FORGE brand. You write reusable prompt templates once, fill in their variables each time, preview the finished prompt live, and copy it into any AI chat or tool. There is no account, no API key, and no tracking: your library, draft, and history stay in your own browser.

<!-- download-status:start -->
## Download

**Current version:** 1.0.0 (development version on `main`)

**Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/promptforge/releases)

No GitHub Release has been published for this app yet, so there is no official installer to download from that page today. The link is kept here so the first official release is easy to find.

| Platform | Availability | Install |
| --- | --- | --- |
| Android | No native APK; installable PWA | Open the official web app linked in this repository, then use the browser menu to install or add it to the home screen. |
| Windows | No native installer; installable PWA | Open the official web app linked in this repository, then use the browser install button if offered. |
| Linux | No native package; installable PWA | Open the official web app linked in this repository, then use the browser install button if offered. |

### Verify before installing

- Download only from the official GitHub Releases page above.
- When release assets are published, verify the SHA-256 checksum if a checksum file is provided with that release. No checksum is claimed here for an unpublished or older asset.
- Android release signing and Windows code signing require owner signing material. Until a release explicitly states otherwise, treat Android builds as debug-signed or unsigned and Windows builds as unsigned; operating-system warnings may appear.
- See [CHANGELOG.md](CHANGELOG.md) for version history and update notes. Back up or export your data before updating when the app provides an export option.
<!-- download-status:end -->

## Getting started

- Open PromptForge in a modern browser. No installation or build step is required. On your first visit, a short "Start in 3 steps" note in the Editor explains the flow; it disappears once you save your first prompt.
- After the first successful load over HTTPS (or localhost), PromptForge works offline and can be installed as an app from the browser menu ("Install app" / "Add to Home Screen"), where the browser supports it.
- The Editor panel is first on phones; on desktop you see Library, Editor, and Preview side by side.
- Use the ☰ menu in the header to jump between Editor, Library, Preview & history, Version history, and Pro & Support, start a new prompt, open this guide, or go Back. Every panel also has its own Back button. Press Escape to close the menu or this guide.

## Built-in templates

The Library panel lists built-in starter templates (code review, debugging, blog writing, email, concept explaining, image prompts, translation, and summarizing). Opening one loads an editable copy into the editor; the original template is never changed. Save your edited version to add it to My prompts.

## Creating and editing prompts

- **New Prompt** clears the editor for a fresh prompt. If the current draft has unsaved changes, PromptForge asks before replacing it.
- **Title** names the prompt (up to 80 characters).
- **Icon** is one emoji or short symbol shown next to the prompt in your library.
- **Tags** are comma-separated labels such as `coding, review`. Up to 12 tags per prompt. Tags are shown in the library, are searchable, and clicking a tag filters the library by it.
- **Template** is the prompt text itself, up to 100,000 characters. Your exact whitespace and indentation are preserved when you save, copy, and export.
- **Save** (or Ctrl+S / Cmd+S) stores the prompt in My prompts. Editing a saved prompt and saving again updates it in place and preserves its favorite state.
- **Save copy** in the editor saves an independent copy named "… copy" and switches the editor to that copy (saved and linked, not a dirty draft), so you can experiment without touching the original. The ⧉ button in the library duplicates a saved prompt without opening it.
- The star (☆/★) marks favorites; favorites can be shown first or filtered on their own.
- The ✕ button deletes a prompt after confirmation. The toast that appears offers **Undo** for a few seconds. If you delete the prompt currently in the editor, its text stays in the editor as an explicitly unsaved draft (never shown as saved) until you save it again or discard it.
- Your draft — title, icon, tags, template, and variable values — is autosaved in the browser as you type and restored after a refresh or restart. If the browser cannot save (for example storage is full), PromptForge warns you, and warns again before closing with unsaved work.

## Version history, compare, and restore

- Every time you save over a prompt you already saved, the previous saved version — title, icon, tags, and the exact template text including whitespace — is kept in **Version history** under the editor. Up to 20 earlier versions are kept per prompt, newest first; older ones are dropped beyond that. Saving without changes creates no new version.
- The library shows how many earlier versions a prompt has. Search only matches the current version, never old ones.
- **Compare** shows a line-by-line diff between that saved version and the current editor text (so you can compare before saving, too): lines marked `−` exist only in the saved version, lines marked `+` exist only in the current editor, and title/tag/icon changes are summarized above the diff. Very long diffs show the first 1,000 lines with a note; the summary counts always cover the full text. The compare view updates as you edit, so it always shows the current editor text. Press **Close compare** or Escape to hide it; keyboard focus returns to the Compare button.
- **Restore** asks for confirmation (and first asks about unsaved editor changes), then makes that version the saved prompt. The version you replaced is kept in the history, and the toast offers **Undo**, so restoring is reversible. Your favorite state, prompt identity, and variable values are kept.
- Versions are part of the prompt: **Export library** includes them in the backup, and **Import library** validates and restores them (invalid or duplicate versions are dropped; a version identical to the current prompt is not kept). **Duplicate** starts a clean history for the copy, while the original keeps its versions. Deleting a prompt deletes its versions too — Undo brings both back — and Delete all local data removes everything.
- Versions use the same local storage as the library. Twenty versions of a very large template can fill browser storage; if a save fails, export a backup, then shorten the template or delete prompts you no longer need.

## Variables

Write placeholders in the template and a form field appears for each one:

- `{{name}}` — a plain text field. Names may contain letters (including accented and non-Latin letters), digits, spaces, underscores, and hyphens: `{{word count}}`, `{{café}}`.
- `{{name:default value}}` — pre-filled with a default. Leave the field empty to use the default, or type to override it. Example: `Write {{length:150}} words.`
- `{{name:choice one|choice two|choice three}}` — a dropdown. The first choice is used until you pick another. Example: `Tone: {{tone:clear|formal|playful}}.`
- Variables whose names suggest long text (code, text, content, notes, error, and similar) get a multiline field.
- The same variable used several times is filled everywhere from one field.
- If you copy or export while plain variables are still empty, PromptForge lists them and asks whether to proceed with the placeholders left in.

## Live preview and statistics

The Preview panel shows the finished prompt as you type, with filled values and remaining placeholders highlighted differently. Below it, character, word, and approximate token counts (labeled "tokens (est.)") help you judge length. The estimate is a rough heuristic — short words count as about one token, long words, numbers, punctuation, emoji, and CJK text are weighted differently — and real counts vary by AI model and tokenizer, so never use it for billing or exact context limits. Use it only as a rough guide before pasting into an AI tool. For very large templates the preview display is truncated at 12,000 characters (with a note in the preview) so typing stays smooth; the statistics, the copied text, and the .txt export always cover the complete prompt exactly.

## Copying and exporting one prompt

- **Copy** (or Ctrl+Enter / Cmd+Enter) copies the filled prompt. If the browser blocks clipboard access, PromptForge tries a fallback method and, if that also fails, tells you honestly so you can select the preview text and copy manually.
- **Export .txt** downloads the filled prompt as a text file named after its title.
- Every successful copy is added to **Recent copies** (the last 12), with its title, tags, icon, and variable values. Click an entry to restore it into the editor — restoring a copy of a saved prompt reconnects it to that library entry, so saving updates the original instead of creating a duplicate. **Clear history** empties the list after confirmation.

## Finding prompts

- **Search** (Ctrl+K / Cmd+K) matches every word you type against titles, tags, and template text, best matches first. It searches both built-in templates and your prompts.
- **Sort** orders My prompts by favorites first, recently updated, or title A–Z.
- **★ Favorites** shows only your favorites.
- Clicking a **tag chip** filters by that tag; **Clear filter** removes the filter. The result line under the controls states how many of your prompts match.
- Very large libraries stay fast: at most 100 matches are rendered at once, with a note when more exist — refine the search to see the rest.

## Import and export (backup and sharing)

- **Export backup** (in the Preview panel, under Backup) downloads all your prompts, including their version history, as `promptforge-library.json`. Keep this file as your backup; it is also how you move your library to another browser or device.
- **Import backup** reads a PromptForge export, a wrapped export from another tool (an object with a `prompts`, `library`, or `items` list), or a single prompt object. Imported entries are validated one by one: invalid entries are skipped, exact duplicates (same title and template) are ignored, fresh IDs are assigned, and limits apply (maximum 2 MB file, 1,000 entries per import, 5,000 prompts in the library). Your existing library is only replaced after the whole import validates and saves successfully, and the result message reports how many were imported, skipped, or ignored as duplicates. Import only files you trust; prompt text is always displayed as plain text, never executed.
- **Delete all local data** removes your library, draft, history, theme, quarantined copies, and Pro state from this browser after confirmation. A small deletion marker is kept so other open PromptForge tabs pause and ask instead of silently bringing deleted data back or losing their unsaved work. Export a backup first if you may want the data again. This cannot be undone.

## Pro & Support

- **Everything in PromptForge today is free.** The library, variables, live preview, version history, backup import/export, and offline use are free with no account and no upgrade limits. The **★ Pro & Support** section (in the ☰ menu, or below the workbench) states this plainly so there is no confusion.
- **PromptForge Pro is not available for purchase yet.** Planned Pro ideas — curated prompt packs by A.R.J, batch tools, and priority support — are listed as plans, not finished features. There is no price and no checkout, and nothing in the app can charge you.
- **Sponsor and crypto payment are coming soon — placeholders only.** No sponsor page and no crypto wallet address have been published yet, so both buttons are disabled. Never send money or crypto to any address or page claiming to be PromptForge or A.R.J unless it is linked from this app or the official repository.
- **License keys:** if A.R.J gave you a key (`PF-XXXX-XXXX-XXXX-XXXX`), the activation box checks its format locally so typing mistakes are caught early. License verification is not configured yet, so activation cannot complete today: your key is not stored, not sent anywhere, and checking it never charges you. When Pro launches, activation will verify the key with the license service and store only the verified entitlement on this device.
- The section always shows your current status (for example "Free plan"). Stored Pro state alone can never activate Pro: editing browser storage to claim Pro is treated as unverifiable and ignored, because license verification is not configured. If stored Pro state is ever invalid or expired, PromptForge safely falls back to the free plan; your library and data are never affected. **Remove Pro state from this device** and **Delete all local data** both clear it.

## Themes, keyboard, and accessibility

- The ☀️/🌙 button toggles the dark glossy-black FORGE theme and a light theme; your choice is remembered.
- Shortcuts: Ctrl/Cmd+Enter copies, Ctrl/Cmd+S saves, Ctrl/Cmd+K focuses library search, Escape closes the menu, compare view, or guide. Shortcuts do not fire behind the open guide dialog, and closing the guide returns focus to where you opened it from.
- All actions are real buttons reachable by keyboard with a visible gold focus ring, touch targets are at least 44 pixels, layouts wrap instead of overflowing on narrow phones (down to 320 pixels) and at large browser font sizes, very long variable names wrap inside their field, and animations respect your system's reduced-motion setting: with reduced motion on, entrance, exit, and hover animations and smooth scrolling are turned off throughout the app, including the menu, guide, and toasts.
- Browser Back returns to the previous editor state or panel inside PromptForge; it does not discard unsaved changes without asking.

## Data safety and privacy

- Everything is stored locally in your browser (`localStorage`): library with version history, draft, recent copies, theme, and any Pro entitlement state. Nothing is sent to a server, and there are no accounts, ads, or analytics.
- Stored and imported data are validated before use. If saved data is ever corrupted or invalid, PromptForge keeps a quarantined copy instead of silently overwriting it, tells you which data was affected, and starts from a safe state. Quarantined copies are listed under **Backup → Quarantined data** in the Preview panel, where you can download them to inspect or recover text, or delete them. If storage is too full or blocked to keep a quarantined copy, PromptForge says so instead of claiming a backup exists.
- You can keep PromptForge open in more than one tab: library, recent copies, theme, and Pro state update across tabs, and library changes are applied to the newest saved library so one tab cannot overwrite another tab's newer prompts. If another tab saves a different draft while you have unsaved work, a persistent banner pauses autosave in this tab (typing alone does not overwrite the other draft) until you choose **Load other tab draft** or **Keep this tab's draft**. If data is deleted or corrupted in another tab, this tab likewise pauses and asks instead of resurrecting or overwriting it.
- Local storage is limited (typically a few megabytes per site). If saving fails because storage is full, export your library, then delete prompts or history you no longer need. If the browser blocks storage entirely, PromptForge still opens for that session only and shows a banner: export a backup before closing, or allow site data/storage and reload.
- Clearing your browser's site data deletes PromptForge data too — export a backup regularly if your library matters.

## Offline use and updates

After the first load, the app shell (page, styles, scripts, and guide) is cached by a service worker, so PromptForge opens and works without a network connection. Icons are cached best-effort: a missing icon can never block offline use. When a new version is available, a message offers a reload to update. Offline support needs a secure context (HTTPS or localhost); opening the file directly still works for editing, but installation and offline caching may not.

## Troubleshooting

- **My draft disappeared.** Check Recent copies and My prompts first. A draft is only replaced after you confirm discarding unsaved changes, restore history, or delete all local data. If the browser cleared site data, restore from your exported backup via Import backup.
- **Copy failed.** Some browsers block clipboard access in insecure contexts or when the page is not focused. Click into the page and try again, or select the preview text and copy manually.
- **Import was rejected.** Check the file is JSON, under 2 MB, and contains prompts with a title and template. The message reports skipped and duplicate counts.
- **Save failed / storage full.** Export your library, then delete old prompts (their versions go too), clear history, or free browser storage. The line above the editor buttons always shows when autosave is paused or failing.
- **A banner says data was deleted or corrupted in another tab.** Nothing in this tab has been overwritten yet. Choose whether to keep this tab's work or match the other tab; saving stays paused until you choose.
- **My license key did not activate Pro.** That is expected today: Pro is not available yet and license verification is not configured, so a well-formed key only passes the format check. Nothing was stored or charged, and every current feature remains free. Do not buy a "PromptForge Pro" key from anyone — A.R.J has not started selling Pro.
- **An earlier version is missing.** Only the 20 newest earlier versions per prompt are kept, and only saves over an already-saved prompt create versions — unsaved draft edits and recent copies are separate. Check Recent copies for copied text.
- **A variable field is missing.** Check the placeholder syntax: `{{name}}`, `{{name:default}}`, or `{{name:a|b}}`. Names cannot contain characters such as `.`, `!`, or `:`.
- **The installed app looks outdated.** Reload once while online so the service worker can fetch the new version, then reopen the app.

## Bug reports and contributor credit

A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the contributor's chosen display name and GitHub profile may be listed in `CONTRIBUTORS.md` and linked from the README or guide.

Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit.

Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See `CONTRIBUTING.md` for the reporting and opt-in process.

## License

PromptForge is proprietary software. Copyright (c) A.R.J. All rights reserved. No use, copying, modification, distribution, sublicensing, or sale is permitted without prior written permission from A.R.J. See the `LICENSE` file in the repository at https://github.com/ARJ-CODEX/promptforge (A.R.J on GitHub: https://github.com/ARJ-CODEX).

A.R.J
