# 🤖 PromptForge

![App icon](icon.svg)


<p align="center">
  <img src="https://img.shields.io/badge/license-A.R.J%20Proprietary-red.svg" alt="License: A.R.J Proprietary License" />
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen.svg" alt="Zero dependencies" />
  <img src="https://img.shields.io/badge/works%20offline-after%20first%20load-gold.svg" alt="Works offline" />
</p>

**PromptForge** is an offline prompt-engineering workbench. Build reusable prompt templates with `{{variables}}`, fill them in seconds, preview live, and copy with one click. No account, no API key, no tracking — everything stays in your browser.

**🔗 Live demo: [arj-codex.github.io/promptforge](https://arj-codex.github.io/promptforge)**

<!-- download-status:start -->
## Download

**Current version:** 1.0.4 (2026-12-27)

**Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/promptforge/releases) (tag `v1.0.4`)

Version 1.0.4 is a native Android release by A.R.J. Download `PromptForge-1.0.4-android.apk` from the official GitHub Releases page above; it is signed with the A.R.J Android release key. There is no Web/PWA release.

### Verify before installing

- Download only from the official GitHub Releases page above.
- Verify the SHA-256 checksum of every downloaded asset against `SHA256SUMS` published with this release before installing or running it; checksum verification does not replace code signing.
- No Pro checkout is configured in this release and no payment is taken in the app. To support A.R.J voluntarily, use the coffee icon in the app or the official donate page: https://arj-donate.pages.dev. The free version is complete.
- See [CHANGELOG.md](CHANGELOG.md) for version history and update notes. Back up or export your data before updating when the app provides an export option.
<!-- download-status:end -->

## Back button and exiting

Back inside PromptForge works immediately: it closes the open panel, sheet, or view and returns to the previous screen. Back on the main (root) screen does not exit silently; it asks **Stay** or **Exit** first. If unsaved changes or a running operation would be lost, the prompt says so clearly, and unsaved edits ask **Discard** or **Keep editing** instead of being lost silently.

## Features

- 📚 **Built-in starter templates** — code review, debugging, blog writing, emails, learning, AI-image prompts, translation, summarizing
- ✏️ **Variables** — write `{{anything}}` in your template and a form field appears instantly; `{{name:default}}` pre-fills a value and `{{name:a|b|c}}` becomes a dropdown
- ⚡ **Live preview** — see the final prompt update as you type, with filled vs. missing variables highlighted (display truncated at 12,000 characters for very large templates; copy/export/statistics always use the full text)
- 💾 **My Prompts library** — save, save a copy (with Undo on delete), favorite, tag, sort, and filter your own prompt collection; each prompt has an editable icon
- 🔎 **Ranked multi-word search** — matches titles, tags, and template text, with favorites-only and tag-chip filters; large libraries render at most 100 matches at a time so typing stays smooth
- 🕘 **Version history with compare & restore** — every save over a prompt keeps the previous version (up to 20, exact text preserved); compare any version line-by-line with the current editor text and restore it reversibly, with Undo
- 🕘 **Recent copies** — your last 12 copied prompts with tags and variable values, restorable with one click and clearable at any time
- 📊 **Live stats** — characters, words, and a clearly labeled rough token estimate (`tokens (est.)`; real counts vary by model tokenizer) before you paste into an AI chat
- 📤 **Import / Export** — back up or share your whole library as a JSON file, including version history (wrapped exports from other tools are also accepted), or export a single prompt as `.txt`; imports are validated entry by entry, deduplicated, and applied atomically
- 💾 **Autosave** — your draft (title, icon, tags, template, variable values) survives refreshes; corrupt saved data is quarantined (downloadable under Backup → Quarantined data) instead of overwritten, blocked storage runs session-only with a clear banner, and storage failures are reported honestly
- ★ **Pro & Support, honestly** — every current feature is free; Pro is planned but not available for purchase yet, voluntary support goes through the coffee icon / official donate page, and license keys can only be format-checked locally until verification is configured — nothing can charge you
- 🔒 **Offline after first load** — installable PWA with a service-worker app shell (icons cached best-effort so one missing icon cannot break offline use; activation only ever deletes PromptForge caches, never other apps on the same origin); multi-tab safe with persistent conflict/delete/corruption banners instead of last-writer-wins, no account, API key, or tracking

## Getting Started

No build step, no dependencies:

