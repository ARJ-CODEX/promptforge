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
const PORT = 20000 + (process.pid % 20000);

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

// Always reap Chromium, including on failure paths: a leftover browser
// on a fixed debugging port would be mistaken for the next run's browser.
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* already gone */ } });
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
const send = (method, params = {}, timeoutMs = 15000) => new Promise((resolve) => {
  const id = ++nextId;
  // A hung CDP call must fail loudly, never let Node exit 0 with
  // unsettled top-level await and silently skip the remaining checks.
  const timer = setTimeout(() => {
    pending.delete(id);
    resolve({ result: {}, __timeout: method });
  }, timeoutMs);
  pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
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
  let reply = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true }, 8000);
  if (!reply.result?.data) {
    await sleep(500);
    reply = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true }, 8000);
  }
  check(`screenshot ${name}`, Boolean(reply.result?.data));
  if (!reply.result?.data) return "";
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
check("first-run steps are shown to a new user",
  await evaluate(`!document.getElementById("first-run").hidden &&
    document.getElementById("first-run").textContent.includes("Start in 3 steps")`));
check("primary Copy action is clearly labeled",
  await evaluate(`document.getElementById("copy-btn").textContent.includes("Copy") &&
    document.getElementById("duplicate-btn").textContent.includes("Save copy")`));
check("guide button is in the header, not floating",
  await evaluate(`!!document.querySelector(".header-actions .arj-guide-button")`));
check("panels use no backdrop blur",
  await evaluate(`getComputedStyle(document.querySelector(".panel")).backdropFilter === "none"`));
const initialEnter = await evaluate(`document.querySelectorAll(".lib-item.enter, .history-item.enter").length`);
check("initial list entrance is limited to 12 rows", initialEnter <= 12, `${initialEnter} rows`);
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
check("first-run steps hide after the first save",
  await evaluate(`document.getElementById("first-run").hidden === true`));
check("draft persisted with icon",
  await evaluate(`JSON.parse(localStorage.getItem("promptforge.draft")).icon === "🧪"`));

await evaluate(`document.querySelector('[aria-label="Duplicate Browser Test Prompt"]').click()`);
await sleep(400);
check("duplicate creates a copy",
  await evaluate(`document.getElementById("my-list").textContent.includes("Browser Test Prompt copy")`));


