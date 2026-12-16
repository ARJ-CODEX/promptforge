# 🤖 PromptForge

![App icon](icon.svg)


<p align="center">
  <img src="https://img.shields.io/badge/license-A.R.J%20Proprietary-red.svg" alt="License: A.R.J Proprietary License" />
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen.svg" alt="Zero dependencies" />
  <img src="https://img.shields.io/badge/works%20offline-after%20first%20load-gold.svg" alt="Works offline" />
</p>

**PromptForge** is an offline prompt-engineering workbench. Build reusable prompt templates with `{{variables}}`, fill them in seconds, preview live, and copy with one click. No account, no API key, no tracking — everything stays in your browser.

**🔗 Live demo: [arj-codex.github.io/promptforge](https://arj-codex.github.io/promptforge)**

## Features

- 📚 **Built-in starter templates** — code review, debugging, blog writing, emails, learning, AI-image prompts, translation, summarizing
- ✏️ **Variables** — write `{{anything}}` in your template and a form field appears instantly; `{{name:default}}` pre-fills a value and `{{name:a|b|c}}` becomes a dropdown
- ⚡ **Live preview** — see the final prompt update as you type, with filled vs. missing variables highlighted
- 💾 **My Prompts library** — save, duplicate (with Undo on delete), favorite, tag, sort, and filter your own prompt collection; each prompt has an editable icon
- 🔎 **Ranked multi-word search** — matches titles, tags, and template text, with favorites-only and tag-chip filters; large libraries render at most 100 matches at a time so typing stays smooth
- 🕘 **Recent copies** — your last 12 copied prompts with tags and variable values, restorable with one click and clearable at any time
- 📊 **Live stats** — characters, words, and a rough token estimate before you paste into an AI chat
- 📤 **Import / Export** — back up or share your whole library as a JSON file (wrapped exports from other tools are also accepted), or export a single prompt as `.txt`; imports are validated entry by entry, deduplicated, and applied atomically
- 💾 **Autosave** — your draft (title, icon, tags, template, variable values) survives refreshes; corrupt saved data is quarantined instead of overwritten, and storage failures are reported honestly
- 🔒 **Offline after first load** — installable PWA with a service-worker app shell; no account, API key, or tracking

## Getting Started

No build step, no dependencies:

```bash
git clone https://github.com/ARJ-CODEX/promptforge.git
cd promptforge
# open index.html in your browser, or serve it:
npx serve .
```

Or simply use the [live demo](https://arj-codex.github.io/promptforge).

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
├── core.js      # Tested validation, import, storage, search, and template logic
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

- 🔤 Prompt "diff" compare view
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

**Topics:** `prompt-engineering`, `ai-prompts`, `prompt-library`, `templates`, `offline`, `pwa`, `productivity`
