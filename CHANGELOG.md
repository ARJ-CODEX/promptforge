# Changelog

All notable changes to PromptForge are documented here.

## Unreleased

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