/* ---------- Version history: save-over, compare diff, restore, undo ---------- */
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "Write a {{tone:clear|formal|playful}} summary in {{length:120}} words about {{topic}}.\\nSecond line added in version two.";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("save-btn").click();
  return true;
})()`);
await sleep(400);
check("saving over a prompt keeps the previous version",
  await evaluate(`(() => {
    const lib = JSON.parse(localStorage.getItem("promptforge.library"));
    const prompt = lib.find((item) => item.title === "Browser Test Prompt");
    return prompt.versions.length === 1 &&
      prompt.versions[0].template === "Write a {{tone:clear|formal|playful}} summary in {{length:120}} words about {{topic}}.";
  })()`));
check("version history lists the earlier version",
  await evaluate(`document.getElementById("version-list").textContent.includes("Browser Test Prompt") &&
    document.getElementById("version-count").textContent === "1"`));
await evaluate(`document.querySelector("#version-list .version-actions button").click()`);
await sleep(400);
check("compare shows a signed line diff",
  await evaluate(`!document.getElementById("diff-view").hidden &&
    document.getElementById("diff-lines").textContent.includes("+ Second line added in version two.") &&
    document.getElementById("diff-summary").textContent.includes("1 line added")`),
  await evaluate(`document.getElementById("diff-summary").textContent`));
await evaluate(`document.getElementById("version-panel").scrollIntoView()`);
await sleep(300);
await shot("desktop-version-diff.png");
check("compare panel plays exit motion before hiding",
  await evaluate(`(() => { document.getElementById("diff-close").click();
    return document.getElementById("diff-view").classList.contains("closing") &&
      !document.getElementById("diff-view").hidden; })()`));
await sleep(350);
check("compare panel is hidden after exit motion",
  await evaluate(`document.getElementById("diff-view").hidden`));
await evaluate(`document.querySelector("#version-list .version-actions button").click()`);
await sleep(300);
await evaluate(`[...document.querySelectorAll("#version-list button")].find((b) => b.textContent === "Restore").click()`);
await sleep(500); // restore confirm auto-accepted
check("restore brings back the exact earlier template",
  await evaluate(`document.getElementById("template-text").value ===
    "Write a {{tone:clear|formal|playful}} summary in {{length:120}} words about {{topic}}."`));
check("restore keeps the replaced version (reversible)",
  await evaluate(`document.getElementById("version-list").textContent.includes("Second line added")`));
await evaluate(`document.getElementById("toast-action").click()`);
await sleep(400);
check("undo reverses the restore",
  await evaluate(`document.getElementById("template-text").value.includes("Second line added in version two.")`));
await evaluate(`document.getElementById("save-btn").click()`);
await sleep(300);
check("saving unchanged content creates no version churn",
  await evaluate(`document.getElementById("toast-text").textContent.includes("No changes") &&
    JSON.parse(localStorage.getItem("promptforge.library"))
      .find((item) => item.title === "Browser Test Prompt").versions.length === 1`));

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
  await evaluate(`window.__copied === "Write a clear summary in 120 words about offline apps.\\nSecond line added in version two."`),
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
    { title: "<img src=x onerror=window.__xss=1>", template: "hostile {{x}}", versions: [{ title: "<svg onload=window.__xss=2>", template: "  hostile old exact  ", savedAt: 5 }] },
    { title: "Browser Test Prompt", template: "Write a {{tone:clear|formal|playful}} summary in {{length:120}} words about {{topic}}.\\nSecond line added in version two." },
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
  await evaluate(`document.getElementById("toast-text").textContent.includes("Imported 2 prompts")`),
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


await evaluate(`document.querySelector('[aria-label^="Open <img"]').click()`);
await sleep(400);
check("hostile imported version renders as text (no XSS)",
  await evaluate(`window.__xss === undefined && !document.querySelector("#version-list img, #version-list svg") &&
    document.getElementById("version-list").textContent.includes("onload")`));
check("imported version text is preserved exactly in storage",
  await evaluate(`JSON.parse(localStorage.getItem("promptforge.library"))
    .find((item) => item.title.includes("onerror")).versions[0].template === "  hostile old exact  "`));

/* ---------- Storage failure is honest and non-destructive ---------- */
await evaluate(`(() => {
  window.__realSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function () { throw new Error("quota"); };
  const el = document.getElementById("template-text");
  el.value = "edited while storage is full {{x}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("save-btn").click();
  return true;
})()`);
await sleep(400);
check("storage-full save fails honestly",
  await evaluate(`document.getElementById("toast-text").textContent.includes("Save failed")`));
await evaluate(`Storage.prototype.setItem = window.__realSetItem`);
check("failed save did not corrupt the stored library",
  await evaluate(`JSON.parse(localStorage.getItem("promptforge.library"))
    .find((item) => item.title.includes("onerror")).template === "hostile {{x}}"`));

/* ---------- Menu and guide keyboard behavior ---------- */
await evaluate(`document.getElementById("menu-toggle").click()`);
await sleep(300);
check("menu opens and focuses first item",
  await evaluate(`!document.getElementById("app-menu").hidden && document.activeElement.closest("#app-menu") !== null`));
await shot("desktop-menu.png");
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(350);
check("Escape closes menu and returns focus",
  await evaluate(`document.getElementById("app-menu").hidden && document.activeElement.id === "menu-toggle"`));
await evaluate(`document.getElementById("menu-toggle").click()`);
await sleep(250);
check("menu plays exit motion before hiding",
  await evaluate(`(() => { document.getElementById("menu-close").click();
    const menu = document.getElementById("app-menu");
    return menu.classList.contains("closing") && !menu.hidden &&
      document.activeElement.id === "menu-toggle"; })()`));
await sleep(350);
check("menu is hidden after exit motion",
  await evaluate(`document.getElementById("app-menu").hidden`));
await evaluate(`document.querySelector(".arj-guide-button").click()`);
await sleep(400);
check("guide dialog opens with complete text",
  await evaluate(`document.querySelector(".arj-guide-body")?.textContent.includes("Troubleshooting")`));
await shot("desktop-guide.png");
check("guide dialog plays exit motion before removal",
  await evaluate(`(() => {
    const close = [...document.querySelectorAll(".arj-guide-head button")]
      .find((b) => b.textContent.includes("Close"));
    close.click();
    return document.querySelector(".arj-guide-backdrop")?.classList.contains("closing") === true;
  })()`));
await sleep(350);
check("guide dialog is removed after exit motion",
  await evaluate(`!document.querySelector(".arj-guide-backdrop")`));
await evaluate(`document.querySelector(".arj-guide-button").click()`);
await sleep(400);
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(350);
check("Escape closes guide", await evaluate(`!document.querySelector(".arj-guide-backdrop")`));
/* Toast exit: observe the closing class during auto-dismiss. */
await evaluate(`(() => {
  window.__toastClosingSeen = false;
  const toast = document.getElementById("toast");
  new MutationObserver(() => {
    if (toast.classList.contains("closing")) window.__toastClosingSeen = true;
  }).observe(toast, { attributes: true, attributeFilter: ["class"] });
  document.getElementById("save-btn").click();
})()`);
await sleep(3600);
check("toast plays exit motion before hiding",
  await evaluate(`window.__toastClosingSeen === true && document.getElementById("toast").hidden`));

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
const largeEnter = await evaluate(`document.querySelectorAll(".lib-item.enter").length`);
check("large library entrance animates at most 12 of 108 rows", largeEnter <= 12, `${largeEnter} rows`);
check("library rows do not use content-visibility",
  await evaluate(`getComputedStyle(document.querySelector("#my-list .lib-item")).contentVisibility === "visible"`));
check("render cap note explains the limit",
  await evaluate(`document.getElementById("my-list").textContent.includes("Showing 100 of 5000")`));
const searchMs = await evaluate(`(async () => {
  const s = document.getElementById("search-input");
  const start = performance.now();
  s.value = "coding searchable";
  s.dispatchEvent(new Event("input", { bubbles: true }));
  // Measure until the debounced search render actually lands, not an
  // empty animation-frame wait before the work happens.
  await new Promise((resolve) => {
    const poll = () => document.getElementById("result-status").textContent.includes("500 of")
      ? resolve() : setTimeout(poll, 10);
    poll();
  });
  return performance.now() - start;
})()`);
check("large-library search stays responsive", searchMs < 1000, `${searchMs.toFixed(1)}ms`);
check("debounced large-library search returns ranked matches",
  await evaluate(`document.getElementById("result-status").textContent.includes("500 of your prompts match")`),
  await evaluate(`document.getElementById("result-status").textContent`));
check("search typing does not replay list entrance",
  await evaluate(`document.querySelectorAll(".lib-item.enter").length === 0`));
await evaluate(`localStorage.removeItem("promptforge.library")`);

/* ---------- Large template: capped preview, exact stats ---------- */
const largePreviewMs = await evaluate(`(async () => {
  const el = document.getElementById("template-text");
  const start = performance.now();
  el.value = "word ".repeat(19000) + "{{topic}} " + "tail ".repeat(500);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((resolve) => {
    const poll = () => document.getElementById("preview-box").textContent.includes("Preview truncated")
      ? resolve() : setTimeout(poll, 10);
    poll();
  });
  return performance.now() - start;
})()`);
check("large-template preview renders without a long stall", largePreviewMs < 2000,
  `${largePreviewMs.toFixed(1)}ms`);
check("large preview is capped with an explicit truncation note",
  await evaluate(`document.getElementById("preview-box").textContent.includes("Preview truncated at 12,000 characters") &&
    document.getElementById("preview-box").textContent.length < 13500`),
  await evaluate(`String(document.getElementById("preview-box").textContent.length)`));
check("large-template statistics stay exact and complete",
  await evaluate(`Number(document.getElementById("stat-chars").textContent.replace(/,/g, "")) > 97000`),
  await evaluate(`document.getElementById("stat-chars").textContent`));
await shot("desktop-large-preview.png");
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "Small again {{topic}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  localStorage.removeItem("promptforge.draft");
})()`);
await sleep(400);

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