```bash
git clone https://github.com/ARJ-CODEX/promptforge.git
cd promptforge
# open index.html in your browser, or serve it:
npx serve .
```

Or simply use the [live demo](https://arj-codex.github.io/promptforge).

## ★ Pro & Support

PromptForge is **free and fully useful today**: the library, variables, live
preview, version history, backup import/export, and offline use are free, with
no account and no upgrade limits.

**PromptForge Pro is not available for purchase yet.** Planned Pro ideas
(curated prompt packs by A.R.J, batch tools, priority support) are listed in
the app's **★ Pro & Support** section as plans, not finished features. There
is no price and no checkout.

- **Support A.R.J:** voluntarily, through the coffee icon in the app or the
  official donate page (https://arj-donate.pages.dev). Pro cannot be bought
  yet. Never send money or crypto to any other address or page claiming to
  be PromptForge or A.R.J.
- **License keys:** the activation box validates the `PF-XXXX-XXXX-XXXX-XXXX`
  format locally. License verification is not configured yet, so activation
  cannot complete today; keys are never stored or sent, and checking one never
  charges you. Entitlement/feature-flag architecture lives in `core.js`
  (`FEATURES`, `COMMERCE`, `validateEntitlementState`, `resolveFeatureFlags`,
  `planLicenseActivation`): stored Pro state is re-validated on every load and
  safely falls back to the free plan when invalid or expired. A stored
  record alone can never activate Pro while license verification is not
  configured, so hand-edited local storage cannot forge a verified state.

## ⌨️ Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Ctrl+Enter` | Copy the filled prompt |
| `Ctrl+S` | Save the prompt |
| `Ctrl+K` | Focus library search |
| `Esc` | Close the menu or guide |

## 🛠 Tech Stack

- **HTML5** + **CSS3** + **vanilla JavaScript (ES6+)**
- Zero frameworks, zero dependencies, zero build tools

## 📂 Project Structure

```
promptforge/
├── index.html   # Markup
├── style.css    # Workbench styling (dark & light themes)
├── core.js      # Tested validation, import, storage, search, template, and entitlement/feature-flag logic
├── app.js       # Browser UI, navigation, library, and history
├── guide.js     # Complete in-app user guide (generated from GUIDE.md)
├── GUIDE.md     # Complete user guide
├── manifest.json
├── sw.js        # Offline app-shell service worker
├── icon.svg / icon-192.png / icon-512.png / icon-maskable-512.png
├── apple-touch-icon.png / favicon.ico
├── docs/        # Research notes and lessons learned
├── tests/       # Node regression/performance tests + Chromium check script
├── LICENSE
└── README.md
```

## 📖 User Guide

The complete guide is in [GUIDE.md](GUIDE.md) and inside the app (📖 Guide button or the ☰ menu).

## 🗺 Roadmap

- 🧩 Direct links for opening a prepared prompt in an AI chat service

## ™ Trademark & Branding

**PromptForge** is a FORGE application by **A.R.J**. The PromptForge name,
FORGE branding, logo, and visual identity are reserved by A.R.J. No trademark
or branding rights are granted.

## 📄 License

Copyright (c) A.R.J. All rights reserved.

Released under the **[A.R.J Proprietary License](LICENSE)**. No use, copying,
modification, distribution, sublicensing, or sale is permitted without prior
written permission from A.R.J.

The application icon is transparent outside its brand frame, with glossy black only inside the frame.

**Suggested GitHub topics** (repository settings, not set from this file): `prompt-engineering`, `ai-prompts`, `prompt-library`, `templates`, `offline`, `pwa`, `productivity`

## Bug reports and contributor credit

A person who submits a valid bug report that A.R.J verifies may opt in to public credit as a development contributor. With explicit consent, the contributor's chosen display name and GitHub profile may be listed in `CONTRIBUTORS.md` and linked from the README or guide.

Credit is never added without both verification and consent. Reporters may remain anonymous or use a pseudonym. Do not include passwords, API keys, private files, personal data, or unredacted security details in a public report. Duplicate, spam, self-promotional, abusive, or unverifiable reports are not eligible for credit.

Contributor credit is recognition only. It does not transfer ownership, copyright, licensing rights, payment rights, or project decision authority. A.R.J remains the owner of this app. A credited contributor may request correction or removal of their public credit. See `CONTRIBUTING.md` for the reporting and opt-in process.
