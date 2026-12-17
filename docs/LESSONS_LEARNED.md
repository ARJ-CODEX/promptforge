# Lessons Learned

This note records reusable lessons from the PromptForge audit and repair pass for future ARJO and FORGE applications.

## Audit findings

- A feature can appear complete while still losing user data at the edges: editing reset metadata, history restore skipped discard confirmation, and empty drafts were treated as missing drafts.
- Import code must assume hostile or malformed files. Checking only the outer array is not enough; every entry and nested field needs validation.
- A successful-looking toast is not proof of success. Clipboard, storage, import, and delete operations must check their actual result before updating state or reporting completion.
- Offline claims require an implementation: a manifest, icons, a versioned service worker, and an app shell that includes every local script and stylesheet.
- Brand compliance is more than a dark background. License text, README claims, color ratios, stale comments, badges, and old brand names all need a final consistency pass.

## Decisions

- Keep the app dependency-free and local-first. Shared pure logic lives in `core.js`, while browser-only DOM work stays in `app.js`.
- Preserve existing local-storage keys and data shapes where possible, but validate and sanitize them on load.
- Make imports atomic from the user's perspective: build and validate the complete next library first, then persist it once.
- Treat navigation as part of the product, not decoration: menus need Close, panels need Back, Escape should dismiss transient UI, and browser Back should restore the previous editor state where feasible.
- Use native CSS transitions and `requestAnimationFrame` for fluid motion and rendering. Avoid runtime CDNs and animation libraries that would weaken offline or privacy behavior.
- Respect `prefers-reduced-motion` in every animation system.

## Testing lessons

- Extract pure logic so import, storage, template, draft, and copy behavior can be tested heavily in Node without a browser.
- Test malformed data, duplicates, caps, quota failure, whitespace preservation, and honest failure paths—not only happy paths.
- Include static contract tests for offline files, navigation hooks, license text, brand tokens, reduced-motion CSS, and mobile ordering.
- Include a bounded performance workload for large templates and bulk imports so future changes do not quietly make the editor sluggish.

## Reusable checklist for ARJO/FORGE apps

1. Confirm the app uses exactly one brand and the correct glossy color hierarchy.
2. Confirm every visible string, comment, commit message, README, and license is English.
3. Use the proprietary A.R.J License; remove template instructions and encoding damage.
4. Validate stored and imported data before trusting it.
5. Guard every storage write and report failure honestly.
6. Protect unsaved work on every navigation path, including history, menus, Back, and Close.
7. Make primary actions keyboard-operable, visible on touch devices, and at least comfortably tappable.
8. Put the primary task first on mobile.
9. Make offline behavior real before claiming it.
10. Add regression and performance tests before considering the app complete.
- Icons are transparent outside the brand frame, with glossy black only inside the frame.

## User guide and distinct experience

- Keep the complete guide both in GitHub (`GUIDE.md`) and inside the app.
- Give each app a distinct menu/animation character when needed so apps do not feel repetitive.
- Record approved rules and lessons learned, then reuse them in later apps.

## Deep bug-hunt pass lessons

- Declared metadata must match real files: the manifest and head pointed PNG/Apple icons at an SVG, and the service-worker shell omitted `guide.js`. Static tests now cross-check manifest icons, head links, precache entries, and files on disk.
- An always-visible empty toast and an empty count badge show why screenshots at real phone/desktop sizes matter; both were invisible in code review.
- Rendering text twice (escaped HTML plus `<br>` over `pre-wrap`) doubled line breaks. Preview, copy, export, and storage must be byte-identical, including intentional whitespace.
- Validation limits must be enforced at write time, not only at load time, or oversized data is saved successfully and then silently dropped on reload.
- Hostile names are data too: `__proto__` as a variable name, emoji split by length caps, and corrupt JSON all need explicit handling and tests.
- Deletion must cancel pending timers and suppress autosave, or debounced persistence resurrects deleted data.
- Guide claims are features: the guide promised duplicate before the button existed. Generate the in-app guide from `GUIDE.md` so the two cannot drift, and test that they match.
- Large libraries need a render cap plus ranked search; rebuilding thousands of animated rows per keystroke is the real performance bug, not the search itself.

## Versioning re-check pass lessons