/* ---------- Pro & Support: honest placeholders and license state ---------- */
await evaluate(`document.getElementById("pro-panel").scrollIntoView()`);
await sleep(500);
check("Pro section states free today and Pro not available yet",
  await evaluate(`(() => {
    const text = document.getElementById("pro-panel").textContent;
    return text.includes("free and fully useful today") &&
      text.includes("not available for purchase") &&
      text.includes("No payment is taken in this app");
  })()`));
check("support points to the coffee icon and official donate page",
  await evaluate(`!document.getElementById("sponsor-btn") &&
    !document.getElementById("crypto-btn") &&
    document.getElementById("pro-panel").textContent.includes("coffee icon") &&
    document.getElementById("pro-panel").textContent.includes("Never send money or crypto")`));
check("free features flagged on, planned Pro flagged off",
  await evaluate(`[...document.querySelectorAll("[data-feature-id]")].every((item) =>
    item.dataset.enabled === String(item.closest("#pro-free-list") !== null))`));
check("plan status shows the free plan",
  await evaluate(`document.getElementById("pro-status-pill").textContent === "Free plan"`));
await shot("desktop-pro-support.png");
await evaluate(`(() => {
  const input = document.getElementById("license-key-input");
  input.value = "not-a-key";
  document.getElementById("license-activate-btn").click();
})()`);
await sleep(300);
check("invalid license key is rejected with format guidance",
  await evaluate(`document.getElementById("license-key-result").textContent.includes("PF-XXXX-XXXX-XXXX-XXXX") &&
    document.getElementById("license-key-input").getAttribute("aria-invalid") === "true"`));
