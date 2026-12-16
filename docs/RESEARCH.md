# PromptForge Research Notes

Research recorded before the deep bug-hunt and completion pass. Sources were
consulted to decide fixes and features; decisions are listed with the source
that supports them. PromptForge remains dependency-free and offline-first, so
only patterns that fit a local single-page PWA were adopted.

## Standards and platform guidance

- **Web app manifest and icons.** Installable PWAs need a manifest with a
  name, `start_url`, a standalone display mode, and 192×192 plus 512×512 PNG
  icons; a maskable icon keeps its artwork inside the central safe zone so
  launcher masks do not crop it. Icon `src`, `sizes`, and `type` must describe
  the actual file.
  - https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/manifest
  - https://compile7.org/decompile/progressive-web-app-development-guide
  - https://ghalumyan.dev/learn/pwa-service-workers
  - Decision: the manifest previously declared `icon.svg` as
    `image/png` at 192/512/maskable sizes, and the document head pointed the
    PNG and Apple touch icons at the SVG. Both now reference the real
    `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, and
    `apple-touch-icon.png` files, plus `favicon.ico` and the SVG.
- **Service worker app shell.** The install step precaches the offline shell;
  navigations are network-first with a cached fallback, and static assets can
  use stale-while-revalidate. Old caches are deleted on activate, and the
  cache name is bumped when shell files change.
  - https://ghalumyan.dev/learn/pwa-service-workers
  - https://we.inc/guides/progressive-web-app
  - Decision: `guide.js` and `icon.png` were missing from the precache, so the
    in-app guide would have failed offline. The shell now lists every local
    file the page loads, the cache moved to `promptforge-v3` (later `promptforge-v4` when versioning changed the shell), and offline
    misses return an explicit 503 response instead of resolving to
    `undefined`.
- **Clipboard.** `navigator.clipboard.writeText()` requires a secure context
  and can reject with `NotAllowedError`; a fallback and an honest failure
  message are required.
  - https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText
  - Decision: keep the async clipboard path with the legacy fallback, restore
    focus after the fallback, and never report success when both fail.
- **Accessibility (WCAG 2.2).** Focus must stay visible and not be obscured,
  pointer targets should be at least 24×24 CSS pixels (44×44 is the safer
  touch default), and keyboard operation must cover every action.
  - https://www.w3.org/TR/2023/CRD-WCAG22-20230517/
  - https://www.tareksec.dev/notes/ai-design-mvecctfg-1qal
  - Decision: all icon actions are 44×44 buttons with labels, focus is
    restored after list re-renders, the guide dialog traps Tab and returns
    focus, the menu closes on focus-out and Escape, and the floating Guide
    button moved into the header so it no longer covers the mobile Back
    button.
- **XSS prevention.** Untrusted text (stored, imported, or typed) must be
  rendered as text or context-encoded; `innerHTML` sinks need escaped input,
  and a Content Security Policy is a second line of defense.
  - https://owasp.0x6a03448f4d.com/labs/web/OWASP-Web/07-Cross-Site-Scripting/prevention.html
  - https://kayavak.com/software-engineering/the-web-frontend/ch28
  - Decision: library/history/guide rendering already used `textContent`; the
    preview escapes before highlighting. A restrictive CSP meta
    (`default-src 'self'`, `object-src 'none'`, `form-action 'none'`) and a
    `no-referrer` policy were added. Variable values are stored in
    null-prototype objects so a variable named `__proto__` cannot pollute
    prototypes or silently lose its value.

## Competitor and category review

Prompt managers commonly charge for, or gate behind accounts, features that
PromptForge can provide locally for free:

- Variable forms with defaults and choice dropdowns
  (https://www.promptlibraryplus.com/blog/best-ai-prompt-manager-tools-compared,
  https://medium.com/@anshulsoni2010/ai-prompt-library-organize-and-reuse-your-prompts-cb05296c7b6b).
  Decision: added `{{name:default}}` and `{{name:a|b|c}}` syntax; built-in
  templates now demonstrate both. Existing `{{name}}` templates are unchanged.
- Tags, favorites, and fast search by title, tag, and body text
  (https://savemyprompts.net/blog/best-prompt-management-tools,
  https://effecthub.net/blog/prompt-management-tools-guide).
  Decision: added ranked multi-token search, favorites-only filter, tag-chip
  filtering, and sorting (favorites / recently updated / title). Rendering is
  capped at 100 rows with an explanatory note so a 5,000-prompt library does
  not jank while typing.
- Version history and rollback in team/cloud tools
  (https://effecthub.net/blog/prompt-management-tools-guide).
  Decision (revised in the versioning re-check pass): local versioning does
  not need accounts — each saved prompt now keeps up to 20 exact snapshots
  of previously saved content in the same validated local storage, with a
  signed line diff (bounded LCS; huge inputs fall back to removed/added
  blocks after prefix/suffix trimming so the tab cannot freeze), reversible
  restore with Undo, and versions included in export/import backup. The cap
  exists because local storage is only a few megabytes; storage failures
  remain honest and non-destructive. Recent-copy history and
  duplicate-before-editing remain as complementary tools.
- Import/export and portability to avoid lock-in
  (https://www.promptlibraryplus.com/blog/best-ai-prompt-manager-tools-compared).
  Decision: export stays a plain JSON array (older PromptForge versions can
  still import it), while import also accepts wrapped exports
  (`{prompts|library|items: [...]}`) and single prompt objects from other
  tools, still fully validated and deduplicated.

## Data-safety decisions

- Templates longer than the 100,000-character storage limit were previously
  saved by the editor and then silently dropped on reload by validation.
  Saving now rejects oversized templates with an explanation instead.
- Copy, .txt export, and save preserve exact whitespace; only emptiness
  checks trim. The preview no longer adds `<br>` on top of
  `white-space: pre-wrap`, which doubled every line break.
- Corrupt local data is quarantined under a `.corrupt-backup` key before any
  overwrite, storage warnings re-arm after a later success, delete-all
  cancels pending draft timers so data cannot be recreated, and closing the
  page only warns when the autosave actually failed.
- Browser Back only traverses history entries PromptForge itself pushed, and
  restoring a previous editor snapshot asks before discarding unsaved work.

## Limitations kept deliberately

- No accounts, cloud sync, team sharing, AI evaluation, or direct
  send-to-chat links: they need servers, keys, or third-party terms that do
  not fit the offline, no-tracking design. The roadmap records prepared-prompt links as future work; the diff view shipped with local versioning.
- Token counts remain an estimate (about four characters per token) and are
  labeled with `~`.
