# Changelog

All notable changes to PromptForge are documented here.

## Unreleased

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