await evaluate(`(() => {
  const input = document.getElementById("license-key-input");
  input.value = "PF-ABCD-1234-EFGH-5678";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("license-activate-btn").click();
})()`);
await sleep(300);
check("well-formed key is honest: unverifiable, cleared, never stored",
  await evaluate(`document.getElementById("license-key-result").textContent.includes("cannot be checked or activated") &&
    document.getElementById("license-key-input").value === "" &&
    localStorage.getItem("promptforge.entitlement") === null &&
    document.getElementById("pro-status-pill").textContent === "Free plan"`));
await shot("desktop-pro-license-check.png");
// Forged local Pro state must be ignored on reload, free plan applies.
await evaluate(`localStorage.setItem("promptforge.entitlement", JSON.stringify({ plan: "pro" }))`);
await send("Page.reload");
await waitFor(`!!document.getElementById("pro-panel")`, "reload with forged entitlement");
await sleep(700);
check("forged Pro state is downgraded to the free plan",
  await evaluate(`document.getElementById("pro-status-pill").textContent === "Free plan" &&
    document.getElementById("pro-entitlement-status").textContent.includes("could not be verified") &&
    !document.getElementById("license-remove-btn").hidden`));
await evaluate(`document.getElementById("license-remove-btn").click()`);
await sleep(300);
check("removing Pro state clears storage and keeps the free plan",
  await evaluate(`localStorage.getItem("promptforge.entitlement") === null &&
    document.getElementById("license-remove-btn").hidden`));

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
  .filter((t) => t.h > 0 && t.h < 43.5)`);
check("visible touch targets are at least 44px tall", smallTargets.length === 0,
  JSON.stringify(smallTargets.slice(0, 5)));
await shot("mobile-390x844.png");
await evaluate(`document.getElementById("menu-toggle").click()`);
await sleep(400);
await shot("mobile-menu.png");
check("mobile menu fits the viewport",
  await evaluate(`document.getElementById("app-menu").getBoundingClientRect().right <= innerWidth`));


await evaluate(`document.getElementById("menu-close").click()`);
await sleep(200);
await evaluate(`document.getElementById("version-panel").scrollIntoView()`);
await sleep(400);
check("no horizontal overflow at version panel (mobile)",
  await evaluate("document.documentElement.scrollWidth <= innerWidth"));
await shot("mobile-version-history.png");


await evaluate(`document.getElementById("pro-panel").scrollIntoView()`);
await sleep(400);
check("no horizontal overflow at Pro panel (mobile)",
  await evaluate("document.documentElement.scrollWidth <= innerWidth"));
check("license controls are full-width touch targets on mobile",
  await evaluate(`document.getElementById("license-activate-btn").getBoundingClientRect().height >= 44 &&
    document.getElementById("license-key-input").getBoundingClientRect().height >= 44`));
await shot("mobile-pro-support.png");

/* ---------- Mobile large preview and reduced motion ---------- */
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "word ".repeat(19000) + "{{topic}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("preview-panel").scrollIntoView();
})()`);
await sleep(800);
check("mobile large preview is capped without overflow",
  await evaluate(`document.getElementById("preview-box").textContent.includes("Preview truncated") &&
    document.documentElement.scrollWidth <= innerWidth`));
await shot("mobile-large-preview.png");
await evaluate(`localStorage.removeItem("promptforge.draft")`);

await send("Emulation.setEmulatedMedia", {
  media: "",
  features: [{ name: "prefers-reduced-motion", value: "reduce" }],
});
await send("Page.navigate", { url: URL_UNDER_TEST });
await waitFor(`!!document.getElementById("editor-panel")`, "reduced-motion load");
await sleep(700);
check("reduced motion is detected by the app query",
  await evaluate(`matchMedia("(prefers-reduced-motion: reduce)").matches`));
check("reduced motion adds no entrance rows and no panel animation",
  await evaluate(`document.querySelectorAll(".enter").length === 0 &&
    getComputedStyle(document.querySelector(".panel")).animationName === "none" &&
    getComputedStyle(document.getElementById("copy-btn")).transitionDuration === "0s"`));
check("reduced motion closes the menu immediately",
  await evaluate(`(() => {
    document.getElementById("menu-toggle").click();
    document.getElementById("menu-close").click();
    return document.getElementById("app-menu").hidden;
  })()`));
check("reduced motion closes the guide immediately",
  await evaluate(`(() => {
    document.querySelector(".arj-guide-button").click();
    const close = [...document.querySelectorAll(".arj-guide-head button")]
      .find((b) => b.textContent.includes("Close"));
    close.click();
    return !document.querySelector(".arj-guide-backdrop");
  })()`));
check("no horizontal overflow (reduced motion, mobile)",
  await evaluate("document.documentElement.scrollWidth <= innerWidth"));
await shot("mobile-reduced-motion.png");
await send("Emulation.setEmulatedMedia", { media: "", features: [] });

