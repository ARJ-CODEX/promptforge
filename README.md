# 🤖 PromptForge

<p align="center">
  <img src="https://img.shields.io/badge/license-Brand%20Protected-red.svg" alt="License: PromptForge Brand License — no rebranding" />
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen.svg" alt="Zero dependencies" />
  <img src="https://img.shields.io/badge/works%20offline-100%25-teal.svg" alt="Works offline" />
  <img src="https://img.shields.io/badge/prs-welcome-orange.svg" alt="PRs welcome" />
</p>

**PromptForge** is an offline prompt-engineering workbench. Build reusable prompt templates with `{{variables}}`, fill them in seconds, preview live, and copy with one click. No account, no API key, no tracking — everything stays in your browser.

**🔗 Live demo: [arj-codex.github.io/promptforge](https://arj-codex.github.io/promptforge)**

## ✨ Features

- 📚 **Built-in starter templates** — code review, blog writing, emails, learning, AI-image prompts, translation
- ✏️ **Variables** — write `{{anything}}` in your template and a form field appears instantly
- ⚡ **Live preview** — see the final prompt update as you type, with filled vs. missing variables highlighted
- 💾 **My Prompts library** — save, favorite, search, and manage your own prompt collection
- 🕘 **Recent copies** — your last 12 copied prompts, restorable with one click
- 📊 **Live stats** — characters, words, and a rough token estimate before you paste into an AI chat
- 📤 **Import / Export** — share your whole library as a JSON file, or export a single prompt as `.txt`
- 💾 **Autosave** — your draft survives refreshes
- 🔒 **100% offline** — works with no internet connection after the first load

## 🚀 Getting Started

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
├── app.js       # Templates, variables engine, library, history
└── README.md
```

## 🗺 Roadmap

- 🏷 Tag editor with colored tag filters
- 🔤 Prompt "diff" compare view
- 🧩 One-click AI chat deep links (ChatGPT, Gemini, Claude)

## ™ Trademark & Branding

**PromptForge™** and its logo are the exclusive brand of **ARJ-CODEX**.

You may use the PromptForge name only to refer to this original project. You may **not**:

- Rebrand or redistribute this project under any other name
- Use the PromptForge name or logo for your own products, domains, or marketing
- Present a modified version as an official PromptForge release

Personal and internal use is free, and contributions to this repository are welcome — see the [License](LICENSE) for full terms.

## 📄 License

Released under the **[PromptForge Brand License (FBL)](LICENSE)** — free to use, protected against rebranding.