- "Recent copies" is not version history: users need per-prompt snapshots tied to the saved identity, taken at save-over time, or the version they replaced is gone. Snapshot the previous saved content, never the unsaved draft, and skip snapshots when nothing changed.
- Restore must be reversible by construction: the replaced content becomes the newest version, the write is atomic (build the next library, persist once, mutate state only on success), and Undo is offered. The same pattern already protected delete and import.
- A diff is a denial-of-service surface: naive LCS on two 5,000-line templates is 25M cells. Trim common prefix/suffix first, bound the DP table, fall back to exact removed/added blocks, and cap rendered rows while keeping summary counts exact.
- Version data is imported data: validate every nested version (shape, size, duplicate IDs, identity with current content) and render titles/templates only via `textContent`. Exact-text preservation must include versions, or restore silently changes whitespace.
- Backup completeness is a feature: if versions are not in the export, the backup is incomplete. Keep them inside the prompt object so the existing bare-array export stays backward compatible, and decide explicitly that duplicates start clean.
- Test harnesses can leave zombies too: a failed Chromium check left its browser alive on a fixed debugging port, and later runs silently connected to that stale browser and its old localStorage. Use a unique debugging port per run and reap the browser on every exit path, including failures.

## Pro/Support follow-up lessons

- Monetization UI must never fake a transaction: with no provider, wallet, or verification service configured, ship disabled placeholders, say so plainly, and make the free/paid boundary unambiguous so users are never confused about what is free.
- A license key typed into a client can only be format-checked locally; activation requires a verified entitlement from a license service. Never store or transmit the raw key, and clear it from the page after checking.
- Stored entitlement state is untrusted input like any other local data: re-validate it on load, expire it, and fall back to the free plan without touching user data. Client-side state is integrity-checked, never proof of purchase.
- One feature registry should drive gating, UI annotation, guide, and tests, with planned features flagged off until they actually ship — a plan must never render as an available feature.

## Animation and performance audit lessons

- Entrance animation on every row is a replay bug, not polish: any list that re-renders on search/save/filter will re-animate up to its render cap (here ~108 rows) unless entrance is opt-in, limited to the first few rows, and gated on an actual view change. Skipping identical re-renders (signature check) fixes the replay and the focus loss together.
- `backdrop-filter: blur()` over large panels is a per-scroll compositing tax. A solid panel background keeps the same identity for free; reserve blur, if ever, for small transient surfaces.
- `content-visibility: auto` only helps when the intrinsic-size estimate matches real row height. Variable-height rows (tags, badges) turn the estimate into scrollbar jumps; with bounded render caps, removing it is the stable choice.
- Preview/search hot paths must be measured at maximum data size (100k template, 5,000 prompts), not demo size: cap what the DOM lays out (with an honest truncation note while copy/export/stats stay exact), debounce typing-driven work, scan text in place instead of lowercasing copies, and never reparse the template for unrelated field keystrokes.
- Exit motion is part of the same system as entrance: menu, modal/guide, compare panel, and toast each need a mirrored exit, with focus/ARIA updating immediately and only the visual hide waiting. Reduced motion must be one CSS block plus one JS query, or fragments drift and some surfaces keep moving.

## MiniMax verification pass lessons