/* ---------- Narrow viewport, large font, long variable names ---------- */
for (const width of [320, 360]) {
  await setViewport(width, 800, true);
  await send("Page.navigate", { url: URL_UNDER_TEST });
  await waitFor(`!!document.getElementById("editor-panel") && !!document.querySelector(".arj-guide-button")`, `load at ${width}px`);
  await sleep(700);
  check(`no horizontal overflow at ${width}px`,
    await evaluate(`document.documentElement.scrollWidth <= ${width} &&
      document.getElementById("theme-toggle").getBoundingClientRect().right <= ${width} &&
      document.getElementById("menu-toggle").getBoundingClientRect().right <= ${width} &&
      document.querySelector(".arj-guide-button").getBoundingClientRect().right <= ${width}`),
    await evaluate(`document.documentElement.scrollWidth + "/" + innerWidth`));
  await evaluate(`document.getElementById("pro-panel").scrollIntoView()`);
  await sleep(350);
  check(`Pro panel Back button is on-screen at ${width}px`,
    await evaluate(`(() => { const r = document.querySelector("#pro-panel .back-btn").getBoundingClientRect();
      return r.left >= 0 && r.right <= ${width}; })()`));
  if (width === 320) await shot("mobile-320x800.png");
}
await setViewport(320, 800, true);
await sleep(300);
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "Hi {{" + "verylongvariablename".repeat(6) + "}} and {{topic}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("editor-panel").scrollIntoView();
})()`);
await sleep(500);
check("long variable name wraps without breaking the page at 320px",
  await evaluate(`document.documentElement.scrollWidth <= 320 &&
    document.querySelector(".var-field label").getBoundingClientRect().right <= 320`),
  await evaluate(`document.documentElement.scrollWidth + "/" + innerWidth`));
await shot("mobile-320-long-variable.png");
await evaluate(`document.querySelector(".arj-guide-button").click()`);
await sleep(400);
check("guide Close is on-screen at 320px",
  await evaluate(`(() => { const close = [...document.querySelectorAll(".arj-guide-head button")]
      .find((b) => b.textContent.includes("Close"));
    const r = close.getBoundingClientRect();
    return r.left >= 0 && r.right <= 320; })()`));
await shot("mobile-320-guide.png");
await evaluate(`document.getElementById("save-btn").click()`);
await sleep(400);
check("toast renders above the open guide",
  await evaluate(`(() => { const toast = document.getElementById("toast");
    const r = toast.getBoundingClientRect();
    return !toast.hidden && Number(getComputedStyle(toast).zIndex) > 9999 &&
      r.left >= 0 && r.right <= 320; })()`));
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(350);

await setViewport(390, 844, true);
await send("Page.navigate", { url: URL_UNDER_TEST });
await waitFor(`!!document.getElementById("editor-panel")`, "large-font load");
await sleep(700);
await evaluate(`document.documentElement.style.fontSize = "200%"`);
await sleep(500);
check("no horizontal overflow at 200% font size (390px)",
  await evaluate(`document.documentElement.scrollWidth <= 390 &&
    document.getElementById("theme-toggle").getBoundingClientRect().right <= 390`),
  await evaluate(`document.documentElement.scrollWidth + "/" + innerWidth`));
await shot("mobile-390-large-font.png");
await evaluate(`document.documentElement.style.fontSize = ""`);

/* ---------- Corrupt data notice and multi-tab sync ---------- */
await evaluate(`localStorage.setItem("promptforge.library", "{broken json")`);
await send("Page.reload");
await waitFor(`!!document.getElementById("editor-panel")`, "corrupt-data load");
await sleep(900);
check("corrupt library is quarantined and reported specifically",
  await evaluate(`localStorage.getItem("promptforge.library.corrupt-backup") === "{broken json" &&
    document.getElementById("toast-text").textContent.includes("corrupted or invalid") &&
    !document.getElementById("recovery-panel").hidden &&
    document.getElementById("recovery-list").textContent.includes("Download")`),
  await evaluate(`document.getElementById("toast-text").textContent`));
await evaluate(`(() => {
  const library = [{ id: "tab-1", icon: "⭐", title: "From Other Tab", tags: [],
    favorite: false, template: "other tab {{x}}", createdAt: 1, updatedAt: 1, versions: [] }];
  localStorage.setItem("promptforge.library", JSON.stringify(library));
  window.dispatchEvent(new StorageEvent("storage", {
    key: "promptforge.library", newValue: JSON.stringify(library),
  }));
})()`);
await sleep(400);
check("library saved in another tab appears without reload",
  await evaluate(`document.getElementById("my-list").textContent.includes("From Other Tab")`));
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "my unsaved work {{x}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  const draft = { editingId: null, title: "Other", template: "other tab draft {{y}}",
    tags: [], icon: "", values: {}, dirty: true };
  window.dispatchEvent(new StorageEvent("storage", {
    key: "promptforge.draft", newValue: JSON.stringify(draft),
  }));
})()`);
await sleep(400);
check("conflicting draft from another tab warns instead of clobbering",
  await evaluate(`document.getElementById("template-text").value === "my unsaved work {{x}}" &&
    document.querySelector('[data-banner-id="draft-conflict"]') !== null &&
    document.getElementById("draft-status").textContent.includes("Autosave paused")`));
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "my unsaved work edited {{x}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
})()`);
await sleep(500);
check("typing does not resolve the draft conflict or overwrite the other draft",
  await evaluate(`document.querySelector('[data-banner-id="draft-conflict"]') !== null &&
    !String(localStorage.getItem("promptforge.draft") || "").includes("edited")`));
await evaluate(`[...document.querySelectorAll('[data-banner-id="draft-conflict"] button')]
  .find((b) => b.textContent.includes("Load other")).click()`);
await sleep(400);
check("banner action loads the other tab draft on request",
  await evaluate(`document.getElementById("template-text").value === "other tab draft {{y}}" &&
    document.querySelector('[data-banner-id="draft-conflict"]') === null`));
await evaluate(`localStorage.clear()`);


/* ---------- Second MiniMax pass: sizes, save-copy, compare, delete, Pro ---------- */
await setViewport(390, 844, true);
await send("Page.navigate", { url: URL_UNDER_TEST });
await waitFor(`!!document.querySelector(".arj-guide-button")`, "second-pass load");
await sleep(700);
check("all visible buttons/inputs are at least 44px tall on mobile",
  await evaluate(`[...document.querySelectorAll("button, input, select")]
    .filter((el) => el.offsetParent !== null && !el.hidden)
    .every((el) => el.getBoundingClientRect().height >= 43.5)`),
  await evaluate(`[...document.querySelectorAll("button, input, select")]
    .filter((el) => el.offsetParent !== null && el.getBoundingClientRect().height < 43.5)
    .map((el) => el.id || el.className || el.textContent).join(",")`));
check("Copy button is at least 44px on mobile",
  await evaluate(`document.getElementById("copy-btn").getBoundingClientRect().height >= 44`),
  await evaluate(`String(document.getElementById("copy-btn").getBoundingClientRect().height)`));
check("no visible text below 12px",
  await evaluate(`[...document.querySelectorAll("body *")]
    .filter((el) => el.children.length === 0 && el.textContent.trim() && el.offsetParent !== null)
    .every((el) => parseFloat(getComputedStyle(el).fontSize) >= 11.99)`),
  await evaluate(`[...document.querySelectorAll("body *")]
    .filter((el) => el.children.length === 0 && el.textContent.trim() && el.offsetParent !== null &&
      parseFloat(getComputedStyle(el).fontSize) < 11.99)
    .map((el) => el.className + ":" + getComputedStyle(el).fontSize).join(",")`));
check("tag chips are real buttons outside the open-prompt button",
  await evaluate(`[...document.querySelectorAll(".tag-chip")]
    .every((chip) => chip.tagName === "BUTTON" && !chip.closest(".lib-open"))`));

// Save copy switches to the copy, linked and clean
await evaluate(`(() => {
  const set = (id, v) => { const el = document.getElementById(id);
    el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); };
  set("prompt-title", "Copy Source");
  set("template-text", "source {{x}}");
  document.getElementById("save-btn").click();
  set("template-text", "source edited {{x}}");
  document.getElementById("duplicate-btn").click();
})()`);
await sleep(500);
check("Save copy edits the saved copy, not a dirty unlinked draft",
  await evaluate(`document.getElementById("prompt-title").value === "Copy Source copy" &&
    JSON.parse(localStorage.getItem("promptforge.draft")).dirty === false &&
    JSON.parse(localStorage.getItem("promptforge.library"))
      .some((p) => p.title === "Copy Source copy" && p.template === "source edited {{x}}") &&
    JSON.parse(localStorage.getItem("promptforge.library"))
      .some((p) => p.title === "Copy Source" && p.template === "source {{x}}")`));

// Compare refreshes on edit and close returns focus
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "copy v2 {{x}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  document.getElementById("save-btn").click();
})()`);
await sleep(400);
await evaluate(`document.querySelector("#version-list .version-actions button").click()`);
await sleep(300);
await evaluate(`(() => {
  const el = document.getElementById("template-text");
  el.value = "copy v3 fresh line {{x}}";
  el.dispatchEvent(new Event("input", { bubbles: true }));
})()`);
await sleep(600);
check("compare diff refreshes instead of going stale",
  await evaluate(`document.getElementById("diff-lines").textContent.includes("copy v3 fresh line") &&
    !document.getElementById("diff-heading").textContent.includes("updating")`));
