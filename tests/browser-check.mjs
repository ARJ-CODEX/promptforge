/* PromptForge real-browser check (Chromium via DevTools Protocol).
 *
 * Usage:
 *   python3 -m http.server 8871   # from the repository root, in another shell
 *   node tests/browser-check.mjs
 * Environment:
 *   PF_URL    base URL (default http://127.0.0.1:8871/index.html)
 *   PF_SHOTS  screenshot directory (default /tmp/promptforge-screenshots)
 *   CHROME_BIN  Chromium/Chrome binary (default: Playwright cache lookup)
 * Exits non-zero if any check fails. No npm dependencies.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const URL_UNDER_TEST = process.env.PF_URL || "http://127.0.0.1:8871/index.html";
const SHOTS = process.env.PF_SHOTS || "/tmp/promptforge-screenshots";
const PORT = 9341;

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const cache = join(homedir(), ".cache/ms-playwright");
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).sort().reverse()) {
      for (const rel of [
        "chrome-headless-shell-linux64/chrome-headless-shell",
        "chrome-linux/chrome",
      ]) {
        const candidate = join(cache, dir, rel);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return "chromium";
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failures = 0;
function check(name, condition, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!condition) failures += 1;
}

const proc = spawn(findChrome(), [
  "--headless", "--disable-gpu", "--no-sandbox",
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=/tmp/promptforge-profile-${Date.now()}`,
  "about:blank",
], { stdio: "ignore" });

let targets;
for (let i = 0; i < 60 && !targets; i += 1) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); }
  catch { await sleep(200); }
}
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

let nextId = 0;
const pending = new Map();
const consoleErrors = [];
const failedRequests = [];
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++nextId;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
ws.onmessage = (message) => {
  const msg = JSON.parse(message.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === "Page.javascriptDialogOpening") {
    send("Page.handleJavaScriptDialog", { accept: true });
  }
  if (msg.method === "Runtime.exceptionThrown") {
    consoleErrors.push(msg.params.exceptionDetails?.exception?.description || "exception");
  }
  if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
    consoleErrors.push(msg.params.entry.text);
  }
  if (msg.method === "Network.loadingFailed") {
    failedRequests.push(msg.params.errorText);
  }
  if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400) {
    failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
  }
};

async function evaluate(expression) {
  const reply = await send("Runtime.evaluate", {
    expression, awaitPromise: true, returnByValue: true,
  });
  const details = reply.result?.exceptionDetails;
  if (details) throw new Error(details.exception?.description || JSON.stringify(details));
  return reply.result?.result?.value;
}
async function waitFor(expression, label) {
  for (let i = 0; i < 60; i += 1) {
    try { if (await evaluate(expression)) return true; } catch { /* navigating */ }
    await sleep(250);
  }
  check(`wait: ${label}`, false);
  return false;
}
async function shot(name) {
  mkdirSync(SHOTS, { recursive: true });
  const reply = await send("Page.captureScreenshot", { format: "png" });
  const path = join(SHOTS, name);
  writeFileSync(path, Buffer.from(reply.result.data, "base64"));
  console.log(`SHOT  ${path}`);
  return path;
}
const setViewport = (width, height, mobile) =>
  send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: mobile ? 2 : 1, mobile,
  });

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Log.enable");

/* ---------- Desktop load ---------- */
await setViewport(1440, 1000, false);
await send("Page.navigate", { url: URL_UNDER_TEST });
await waitFor(`document.readyState === "complete" && !!document.getElementById("preview-box")`, "desktop load");
await sleep(900);
check("desktop title", (await evaluate("document.title")).includes("PromptForge"));
check("no horizontal overflow (desktop)",
  await evaluate("document.documentElement.scrollWidth <= innerWidth"));
check("empty toast is hidden",
  await evaluate(`document.getElementById("toast").hidden === true`));
check("preview has no doubled line breaks",
  await evaluate(`!document.getElementById("preview-box").innerHTML.includes("<br>")`));
check("guide button is in the header, not floating",
  await evaluate(`!!document.querySelector(".header-actions .arj-guide-button")`));
await shot("desktop-1440x1000.png");

/* ---------- Create, variables with defaults/choices, save, duplicate ---------- */
await evaluate(`(() => {
  const set = (id, value) => { const el = document.getElementById(id);
    el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); };
  set("prompt-title", "Browser Test Prompt");
  set("prompt-icon", "🧪");
  set("prompt-tags", "testing, browser");
  set("template-text", "Write a {{tone:clear|formal|playful}} summary in {{length:120}} words about {{topic}}.");
  return true;
})()`);
await sleep(400);
check("choice variable renders a dropdown",
  await evaluate(`!!document.querySelector("#vars-form select")`));
check("default variable shows in preview",
  await evaluate(`document.getElementById("preview-box").textContent.includes("120")`));
