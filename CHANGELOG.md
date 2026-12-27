# Changelog

Official downloads: https://github.com/ARJ-CODEX/promptforge/releases

All notable changes to PromptForge are documented here.

## [1.0.4] - 2026-12-27

- Removed the standalone author-credit text from the interface; the © A.R.J line under the A.R.J link icons remains. Service worker cache updated.

## [1.0.3] - 2026-12-26

- Added the A.R.J link icons (GitHub, A.R.J apps home, and coffee donate) in the menu/sidebar and fixed bottom footer where the layout allows, with the official donate page for voluntary support.

## [1.0.2] - 2026-12-19

- Fixed offline shell missing locale-en.js (cache promptforge-v11), Android Back now closes the guide, removed backdrop blur from the exit dialog, and hardened multi-tab restore saving.
- Reliability and data-safety fixes from the final review rounds: capped filled-prompt expansion with truncation warnings, import history timestamps clamped, oversized drafts survive refresh, corrected Back history model, truly modal exit dialog, variable limits, lossless import round-trip, and service-worker navigation hardening.

## [1.0.1] - 2026-12-17

- Back law: Back on the main screen and closing the desktop window now ask Stay or Exit first, with a clear warning when unsaved work or a running operation would be lost. Internal Back stays immediate unless a form has unsaved changes.

## [1.0.0] - 2026-12-16


- Added a prominent Download section near the top of the README and guide with version 1.0.0, honest platform availability, official GitHub Releases link, install steps, checksum guidance, signing status, and changelog link.


- Added an opt-in contributor-credit policy for verified bug reporters, with consent, privacy, and anti-spam safeguards.

### Fixed (second MiniMax findings verification pass)

- Service-worker activation now deletes only `promptforge-*` caches and cache lookups match inside PromptForge's own cache, so other apps on the same origin keep their Cache Storage and can never be served as PromptForge. Cache bumped to `promptforge-v9`; icons remain best-effort precache (binary icon upload still pending, so installability on the live site depends on those files being published).
- Delete-all, draft conflicts, and corrupt cross-tab data no longer collapse to last-writer-wins: a deletion epoch plus persistent banners pause saving in other/stale tabs until the user explicitly keeps or discards that tab's work, typing alone never resolves a draft conflict, and the editor always shows when autosave is paused or failing.
- Whole-library writes re-read the newest stored library/history first, so a stale tab cannot overwrite another tab's newer prompts; corrupt or shape-invalid cross-tab values are quarantined and surfaced instead of ignored.
- Compare view refreshes as the editor changes (never a stale diff labeled "current editor") and closing it returns focus to its Compare button. Save copy now switches the editor to the saved copy, linked and clean. Deleting the prompt being edited leaves its text as an explicitly unsaved draft, and delete moves focus to the next prompt instead of `<body>`.
- Stored Pro state can no longer be forged from local storage: while license verification is not configured, every stored Pro claim is unverifiable and the free plan applies; the UI never calls local state "verified".
- Quarantined corrupt data is recoverable in the UI (Backup → Quarantined data: download or delete), earlier quarantined copies are not overwritten, and a failed quarantine backup write is reported honestly instead of claimed as kept.
- Guide dialog: Escape/shortcuts no longer leak to the app behind it, focus returns to a visible opener (including when opened from the menu), and the guide text is keyboard-focusable. Toasts announce through a dedicated live region in reading order.
- All touch targets are at least 44px (including Copy and small buttons on mobile, tag filters as real buttons outside the open-prompt button, footer links, and the title field) and no visible text is below 12px.
- Blocked browser storage no longer prevents boot: PromptForge runs session-only with a persistent banner and export action.
- Fixed an incomplete sentence in the guide's token-estimate paragraph and regenerated the in-app guide from `GUIDE.md`.
- Browser performance checks now measure until the debounced search/preview actually renders instead of timing an empty wait.
### Fixed (MiniMax findings verification pass)

- Service worker no longer uses one atomic `cache.addAll` for the whole shell: required files precache, icons are best-effort (`Promise.allSettled`), navigation is cache-first with background refresh, and the cache is bumped to `promptforge-v7`. One missing icon previously meant no service worker and no offline mode at all.
- Horizontal overflow on narrow phones and at large font sizes: the header, panel heading rows (including the Pro panel Back button at 320px), guide dialog header, editor meta row, and toast now wrap instead of pushing controls off-screen; breakpoints use `em` so large browser font settings stack panels earlier. Very long variable names and preview text wrap with `overflow-wrap: anywhere` instead of expanding the page.
- Toasts render above the guide dialog instead of hiding underneath it.
- Multi-tab safety: library, history, theme, and Pro state sync across tabs via the `storage` event; a conflicting draft from another tab warns and pauses autosave instead of being silently clobbered.
- Corrupt or shape-invalid saved data now produces a specific notice naming the affected data (the quarantined backup already existed); it is no longer reported as "storage full" or dropped silently.
- Token count is a labeled estimate (`tokens (est.)`) using a word/number/punctuation/CJK-aware heuristic instead of a flat characters/4, with the guide and README stating that real counts vary by model tokenizer.
- README topics line is labeled as suggested repository topics, since topics are set in GitHub settings and cannot be declared from the README.