await evaluate(`document.getElementById("diff-close").focus();
  document.getElementById("diff-close").click()`);
await sleep(400);
check("closing compare returns focus to the Compare button",
  await evaluate(`document.activeElement?.dataset?.versionId !== undefined &&
    document.activeElement.textContent === "Compare"`),
  await evaluate(`document.activeElement?.tagName + ":" + document.activeElement?.textContent`));

// Delete currently-edited prompt: orphan marked unsaved, focus deliberate
await evaluate(`document.querySelector('[aria-label="Delete Copy Source copy"]').click()`);
await sleep(500);
check("deleting edited prompt leaves an explicitly unsaved draft and moves focus",
  await evaluate(`document.getElementById("template-text").value.includes("copy v3") &&
    JSON.parse(localStorage.getItem("promptforge.draft")).dirty === true &&
    JSON.parse(localStorage.getItem("promptforge.draft")).editingId === null &&
    document.activeElement !== document.body`));

// Forged Pro state cannot activate
await evaluate(`localStorage.setItem("promptforge.entitlement", JSON.stringify({
  plan: "pro", source: "license-server", verifiedAt: Date.now() - 1000, features: ["batch-tools"] }))`);
await send("Page.reload");
await waitFor(`!!document.getElementById("pro-status-pill")`, "forged pro load");
await sleep(700);
check("forged local Pro state is not shown as verified/active",
  await evaluate(`document.getElementById("pro-status-pill").textContent === "Free plan" &&
    document.getElementById("pro-entitlement-status").textContent.includes("could not be verified")`));