- `cache.addAll()` is atomic: precaching optional icons together with the required shell means one 404 disables the entire service worker. Split required vs optional precache (`Promise.allSettled` for optional) and make navigation cache-first so offline reload never waits on the network.
- "No overflow at 390px" proves nothing about 320px or 200% font size. Measure control bounding boxes (header actions, panel Back buttons, dialog Close) at 320/340/360px and large fonts, and use `em` breakpoints so browser font settings restack layouts. Unbroken user text (variable names) needs `overflow-wrap: anywhere` plus `min-width: 0` on every flex/grid ancestor.
- Z-index is a feature: a toast under a modal backdrop is a silent failure. Transient feedback must render above dialogs.
- Two tabs are two writers. Without a `storage`-event sync, the last tab to save silently clobbers the other's library and draft; conflicting drafts need an explicit user choice and a paused autosave, not last-writer-wins.
- Quarantining corrupt data is only half the fix: the user must be told what was affected, and corruption must not be misreported as a full disk. Shape-invalid (valid JSON, wrong type) data needs the same treatment as unparseable JSON.
- An estimate labeled as a count is a false claim. Token counts need an honest heuristic, an "est." label, and a stated limit (real counts depend on the model's tokenizer).
- README text cannot set GitHub topics; label such lines as suggestions so documentation never claims repository state it does not control.

## Contributor credit policy

- Verified bug reporters may opt in to public credit by chosen display name and GitHub profile.
- Never publish contributor credit without both verification and explicit consent; anonymous and pseudonymous reporting must remain available.
- Keep private data, secrets, and sensitive security details out of public reports and contributor entries.
- Credit is recognition only and does not change A.R.J ownership, copyright, licensing, payment, or decision authority.

## Second MiniMax verification pass lessons

- Cache Storage is per-origin, not per-app: a service worker must only delete its own prefixed caches and must match inside its own cache, or it destroys and can even serve sibling apps on the same origin.
- A disappearing toast cannot guard a conflict. Any state that pauses saving (draft conflict, delete in another tab, corruption, blocked storage) needs a persistent banner plus a visible status line, and only an explicit user choice may resolve it — incidental typing is not consent to overwrite.
- Deletion needs a tombstone/epoch, or stale tabs resurrect deleted data on their next autosave. The marker itself must be disclosed in the delete confirmation and guide.
- Whole-collection writes must re-read the newest stored collection and apply the mutation to it; writing a stale in-memory array is last-writer-wins even with a storage-event listener.
- Client-stored entitlement records are forgeable by definition. Without a configured verification service, stored Pro claims are unverifiable and must never be labeled "verified" in UI, docs, or tests.
- Quarantine is only a recovery feature if the user can download/delete the quarantined copy in the UI, earlier copies are not overwritten, and a failed backup write is reported as failed.
- A diff labeled "current" must update on edit or be relabeled/closed; Save-copy must define editor linkage (Save-As) instead of leaving a dirty unlinked draft; deleting the open record must mark the editor unsaved and move focus deliberately.
- Modal dialogs must stop key propagation (Escape and shortcuts leak behind them), return focus to a visible opener, and keep focus trapped even when focus starts outside. Live regions should be dedicated, present from load, and updated after a frame.
- Measure touch targets and font sizes in the rendered page (44px / 12px floors), including small buttons, footer links, and nested clickable chips — interactive elements inside buttons are inaccessible.
- Accessing `localStorage` can itself throw. Probe it, fall back to session memory, and tell the user plainly.
- A performance test that waits a fixed sleep or returns before the debounced render measures nothing; wait for the observable result, then assert the budget.

## Back law (2026-12-17)

- Root-exit prompt was missing: Android Back / desktop close exited silently. The shipped Android shell is the manual WebView shell in `native-build/build-android-shells.py`, not Capacitor, so Capacitor `backButton` listeners never fire in the APK; the shell now delegates Back to `window.__arjBack()` and the web layer asks Stay/Exit at root, with stronger wording for unsaved data or running operations. Desktop close asks through `window.__arjRequestExit()`.
- Lesson: verify which native shell actually ships before trusting framework back handlers; test root Back, dirty-form Back, and window close on a real device/desktop before release.

## Permanent-test audit 2026-12-17 (group A, Android early)

- Evidence grading is mandatory: mock/unit = E1, real Chromium/dex/APK
  tools = E2, packaged artifact = E3, real phone/hardware = E4. This audit
  reached E2 (real Chromium overflow/CSP/focus/Back checks, real
  aapt2/dexdump on the staged APK); real-phone install/launch/Back/icon
  framing is still E4-untested and must be stated upfront.
- Added `tests/permanent-tests.test.mjs` (10 tests): strict CSP with no
  `unsafe-inline`, no inline style attributes or injected `<style>`
  (dynamic widths via CSSOM only — the GameBoostForge 100%-bar trap),
  root Back Stay/Exit + Escape + single-dialog guard + focus restore,
  maskable icon opaque full-bleed verified from real PNG pixels,
  overflow guards, timer cleanup (no `unref`), service-worker precache
  completeness, corrupt-data/busy guards, hostile core inputs.
- Android shell: added adaptive-icon layers (foreground artwork fitted
  inside the 66/108 safe circle), round icons for every density, and
  `android:roundIcon`; removed the unused INTERNET permission (the app
  makes no network requests; external links open in the browser).
  Dex completeness re-verified: 7 classes including anonymous `$1`-`$4`
  and `ArjBridge` (the HabitForge crash lesson).
- Fixed: guide injected a `<style>` element, forcing CSP `style-src 'unsafe-inline'`; guide CSS moved to `style.css`, CSP tightened, guide verified styled in Chromium with 0 CSP violations. Maskable icon was transparent (not opaque full-bleed); rebuilt on glossy black with artwork inside the 66/108 safe circle. SW cache bumped.
