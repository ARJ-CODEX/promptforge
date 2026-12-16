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

- 📚 **Built-in starter templates** — code review, blog writing, emails, learning, AI-image prompts, translation
- ✏️ **Variables** — write `{{anything}}` in your template and a form field appears instantly
- ⚡ **Live preview** — see the final prompt update as you type, with filled vs. missing variables highlighted
- 💾 **My Prompts library** — save, favorite, tag, search, and manage your own prompt collection
- 🕘 **Recent copies** — your last 12 copied prompts, restorable with one click and clearable at any time
- 📊 **Live stats** — characters, words, and a rough token estimate before you paste into an AI chat
- 📤 **Import / Export** — share your whole library as a JSON file, or export a single prompt as `.txt`
- 💾 **Autosave** — your draft survives refreshes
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

## 🛠 Tech Stack

- **HTML5** + **CSS3** + **vanilla JavaScript (ES6+)**
- Zero frameworks, zero dependencies, zero build tools

## 📂 Project Structure

```
promptforge/
├── index.html   # Markup
├── style.css    # Workbench styling (dark & light themes)
├── core.js      # Tested validation, import, storage, and template logic
├── app.js       # Browser UI, navigation, library, and history
├── manifest.json
├── sw.js        # Offline app-shell service worker
├── icon.svg
├── tests/       # Node regression and performance tests
├── LICENSE
└── README.md
```

## 🗺 Roadmap

- 🏷 Colored tag filters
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