### Fixed (animation and performance audit pass)

- List entrance motion no longer replays for every row on every render: at most the first 12 rows animate (transform/opacity only, short stagger), and only on the first render or a discrete view change (sort, favorites, or tag filter). Search typing, favorite toggles, saves, and editor loads do not replay it; identical library/version re-renders are skipped entirely. History animates at most 6 rows on load and only the new row after a copy; version rows animate at most 8 when the viewed prompt's versions change.
- Removed the large-area `backdrop-filter: blur(14px)` from all panels in favor of a solid glossy panel background, eliminating per-scroll blur compositing while keeping the FORGE identity.
- Removed `content-visibility` from library/history/version rows: variable row heights (tags, version badges) made the fixed intrinsic-size estimate jump the scrollbar. Lists are already bounded (100 / 12 / 20 rows), so plain layout is stable and fast.
- Large-template preview and search no longer create long tasks while typing: preview is a single capped pass (12,000 displayed characters with an explicit truncation note; statistics, copy, and export remain exact and complete) built from text nodes instead of `innerHTML`, identical renders are skipped, very large templates are debounced, and the variable form is not reparsed on title/tag/icon keystrokes. Search is debounced (120 ms), scans template text with literal patterns instead of lowercasing a full copy of every template per keystroke, and text statistics count words without copying/splitting the whole text.
- Exit motion added for the navigation menu, guide dialog, compare (diff) panel, and toasts, mirroring their entrances with transform/opacity; focus and ARIA state still update immediately.
- Reduced motion is unified: one CSS block at the end of `style.css` (plus the matching guide block) removes all nonessential animation, transition, hover transform, and smooth scrolling, and JS reads the same media query for scroll behavior, entrance assignment, and exit timing.
- Service-worker cache bumped to `promptforge-v6`. Guide and README document the preview truncation; automated and Chromium checks cover entrance limits, exit motion, reduced motion, and large-template/large-library responsiveness.

### Added (Pro/Support follow-up pass)

- Clear **★ Pro & Support** section (☰ menu, footer, and below the workbench): every current feature is stated as free and fully useful, Pro is stated as planned and not available for purchase yet, and nothing in the app can take payment.
- Entitlement/feature-flag architecture in `core.js`: a single `FEATURES` registry (free-available vs pro-planned), `COMMERCE` placeholders only (no payment provider, sponsor URL, or crypto wallet), `validateEntitlementState` (stored Pro state re-validated on load; invalid/expired safely falls back to free), and `resolveFeatureFlags`/`hasFeature` (planned features always off until shipped; free features always on).
- License-key activation UI with honest state validation: local `PF-XXXX-XXXX-XXXX-XXXX` format checking only, because license verification is not configured; a well-formed key is reported as unverifiable, is cleared from the page, and is never stored or sent. Current plan status is always visible; Pro state can be removed from the device and is cleared by Delete all local data.
- Sponsor and crypto-payment controls are disabled "coming soon" placeholders with an anti-scam warning; no wallet address or sponsor link is published or invented.
- Guide (`GUIDE.md` + regenerated in-app guide) and README document the free/Pro boundary, placeholders, and license behavior. Service-worker cache bumped to `promptforge-v5`.


### Added (versioning re-check pass)

- Per-prompt version history: saving over a saved prompt keeps the previous version (title, icon, tags, exact template text) up to 20 versions per prompt, newest first, with no churn when nothing changed. Earlier versions are listed under the editor with a count in the library, reachable from the ☰ menu.
- Compare view: signed line-by-line diff (bounded LCS with a safe fallback for huge templates, display capped at 1,000 rows with full summary counts) between any saved version and the current editor text, including title/tag/icon changes. All version/diff text renders via `textContent`, never `innerHTML`.
- Safe restore: confirmation, unsaved-draft protection, atomic storage write with honest failure, the replaced version kept in history, and Undo. Favorite state, identity, creation time, and variable values are preserved.
- Versions travel with export/backup and are validated on import (hostile, duplicate, oversized, or current-identical versions dropped; fresh prompt IDs still assigned). Duplicate starts a clean history; legacy prompts without versions load unchanged.
- First-run clarity: a "Start in 3 steps" note in the Editor while the library is empty (hidden after the first save), clearer action labels (Save copy, Export .txt, Export/Import backup under a Backup heading), and per-panel Back buttons hidden on desktop where all panels are already visible, so the primary actions stand out. Search no longer re-sanitizes every tag list per keystroke, keeping large-library search responsive.
- Service-worker cache bumped to `promptforge-v4` for the changed app shell. Core tests grew from 25 to 29; the Chromium check now covers save-over versioning, compare, restore, Undo, hostile imported versions, and storage-full failure. The browser harness now uses a unique debugging port per run and always reaps Chromium, after a failed run was found leaving a zombie browser that later runs mistook for their own.