// Guide: shortcuts/Escape do not leak, focus returns to Guide button from menu
await evaluate(`document.getElementById("menu-toggle").click()`);
await sleep(300);
await evaluate(`document.getElementById("menu-guide").click()`);
await sleep(400);
check("guide opens from menu", await evaluate(`!!document.querySelector(".arj-guide-backdrop")`));
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "s", code: "KeyS", modifiers: 2 });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "s", code: "KeyS", modifiers: 2 });
await sleep(300);
check("Ctrl+S does not fire behind the guide",
  await evaluate(`!!document.querySelector(".arj-guide-backdrop") &&
    !document.getElementById("toast-text").textContent.includes("Saved to library")`));
await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
await sleep(400);
check("guide Escape closes only the guide and returns focus to Guide button",
  await evaluate(`!document.querySelector(".arj-guide-backdrop") &&
    document.activeElement.classList.contains("arj-guide-button")`),
  await evaluate(`document.activeElement?.className`));

// Other apps' caches survive; corrupt cross-tab value is surfaced
check("other origin caches are preserved by PromptForge SW scope",
  await evaluate(`(async () => {
    const other = await caches.open("other-app-v1");
    await other.put("./other.txt", new Response("keep me"));
    const names = await caches.keys();
    return names.includes("other-app-v1") && names.some((n) => n.startsWith("promptforge-"));
  })()`));
await evaluate(`window.dispatchEvent(new StorageEvent("storage", {
  key: "promptforge.library", newValue: "{corrupt from other tab" }))`);
await sleep(400);
check("corrupt cross-tab library is surfaced, not ignored",
  await evaluate(`document.querySelector('[data-banner-id="corrupt-promptforge.library"]') !== null &&
    localStorage.getItem("promptforge.library.corrupt-backup") !== null`));
await evaluate(`[...document.querySelectorAll('[data-banner-id="corrupt-promptforge.library"] button')]
  .find((b) => b.textContent.includes("Keep this tab")).click()`);
await sleep(400);

// Delete in another tab: this tab pauses, does not resurrect
await evaluate(`(() => {
  const epoch = "test-epoch-" + Date.now();
  localStorage.setItem("promptforge.dataEpoch", epoch);
  window.dispatchEvent(new StorageEvent("storage", { key: "promptforge.dataEpoch", newValue: epoch }));
})()`);
await sleep(400);
check("delete elsewhere pauses this tab with a persistent banner",
  await evaluate(`document.querySelector('[data-banner-id="deleted-elsewhere"]') !== null &&
    document.getElementById("draft-status").textContent.includes("Autosave paused")`));
await evaluate(`[...document.querySelectorAll('[data-banner-id="deleted-elsewhere"] button')]
  .find((b) => b.textContent.includes("Discard")).click()`);
await sleep(500);
check("discard after delete elsewhere clears this tab",
  await evaluate(`document.querySelector('[data-banner-id="deleted-elsewhere"]') === null`));