await evaluate(`(() => {
  const topic = [...document.querySelectorAll("#vars-form input")]
    .find((el) => el.placeholder.includes("topic"));
  topic.value = "offline apps";
  topic.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("save-btn").click();
  return true;
})()`);
await sleep(400);
check("saved prompt appears in library",
  await evaluate(`document.getElementById("my-list").textContent.includes("Browser Test Prompt")`));
check("draft persisted with icon",
  await evaluate(`JSON.parse(localStorage.getItem("promptforge.draft")).icon === "🧪"`));

await evaluate(`document.querySelector('[aria-label="Duplicate Browser Test Prompt"]').click()`);
await sleep(400);
check("duplicate creates a copy",
  await evaluate(`document.getElementById("my-list").textContent.includes("Browser Test Prompt copy")`));

/* ---------- Favorite keeps keyboard focus ---------- */
await evaluate(`document.querySelector('[aria-label="Add Browser Test Prompt to favorites"]').focus()`);
await evaluate(`document.querySelector('[aria-label="Add Browser Test Prompt to favorites"]').click()`);
await sleep(300);
check("favorite toggle restores focus",
  await evaluate(`document.activeElement?.dataset?.focusKind === "fav"`));

/* ---------- Search, tag filter, favorites filter ---------- */
await evaluate(`(() => { const s = document.getElementById("search-input");
  s.value = "browser summary"; s.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await sleep(400);
check("multi-word search matches template text",
  await evaluate(`document.getElementById("my-list").textContent.includes("Browser Test Prompt")`));
await evaluate(`(() => { const s = document.getElementById("search-input");
  s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("favorites-toggle").click(); })()`);
await sleep(400);
check("favorites-only filter hides non-favorites",
  await evaluate(`!document.getElementById("my-list").textContent.includes("copy")`));
await evaluate(`document.getElementById("favorites-toggle").click()`);
await sleep(300);

/* ---------- Copy success and honest failure ---------- */
await evaluate(`Object.defineProperty(navigator, "clipboard", {
  configurable: true,
  value: { writeText: async (text) => { window.__copied = text; } },
})`);
await evaluate(`document.getElementById("copy-btn").click()`);
await sleep(500);
check("copy writes the exact filled prompt",
  await evaluate(`window.__copied === "Write a clear summary in 120 words about offline apps."`),
  await evaluate(`JSON.stringify(window.__copied)`));
check("recent copies recorded with tags",
  await evaluate(`JSON.parse(localStorage.getItem("promptforge.history"))[0].tags.includes("testing")`));
await evaluate(`Object.defineProperty(navigator, "clipboard", {
  configurable: true,
  value: { writeText: async () => { throw new Error("denied"); } },
});
document.execCommand = () => false;`);
await evaluate(`document.getElementById("copy-btn").click()`);
await sleep(500);
check("clipboard failure is reported honestly",
  await evaluate(`document.getElementById("toast-text").textContent.includes("Copy failed")`));

/* ---------- Import hostile/wrapped data ---------- */
await evaluate(`(async () => {
  const payload = JSON.stringify({ prompts: [
    { title: "<img src=x onerror=window.__xss=1>", template: "hostile {{x}}" },
    { title: "Browser Test Prompt", template: "Write a {{tone:clear|formal|playful}} summary in {{length:120}} words about {{topic}}." },
    { title: "", template: "invalid" },
    null,
  ]});
  const file = new File([payload], "import.json", { type: "application/json" });
  const input = document.getElementById("import-file");
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
})()`);
await sleep(700);
check("wrapped import accepted, duplicates/invalid skipped",
  await evaluate(`document.getElementById("toast-text").textContent.includes("Imported 1 prompt")`),
  await evaluate(`document.getElementById("toast-text").textContent`));
check("imported markup renders as text (no XSS)",
  await evaluate(`window.__xss === undefined && !document.querySelector("#my-list img")`));

/* ---------- Delete with Undo ---------- */
await evaluate(`document.querySelector('[aria-label^="Delete <img"]').click()`);
await sleep(400); // confirm dialog auto-accepted
check("delete offers Undo",
  await evaluate(`!document.getElementById("toast-action").hidden`));
await evaluate(`document.getElementById("toast-action").click()`);
await sleep(400);
check("undo restores the deleted prompt",
  await evaluate(`document.getElementById("my-list").textContent.includes("onerror")`));

/* ---------- Menu and guide keyboard behavior ---------- */
await evaluate(`document.getElementById("menu-toggle").click()`);
await sleep(300);
check("menu opens and focuses first item",
  await evaluate(`!document.getElementById("app-menu").hidden && document.activeElement.closest("#app-menu") !== null`));
await shot("desktop-menu.png");
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(300);
check("Escape closes menu and returns focus",
  await evaluate(`document.getElementById("app-menu").hidden && document.activeElement.id === "menu-toggle"`));
await evaluate(`document.querySelector(".arj-guide-button").click()`);
await sleep(400);
check("guide dialog opens with complete text",
  await evaluate(`document.querySelector(".arj-guide-body")?.textContent.includes("Troubleshooting")`));
await shot("desktop-guide.png");
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(300);
check("Escape closes guide", await evaluate(`!document.querySelector(".arj-guide-backdrop")`));

/* ---------- Large library: search speed and render cap ---------- */
await evaluate(`(() => {
  const prompts = Array.from({ length: 5000 }, (_, i) => ({
    id: "bulk-" + i, icon: "⭐", title: "Bulk Prompt " + i,
    tags: [i % 10 === 0 ? "coding" : "misc"], favorite: i % 100 === 0,
    template: "Bulk template " + i + " searchable {{topic}}",
    createdAt: i, updatedAt: i,
  }));
  localStorage.setItem("promptforge.library", JSON.stringify(prompts));
})()`);
await send("Page.reload");
await waitFor(`document.querySelectorAll("#my-list .lib-item").length > 0`, "large library load");
await sleep(600);
const rendered = await evaluate(`document.querySelectorAll("#my-list .lib-item").length`);
check("large library renders at most 100 rows", rendered <= 100, `${rendered} rows`);
check("render cap note explains the limit",
  await evaluate(`document.getElementById("my-list").textContent.includes("Showing 100 of 5000")`));
const searchMs = await evaluate(`(async () => {
  const s = document.getElementById("search-input");
  const start = performance.now();
  s.value = "coding searchable";
  s.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return performance.now() - start;
})()`);
check("large-library search stays responsive", searchMs < 1000, `${searchMs.toFixed(1)}ms`);
await evaluate(`localStorage.removeItem("promptforge.library")`);

/* ---------- Service worker precache and offline reload ---------- */
await send("Page.reload");
await waitFor(`!!document.getElementById("preview-box")`, "reload before offline");
await sleep(1200);
const cacheNames = await evaluate(`caches.keys()`);
check("service worker cache exists", cacheNames.some((n) => n.startsWith("promptforge-")),
  cacheNames.join(","));
const cachedGuide = await evaluate(`(async () => {
  const names = await caches.keys();
  for (const name of names) {
    const cache = await caches.open(name);
    if (await cache.match("./guide.js")) return name;
  }
  return "";
})()`);
check("guide.js is precached for offline use", Boolean(cachedGuide), cachedGuide);
await send("Network.emulateNetworkConditions", {
  offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
});
await send("Page.reload");
await sleep(1500);
check("app loads offline from the service worker",
  await evaluate(`document.title.includes("PromptForge") && !!document.getElementById("editor-panel")`));
await shot("desktop-offline.png");
await send("Network.emulateNetworkConditions", {
  offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
});

/* ---------- Mobile ---------- */
await setViewport(390, 844, true);
await send("Page.navigate", { url: URL_UNDER_TEST });
await waitFor(`!!document.getElementById("editor-panel")`, "mobile load");
await sleep(900);
check("no horizontal overflow (mobile 390x844)",
  await evaluate("document.documentElement.scrollWidth <= innerWidth"),
  await evaluate(`document.documentElement.scrollWidth + "/" + innerWidth`));
check("editor is first on mobile",
  await evaluate(`(() => {
    const editor = document.getElementById("editor-panel").getBoundingClientRect().top;
    const library = document.getElementById("library-panel").getBoundingClientRect().top;
    return editor < library;
  })()`));
const smallTargets = await evaluate(`[...document.querySelectorAll("button, select, input")]
  .filter((el) => el.offsetParent !== null)
  .map((el) => ({ label: el.getAttribute("aria-label") || el.textContent.trim().slice(0, 24),
                  h: el.getBoundingClientRect().height }))
  .filter((t) => t.h > 0 && t.h < 40)`);
check("visible touch targets are at least 40px tall", smallTargets.length === 0,
  JSON.stringify(smallTargets.slice(0, 5)));
await shot("mobile-390x844.png");
await evaluate(`document.getElementById("menu-toggle").click()`);
await sleep(400);
await shot("mobile-menu.png");
check("mobile menu fits the viewport",
  await evaluate(`document.getElementById("app-menu").getBoundingClientRect().right <= innerWidth`));

/* ---------- Console and network cleanliness ---------- */
const realConsoleErrors = consoleErrors.filter((e) => !/favicon/.test(e));
check("no console/page errors", realConsoleErrors.length === 0,
  realConsoleErrors.slice(0, 3).join(" | "));
check("no failed requests", failedRequests.length === 0,
  failedRequests.slice(0, 3).join(" | "));

ws.close();
proc.kill();
console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll browser checks passed");
process.exit(failures ? 1 : 0);