### Fixed (deep bug-hunt pass)

- Manifest and document head declared `icon.svg` as PNG/Apple touch icons; they now reference the real `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, and `favicon.ico` files.
- Service-worker precache was missing `guide.js` (and `icon.png`), so the in-app guide failed offline; cache bumped to `promptforge-v3` and offline misses return an explicit response instead of `undefined`.
- Empty toast was always visible as a red pill; it is now hidden until a message appears, and the empty library count badge no longer renders.
- Preview doubled every line break (`<br>` plus `white-space: pre-wrap`); preview, copy, export, and saved text are now identical, including intentional leading/trailing whitespace (copy/export/save previously trimmed).
- Templates over the 100,000-character storage limit could be saved and then silently dropped on reload; saving now rejects them with an explanation, and the library cap is enforced on save/duplicate.
- Restoring a recent copy lost tags, icon, and the link to the saved prompt; history now stores them and reconnects restores to the library entry.
- A variable named `__proto__` or `constructor` lost its value; variable values now use null-prototype objects. Length caps no longer split emoji into lone surrogates.
- Corrupt local data was overwritten by the next save; it is now quarantined under a `.corrupt-backup` key. Storage warnings re-arm after a later success.
- Delete-all could be undone by a pending debounced draft save or by closing the page; timers are cancelled and draft persistence is suppressed until new input.
- Browser Back could leave the app or discard unsaved edits silently; it now only traverses PromptForge history entries and asks before replacing a dirty draft. The brand link no longer reloads the page.
- Favorite/duplicate/delete re-renders dropped keyboard focus; focus is restored. The menu closes on focus-out, and the guide dialog traps Tab and returns focus.
- The floating Guide button covered the Back button on phones; it now sits in the header. Primary-button gradient darkened for text contrast, and a Content Security Policy plus `no-referrer` were added.

### Added (deep bug-hunt pass)

- Variable defaults and choices: `{{name:default}}` and `{{name:a|b|c}}` dropdowns (first choice is the default), Unicode variable names, and built-in templates demonstrating them, plus two new built-in templates (Bug Debugger, Text Summarizer).
- Duplicate prompts from the library or editor (previously claimed in the guide but missing), Undo after delete, and an editable prompt icon.
- Ranked multi-word search, favorites-only filter, tag-chip filtering with a clear-filter control, sorting (favorites / recently updated / title), a live result count, and a 100-row render cap so large libraries stay smooth.
- Import also accepts wrapped exports (`{prompts|library|items: [...]}`) and single prompt objects; export format is unchanged for backward compatibility.
- Keyboard shortcuts Ctrl/Cmd+S (save) and Ctrl/Cmd+K (search), created/updated timestamps on prompts, an update-ready toast for new service-worker versions, manifest shortcuts/categories, and a complete rewritten user guide in `GUIDE.md` and in the app (generated from the same source), with research recorded in `docs/RESEARCH.md`.

### Fixed

- Editing a saved prompt now preserves its favorite state, icon, and tags.
- Restoring recent copies and switching prompts now warns before discarding unsaved title, template, tag, or variable-value changes.
- Empty and title-only drafts restore correctly instead of being replaced by a demo template.
- Built-in templates consistently open as new drafts without retaining built-in IDs.
- Library import now validates every entry, ignores duplicates, enforces size/count limits, and only replaces local data after the complete import succeeds.
- Stored library, history, draft, and variable data are shape-validated for backward-compatible recovery from malformed local data.
- Local-storage quota and availability failures are reported instead of interrupting editing.
- Copying warns about missing variables and no longer reports success when both clipboard paths fail.
- Variable names containing spaces now receive valid label/input associations.

### Added

- Editable, searchable, visible prompt tags.
- Multiline fields for long variable values such as code and text.
- Clear-history and delete-all-local-data controls.
- Installable offline PWA support with a web app manifest, SVG icon, and service-worker app shell.
- Accessible navigation menu with Back/Close actions, panel back buttons, Escape handling, and browser-history restoration for editor snapshots.
- Keyboard-operable library/history items, visible delete controls, larger touch targets, and editor-first mobile ordering.
- Glossy black FORGE identity with shiny-gold secondary accents and red action accents.
- Smooth native panel, list, menu, button, and feedback transitions with reduced-motion support.
- Heavy Node regression and performance tests under `tests/`.

### Changed

- Replaced the previous brand-license template with the proprietary A.R.J License.
- Updated README claims, project structure, branding, and offline wording to match the implementation.
- Preview and search rendering are coalesced with `requestAnimationFrame`; draft persistence is debounced and variable fields are reused instead of rebuilt on every keystroke.
- Icons are transparent outside the brand frame, with glossy black only inside the frame.