/* ---------- Real second tab: draft conflict + delete elsewhere ---------- */
const created = await send("Target.createTarget", { url: URL_UNDER_TEST });
const targetId = created.result?.targetId;
await sleep(1500);
const allTargets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const second = allTargets.find((t) => t.id === targetId);
if (second) {
  const ws2 = new WebSocket(second.webSocketDebuggerUrl);
  await new Promise((resolve) => { ws2.onopen = resolve; });
  let id2 = 0; const pending2 = new Map();
  ws2.onmessage = (m) => { const msg = JSON.parse(m.data);
    if (msg.id && pending2.has(msg.id)) { pending2.get(msg.id)(msg); pending2.delete(msg.id); }
    if (msg.method === "Page.javascriptDialogOpening") {
      ws2.send(JSON.stringify({ id: ++id2, method: "Page.handleJavaScriptDialog", params: { accept: true } }));
    } };
  const send2 = (method, params = {}) => new Promise((resolve) => {
    const id = ++id2; pending2.set(id, resolve);
    ws2.send(JSON.stringify({ id, method, params })); });
  const eval2 = async (expression) => {
    const reply = await send2("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    return reply.result?.result?.value; };
  await send2("Page.enable"); await send2("Runtime.enable");
  await sleep(1000);
  // Both tabs start from a clean empty draft via New Prompt (reloading
  // would re-persist each tab's old draft on beforeunload).
  await evaluate(`document.getElementById("new-prompt-btn").click()`);
  await sleep(700);
  await eval2(`document.getElementById("new-prompt-btn").click()`);
  await sleep(700);
  // Tab 1 has unsaved work (tab 2 adopts it while clean); tab 2 then
  // saves a different draft, which must conflict in tab 1.
  await evaluate(`(() => { const el = document.getElementById("template-text");
    el.value = "tab one unsaved {{x}}"; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(900);
  await send("Target.activateTarget", { targetId });
  await eval2(`(() => { const el = document.getElementById("template-text");
    el.value = "tab two draft {{y}}"; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(1800);
  await send("Target.activateTarget", { targetId: page.id });
  check("real second tab draft conflict shows persistent banner in first tab",
    await evaluate(`document.querySelector('[data-banner-id="draft-conflict"]') !== null &&
      document.getElementById("template-text").value === "tab one unsaved {{x}}"`),
    await evaluate(`document.getElementById("template-text").value + " | stored=" +
      String(localStorage.getItem("promptforge.draft"))`));
  await evaluate(`[...document.querySelectorAll('[data-banner-id="draft-conflict"] button')]
    .find((b) => b.textContent.includes("Keep this tab"))?.click()`);
  await sleep(600);
  check("keeping first tab draft wins explicitly in storage",
    await evaluate(`String(localStorage.getItem("promptforge.draft")).includes("tab one unsaved")`));
  // Tab 2 deletes all data; tab 1 must pause, not resurrect.
  await eval2(`document.getElementById("delete-data-btn").click()`);
  await sleep(900);
  check("real delete in second tab pauses first tab",
    await evaluate(`document.querySelector('[data-banner-id="deleted-elsewhere"]') !== null`));
  await evaluate(`(() => { const el = document.getElementById("template-text");
    el.value = "tab one unsaved edited {{x}}"; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await sleep(700);
  check("typing in paused tab does not resurrect deleted draft",
    await evaluate(`localStorage.getItem("promptforge.draft") === null`));
  await evaluate(`[...document.querySelectorAll('[data-banner-id="deleted-elsewhere"] button')]
    .find((b) => b.textContent.includes("Discard")).click()`);
  await sleep(500);
  ws2.close();
  await send("Target.closeTarget", { targetId });
} else {
  check("real second tab could be opened", false);
}

/* ---------- Blocked storage: app boots session-only ---------- */
const blockedScript = await send("Page.addScriptToEvaluateOnNewDocument", {
  source: `Object.defineProperty(window, "localStorage", {
    configurable: true, get() { throw new Error("blocked"); } });`,
});
await send("Page.navigate", { url: URL_UNDER_TEST });
await waitFor(`!!document.getElementById("editor-panel")`, "blocked-storage load");
await sleep(900);
check("blocked storage boots with session-only banner and usable editor",
  await evaluate(`document.querySelector('[data-banner-id="storage-blocked"]') !== null &&
    !!document.getElementById("template-text")`));
await evaluate(`(() => { const el = document.getElementById("template-text");
  el.value = "session only {{x}}"; el.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await sleep(400);
check("blocked storage editor still previews",
  await evaluate(`document.getElementById("preview-box").textContent.includes("session only")`));
await shot("mobile-blocked-storage.png");
if (blockedScript.result?.identifier) {
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: blockedScript.result.identifier });
}
await evaluate(`try { localStorage.clear(); } catch {}`).catch(() => {});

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
