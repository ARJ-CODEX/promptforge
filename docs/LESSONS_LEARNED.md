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
