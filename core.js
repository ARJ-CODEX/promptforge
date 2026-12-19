/* PromptForge core logic: pure helpers shared by the browser app and Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PromptForgeCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const LIMITS = Object.freeze({
    importBytes: 2 * 1024 * 1024,
    importEntries: 1000,
    libraryEntries: 5000,
    titleChars: 80,
    templateChars: 100000,
    tagsPerPrompt: 12,
    tagChars: 32,
    iconChars: 8,
    historyEntries: 12,
    versionsPerPrompt: 20,
    diffLines: 800,
    variableValues: 200,
    renderEntries: 100,
    previewChars: 12000,
    filledChars: 500000,
    variablesPerTemplate: 200,
    variableNameChars: 128,
  });

  // {{name}}, {{name:default value}}, or {{name:choice one|choice two}}.
  // Names may contain Unicode letters, digits, spaces, underscores, and hyphens.
  const VAR_RE = /\{\{\s*([\p{L}\p{N}_\- ]+?)\s*(?::([^{}]*?))?\s*\}\}/gu;

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  // Slice by code point so emoji and other astral characters are never split
  // into lone surrogates by length caps.
  function sliceChars(value, maxChars) {
    if (typeof value !== "string") return "";
    if (value.length <= maxChars) return value;
    return [...value].slice(0, maxChars).join("");
  }

  function cleanString(value, maxChars) {
    return typeof value === "string" ? sliceChars(value, maxChars) : "";
  }

  function cleanTimestamp(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    // Clamp far-future imported stamps: they would pin sorting forever
    // and evict the just-replaced version from the capped history.
    return Math.min(Math.floor(n), Date.now() + 5 * 60 * 1000);
  }

  function sanitizeTags(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const tags = [];
    for (const raw of value) {
      if (typeof raw !== "string") continue;
      const tag = sliceChars(raw.trim().replace(/\s+/g, " "), LIMITS.tagChars).trim();
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
      if (tags.length >= LIMITS.tagsPerPrompt) break;
    }
    return tags;
  }

  function parseTags(text) {
    if (typeof text !== "string") return [];
    return sanitizeTags(text.split(/[,\n]/));
  }

  function formatTags(tags) {
    return sanitizeTags(tags).join(", ");
  }


  function contentFingerprint(value) {
    return [
      String(value.title || "").trim(),
      String(value.template || ""),
      sanitizeTags(value.tags).join("\u0001"),
      cleanString(value.icon, LIMITS.iconChars).trim(),
    ].join("\u0000");
  }

  // A version is an exact snapshot of a previously saved prompt. The
  // template is never trimmed or normalized: whitespace can be meaningful.
  function sanitizeVersion(raw, uid) {
    if (!isPlainObject(raw)) return null;
    if (typeof raw.title !== "string" || !raw.title.trim()) return null;
    if (typeof raw.template !== "string" || !raw.template.trim()) return null;
    if (raw.template.length > LIMITS.templateChars) return null;
    const id =
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.slice(0, 128)
        : typeof uid === "function"
          ? uid()
          : null;
    if (!id) return null;
    return {
      id,
      title: sliceChars(raw.title.trim(), LIMITS.titleChars),
      template: raw.template,
      tags: sanitizeTags(raw.tags),
      icon: cleanString(raw.icon, LIMITS.iconChars).trim() || "⭐",
      savedAt: cleanTimestamp(raw.savedAt ?? raw.at ?? raw.updatedAt),
    };
  }

  function validateVersions(value, uid, current) {
    if (!Array.isArray(value)) return [];
    const seenIds = new Set();
    const seenContent = new Set();
    if (current) seenContent.add(contentFingerprint(current));
    const result = [];
    // Newest first is the storage contract; sorting also repairs imports
    // whose versions arrive in another order. Ties keep input order.
    const ordered = value
      .map((raw, index) => ({ raw, index, at: isPlainObject(raw) ? cleanTimestamp(raw.savedAt ?? raw.at ?? raw.updatedAt) : 0 }))
      .sort((a, b) => b.at - a.at || a.index - b.index);
    for (const { raw } of ordered) {
      const version = sanitizeVersion(raw, uid);
      if (!version) continue;
      const fingerprint = contentFingerprint(version);
      // Drop a version identical to the current prompt and consecutive
      // duplicates; restoring either would be a no-op that churns history.
      if (seenContent.has(fingerprint)) continue;
      if (seenIds.has(version.id)) version.id = typeof uid === "function" ? uid() : `${version.id}-${result.length}`;
      seenIds.add(version.id);
      seenContent.add(fingerprint);
      result.push(version);
      if (result.length >= LIMITS.versionsPerPrompt) break;
    }
    return result;
  }

  function snapshotVersion(prompt, uid, now) {
    if (!isPlainObject(prompt) || typeof uid !== "function") return null;
    return sanitizeVersion(
      { ...prompt, id: uid(), savedAt: cleanTimestamp(now) || Date.now() },
      uid
    );
  }

  // Returns the version list for `nextPrompt` after saving over
  // `previousPrompt`: the previous saved content becomes the newest
  // version, unless nothing actually changed.
  function versionsAfterSave(previousPrompt, nextPrompt, uid, now) {
    const prior = validateVersions(previousPrompt?.versions, uid, previousPrompt);
    if (!previousPrompt || contentFingerprint(previousPrompt) === contentFingerprint(nextPrompt)) {
      return validateVersions(prior, uid, nextPrompt);
    }
    // Snapshot must be the newest version even if imported versions
    // carry clamped future stamps, or the cap would evict it.
    const stamp = Math.max(cleanTimestamp(now) || Date.now(),
      ...prior.map((v) => v.savedAt || 0));
    const snapshot = snapshotVersion(previousPrompt, uid, stamp);
    if (!snapshot) return validateVersions(prior, uid, nextPrompt);
    return validateVersions([snapshot, ...prior], uid, nextPrompt);
  }

  // Restore is reversible: the content being replaced is snapshotted as
  // the newest version of the restored prompt.
  function restoreVersion(prompt, versionId, uid, now) {
    if (!isPlainObject(prompt) || typeof uid !== "function") return null;
    const versions = validateVersions(prompt.versions, uid, prompt);
    const target = versions.find((version) => version.id === versionId);
    if (!target) return null;
    const stamp = cleanTimestamp(now) || Date.now();
    const restored = {
      ...prompt,
      title: target.title,
      template: target.template,
      tags: [...target.tags],
      icon: target.icon,
      updatedAt: stamp,
    };
    restored.versions = versionsAfterSave(prompt, restored, uid, stamp);
    return sanitizePrompt(restored, { uid });
  }

  function splitLinesExact(text) {
    // Keep a trailing empty line visible in diffs ("a\n" vs "a").
    return String(text ?? "").split("\n");
  }

  // Line diff (LCS) with common prefix/suffix trimming. Very large inputs
  // fall back to one removed block plus one added block after trimming,
  // so a hostile or huge template can never freeze the tab with O(n*m)
  // work; the fallback is still exact about which lines changed.
  function diffLines(before, after) {
    const a = splitLinesExact(before);
    const b = splitLinesExact(after);
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
    let endA = a.length;
    let endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
      endA -= 1;
      endB -= 1;
    }
    const midA = a.slice(start, endA);
    const midB = b.slice(start, endB);
    const out = a.slice(0, start).map((text) => ({ type: "same", text }));
    if (midA.length * midB.length > LIMITS.diffLines * LIMITS.diffLines) {
      for (const text of midA) out.push({ type: "remove", text });
      for (const text of midB) out.push({ type: "add", text });
    } else if (midA.length || midB.length) {
      const rows = midA.length + 1;
      const cols = midB.length + 1;
      const dp = new Uint32Array(rows * cols);
      for (let i = midA.length - 1; i >= 0; i -= 1) {
        for (let j = midB.length - 1; j >= 0; j -= 1) {
          dp[i * cols + j] =
            midA[i] === midB[j]
              ? dp[(i + 1) * cols + j + 1] + 1
              : Math.max(dp[(i + 1) * cols + j], dp[i * cols + j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < midA.length && j < midB.length) {
        if (midA[i] === midB[j]) {
          out.push({ type: "same", text: midA[i] });
          i += 1; j += 1;
        } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
          out.push({ type: "remove", text: midA[i] });
          i += 1;
        } else {
          out.push({ type: "add", text: midB[j] });
          j += 1;
        }
      }
      while (i < midA.length) { out.push({ type: "remove", text: midA[i] }); i += 1; }
      while (j < midB.length) { out.push({ type: "add", text: midB[j] }); j += 1; }
    }
    for (const text of a.slice(endA)) out.push({ type: "same", text });
    return out;
  }

  function diffStats(lines) {
    const stats = { added: 0, removed: 0, unchanged: 0 };
    for (const line of Array.isArray(lines) ? lines : []) {
      if (line.type === "add") stats.added += 1;
      else if (line.type === "remove") stats.removed += 1;
      else stats.unchanged += 1;
    }
    return stats;
  }

  function sanitizePrompt(raw, options) {
    const opts = options || {};
    if (!isPlainObject(raw)) return null;
    if (typeof raw.title !== "string" || !raw.title.trim()) return null;
    if (typeof raw.template !== "string" || !raw.template.trim()) return null;
    if (raw.template.length > LIMITS.templateChars) return null;

    const id =
      typeof raw.id === "string" && raw.id.trim() && !opts.freshId
        ? raw.id.slice(0, 128)
        : typeof opts.uid === "function"
          ? opts.uid()
          : null;
    if (!id) return null;

    const prompt = {
      id,
      icon: cleanString(raw.icon, LIMITS.iconChars).trim() || "⭐",
      title: sliceChars(raw.title.trim(), LIMITS.titleChars),
      tags: sanitizeTags(raw.tags),
      favorite: raw.favorite === true,
      template: raw.template,
      createdAt: cleanTimestamp(raw.createdAt),
      updatedAt: cleanTimestamp(raw.updatedAt),
      versions: [],
    };
    // Versions travel with the prompt so export/backup includes them.
    // Import assigns a fresh prompt ID but keeps validated versions.
    prompt.versions = validateVersions(raw.versions, opts.uid, prompt);
    return prompt;
  }

  function promptFingerprint(prompt) {
    return [
      prompt.title.trim().toLowerCase(), prompt.template,
      sanitizeTags(prompt.tags).join("\u0001"),
      cleanString(prompt.icon, LIMITS.iconChars).trim(),
      prompt.favorite ? "1" : "0",
      (Array.isArray(prompt.versions) ? prompt.versions : [])
        .map((v) => contentFingerprint(v || {})).join("\u0002"),
    ].join("\u0000");
  }

  function validateLibrary(value, uid) {
    if (!Array.isArray(value)) return [];
    const seenIds = new Set();
    const result = [];
    for (const raw of value.slice(0, LIMITS.libraryEntries)) {
      const prompt = sanitizePrompt(raw, { uid });
      if (!prompt) continue;
      if (seenIds.has(prompt.id)) {
        let next = typeof uid === "function" ? uid() : null;
        let guard = 0;
        while (!next || seenIds.has(next)) { next = `${prompt.id}-${++guard}`; }
        prompt.id = next;
      }
      seenIds.add(prompt.id);
      result.push(prompt);
    }
    return result;
  }

  // Accepts the historic bare array, a wrapped export from another tool
  // ({ prompts: [...] } / { library: [...] } / { items: [...] }), or one
  // single prompt object. Returns null when no prompt list can be found.
  function extractImportEntries(data) {
    if (Array.isArray(data)) return data;
    if (!isPlainObject(data)) return null;
    for (const key of ["prompts", "library", "items"]) {
      if (Array.isArray(data[key])) return data[key];
    }
    if (typeof data.title === "string" && typeof data.template === "string") return [data];
    return null;
  }

  function parseLibraryImport(data, existingLibrary, uid) {
    const entries = extractImportEntries(data);
    if (!entries) {
      return {
        ok: false,
        error: "Library import must be a JSON array of prompts (or an object with a prompts list).",
      };
    }
    if (entries.length > LIMITS.importEntries) {
      return {
        ok: false,
        error: `Library import has too many entries (maximum ${LIMITS.importEntries}).`,
      };
    }

    const existing = validateLibrary(existingLibrary, uid);
    const fingerprints = new Set(existing.map(promptFingerprint));
    const imported = [];
    let skipped = 0;
    let duplicates = 0;

    for (const raw of entries) {
      const prompt = sanitizePrompt(raw, { uid, freshId: true });
      if (!prompt) {
        skipped += 1;
        continue;
      }
      const fingerprint = promptFingerprint(prompt);
      if (fingerprints.has(fingerprint)) {
        duplicates += 1;
        continue;
      }
      fingerprints.add(fingerprint);
      imported.push(prompt);
    }

    if (existing.length + imported.length > LIMITS.libraryEntries) {
      return { ok: false, error: "Library would exceed the maximum supported size." };
    }

    return {
      ok: true,
      library: [...imported, ...existing],
      added: imported.length,
      skipped,
      duplicates,
    };
  }

  function sanitizeValues(value) {
    // Null-prototype object: a variable literally named "__proto__" or
    // "constructor" must store its value instead of hitting Object.prototype.
    const result = Object.create(null);
    if (!isPlainObject(value)) return result;
    let kept = 0;
    for (const [key, raw] of Object.entries(value)) {
      if (typeof raw !== "string") continue;
      if (key.length > LIMITS.variableNameChars) continue;
      result[key] = sliceChars(raw, LIMITS.templateChars);
      kept += 1;
      if (kept >= LIMITS.variableValues) break;
    }
    return result;
  }

  function validateHistory(value) {
    if (!Array.isArray(value)) return [];
    const result = [];
    for (const raw of value) {
      if (!isPlainObject(raw)) continue;
      if (typeof raw.title !== "string" || typeof raw.template !== "string") continue;
      if (!raw.template.trim() || raw.template.length > LIMITS.templateChars) continue;
      const at = Number(raw.at);
      result.push({
        title: sliceChars(raw.title.trim(), LIMITS.titleChars) || "Untitled",
        template: raw.template,
        tags: sanitizeTags(raw.tags),
        icon: cleanString(raw.icon, LIMITS.iconChars).trim() || "⭐",
        editingId: typeof raw.editingId === "string" && raw.editingId ? raw.editingId.slice(0, 128) : null,
        values: sanitizeValues(raw.values),
        at: Number.isFinite(at) && at > 0 ? at : Date.now(),
      });
      if (result.length >= LIMITS.historyEntries) break;
    }
    return result;
  }

  function validateDraft(value, library) {
    if (!isPlainObject(value)) return null;
    if (typeof value.title !== "string" || typeof value.template !== "string") return null;
    const ids = new Set((Array.isArray(library) ? library : []).map((p) => p && p.id));
    return {
      editingId: typeof value.editingId === "string" && ids.has(value.editingId) ? value.editingId : null,
      title: sliceChars(value.title, LIMITS.titleChars),
      template: sliceChars(value.template, LIMITS.templateChars),
      tags: sanitizeTags(value.tags),
      icon: cleanString(value.icon, LIMITS.iconChars).trim(),
      values: sanitizeValues(value.values),
      dirty: value.dirty === true,
    };
  }

  // Full variable specifications in first-appearance order. When the same
  // name appears with different specifications, the first one wins so the
  // form field stays stable while the user edits.
  function parseVariables(template) {
    const found = [];
    const seen = new Set();
    if (typeof template !== "string") return found;
    VAR_RE.lastIndex = 0;
    let match;
    while ((match = VAR_RE.exec(template)) !== null) {
      const name = match[1].trim();
      if (!name || name.length > LIMITS.variableNameChars || seen.has(name)) continue;
      if (found.length >= LIMITS.variablesPerTemplate) break;
      seen.add(name);
      const spec = typeof match[2] === "string" ? match[2].trim() : "";
      let choices = [];
      let defaultValue = "";
      if (spec.includes("|")) {
        choices = spec.split("|").map((part) => part.trim()).filter(Boolean).slice(0, 24);
        if (choices.length < 2) {
          defaultValue = choices[0] || "";
          choices = [];
        }
      } else if (spec) {
        defaultValue = spec;
      }
      found.push({ name, defaultValue, choices });
    }
    return found;
  }

  function detectVariables(template) {
    return parseVariables(template).map((variable) => variable.name);
  }

  function variableValue(variable, values) {
    const raw = values ? values[variable.name] : undefined;
    if (variable.choices.length) {
      // The first choice is the default, so a choice variable is never
      // left as a raw placeholder in the finished prompt.
      return variable.choices.includes(raw) ? raw : variable.choices[0];
    }
    if (typeof raw === "string" && raw.trim()) return raw;
    return variable.defaultValue || "";
  }

  function missingVariables(template, values) {
    const vals = isPlainObject(values) || (values && typeof values === "object") ? values : {};
    return parseVariables(template)
      .filter((variable) => !String(variableValue(variable, vals)).trim())
      .map((variable) => variable.name);
  }

  // Filled output is bounded: a 100k template repeating {{x}} with a
  // large value could otherwise expand to hundreds of millions of
  // characters and freeze/OOM the tab on preview, copy, or export.
  function fillTemplateDetailed(template, values) {
    if (typeof template !== "string") return { text: "", truncated: false };
    const vals = values && typeof values === "object" ? values : {};
    const specs = new Map(parseVariables(template).map((variable) => [variable.name, variable]));
    const parts = [];
    let length = 0;
    let truncated = false;
    const push = (part) => {
      if (!part || truncated) return;
      if (length + part.length > LIMITS.filledChars) {
        parts.push(sliceChars(part, LIMITS.filledChars - length));
        length = LIMITS.filledChars;
        truncated = true;
        return;
      }
      parts.push(part);
      length += part.length;
    };
    VAR_RE.lastIndex = 0;
    let cursor = 0;
    let match;
    while ((match = VAR_RE.exec(template)) !== null) {
      push(template.slice(cursor, match.index));
      const variable = specs.get(match[1].trim());
      const value = variable ? variableValue(variable, vals) : "";
      push(value.trim() ? value : match[0]);
      cursor = match.index + match[0].length;
      if (truncated) break;
    }
    if (!truncated) push(template.slice(cursor));
    return { text: parts.join(""), truncated };
  }

  function fillTemplate(template, values) {
    return fillTemplateDetailed(template, values).text;
  }

  // Single-pass preview model for very large templates. The full filled
  // text is always built exactly (copy/export/stats use it), but the
  // highlighted segments handed to the DOM are capped: laying out a
  // 100,000-character preview on every keystroke is a long task, while
  // the first previewChars characters show the result immediately.
  // Segment kinds: "text", "filled" (a substituted value), and "empty"
  // (a placeholder that is still unfilled).
  function previewModel(template, values, capChars) {
    const text = typeof template === "string" ? template : "";
    const vals = values && typeof values === "object" ? values : {};
    const cap = Number.isFinite(capChars) && capChars > 0 ? Math.floor(capChars) : LIMITS.previewChars;
    const specs = new Map(parseVariables(text).map((variable) => [variable.name, variable]));
    const segments = [];
    const filledParts = [];
    let filledLength = 0;
    let filledTruncated = false;
    const pushFilled = (part) => {
      if (!part || filledTruncated) return;
      if (filledLength + part.length > LIMITS.filledChars) {
        filledParts.push(sliceChars(part, LIMITS.filledChars - filledLength));
        filledLength = LIMITS.filledChars;
        filledTruncated = true;
        return;
      }
      filledParts.push(part);
      filledLength += part.length;
    };
    let shown = 0;
    let truncated = false;
    const pushSegment = (segmentText, kind) => {
      if (!segmentText) return;
      if (shown >= cap) { truncated = true; return; }
      let slice = segmentText;
      if (shown + slice.length > cap) {
        slice = slice.slice(0, cap - shown);
        // Never split a surrogate pair at the cap boundary.
        const last = slice.charCodeAt(slice.length - 1);
        if (last >= 0xd800 && last <= 0xdbff) slice = slice.slice(0, -1);
        truncated = true;
      }
      if (slice) segments.push({ text: slice, kind });
      shown += slice.length;
    };
    VAR_RE.lastIndex = 0;
    let cursor = 0;
    let match;
    while ((match = VAR_RE.exec(text)) !== null) {
      const before = text.slice(cursor, match.index);
      pushFilled(before);
      pushSegment(before, "text");
      const variable = specs.get(match[1].trim());
      const value = variable ? variableValue(variable, vals) : "";
      const display = value.trim() ? value : match[0];
      pushFilled(display);
      pushSegment(display, value.trim() ? "filled" : "empty");
      cursor = match.index + match[0].length;
    }
    const tail = text.slice(cursor);
    pushFilled(tail);
    pushSegment(tail, "text");
    return { segments, filled: filledParts.join(""), truncated, filledTruncated, shownChars: shown };
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Multi-token AND search over title, tags, and template, ranked so title
  // matches come first. Pure and allocation-light enough for large libraries;
  // callers cap how many results they render.
  function searchPrompts(prompts, query, options) {
    const opts = options || {};
    const list = Array.isArray(prompts) ? prompts : [];
    const tokens = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    // Case-insensitive literal patterns scan template text in place;
    // lowercasing every (possibly 100k) template per keystroke allocated
    // a full copy of the library on the search hot path.
    const tokenPatterns = tokens.map(
      (token) => new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
    );
    const tagFilter = opts.tag ? String(opts.tag).toLowerCase() : "";
    const scored = [];
    for (const prompt of list) {
      if (!prompt) continue;
      if (opts.favoritesOnly && !prompt.favorite) continue;
      // Lightweight tag read: stored prompts are already sanitized, and
      // re-sanitizing thousands of tag lists per keystroke is the hot path.
      const tags = Array.isArray(prompt.tags)
        ? prompt.tags.filter((tag) => typeof tag === "string")
        : [];
      if (tagFilter && !tags.some((tag) => tag.toLowerCase() === tagFilter)) continue;
      if (!tokens.length) {
        scored.push({ prompt, score: 0 });
        continue;
      }
      const title = String(prompt.title || "").toLowerCase();
      const tagText = tags.join(" ").toLowerCase();
      let score = 0;
      let matched = true;
      for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        if (title.includes(token)) score += 4;
        else if (tagText.includes(token)) score += 2;
        else if (tokenPatterns[i].test(String(prompt.template || ""))) score += 1;
        else { matched = false; break; }
      }
      if (matched) scored.push({ prompt, score });
    }
    if (tokens.length) scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.prompt);
  }

  function sortPrompts(prompts, mode) {
    const list = [...(Array.isArray(prompts) ? prompts : [])];
    const byTitle = (a, b) => String(a.title).localeCompare(String(b.title));
    switch (mode) {
      case "title":
        return list.sort(byTitle);
      case "recent":
        return list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0) || byTitle(a, b));
      case "favorites":
      default:
        return list.sort((a, b) => Number(b.favorite) - Number(a.favorite));
    }
  }

  function duplicatePrompt(prompt, uid, now) {
    if (!isPlainObject(prompt) || typeof uid !== "function") return null;
    const stamp = cleanTimestamp(now) || Date.now();
    const baseTitle = sliceChars(String(prompt.title || "Untitled prompt").trim(), LIMITS.titleChars - 5);
    return sanitizePrompt(
      {
        ...prompt,
        id: uid(),
        title: `${baseTitle} copy`,
        favorite: false,
        versions: [],
        createdAt: stamp,
        updatedAt: stamp,
      },
      { uid }
    );
  }

  function validatePromptInput(input) {
    const title = input && typeof input.title === "string" ? input.title : "";
    const template = input && typeof input.template === "string" ? input.template : "";
    if (!template.trim()) return { ok: false, error: "Write a template first." };
    if (template.length > LIMITS.templateChars) {
      return {
        ok: false,
        error: `Template is too long to save safely (maximum ${LIMITS.templateChars.toLocaleString("en-US")} characters). Shorten it or export it as a .txt file.`,
      };
    }
    if ([...title.trim()].length > LIMITS.titleChars) {
      return { ok: false, error: `Title is too long (maximum ${LIMITS.titleChars} characters).` };
    }
    return { ok: true };
  }

  function textStats(text) {
    const value = typeof text === "string" ? text : "";
    // Count words by scanning matches; trim().split() copied and split
    // the whole (possibly 100k) text on every preview render.
    let words = 0;
    const wordPattern = /\S+/g;
    while (wordPattern.exec(value) !== null) words += 1;
    return { chars: value.length, words, tokens: estimateTokens(value) };
  }

  // Rough token estimate only: real counts depend on each model's
  // tokenizer, which is far too large to ship offline. This heuristic
  // tracks typical BPE behavior better than a flat chars/4: short
  // words are usually one token, long words split roughly every four
  // characters, digit runs split every three digits, CJK characters
  // are about one token each, and punctuation/emoji count on their
  // own. The UI always labels the result with "~" and "est.".
  function estimateTokens(value) {
    if (!value) return 0;
    let tokens = 0;
    const chunkPattern =
      /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]|[A-Za-z\u00c0-\u024f]+|[0-9]+|[^\sA-Za-z0-9\u00c0-\u024f\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/gu;
    let match;
    while ((match = chunkPattern.exec(value)) !== null) {
      const chunk = match[0];
      const first = chunk.codePointAt(0);
      if (/^[0-9]+$/.test(chunk)) tokens += Math.ceil(chunk.length / 3);
      else if (/^[A-Za-z\u00c0-\u024f]+$/.test(chunk)) tokens += Math.max(1, Math.round(chunk.length / 4));
      else if (first > 0xffff) tokens += 2; // most emoji encode as 1-2 tokens
      else tokens += 1;
    }
    return tokens;
  }

  function createSafeStorage(storage, onError, onSuccess) {
    const report = typeof onError === "function" ? onError : function () {};
    const succeed = typeof onSuccess === "function" ? onSuccess : function () {};
    // Blocked storage (cookies/site data disabled, some private modes):
    // accessing localStorage itself can throw, and callers pass null then.
    // Fall back to session-only memory so the app still works, and say so
    // via `persistent: false` instead of crashing on boot.
    const usable =
      storage &&
      typeof storage.getItem === "function" &&
      typeof storage.setItem === "function" &&
      typeof storage.removeItem === "function";
    const memory = new Map();
    const backing = usable
      ? storage
      : {
          getItem: (key) => (memory.has(key) ? memory.get(key) : null),
          setItem: (key, value) => memory.set(key, String(value)),
          removeItem: (key) => memory.delete(key),
        };
    // Quarantine without destroying an earlier quarantined copy: use the
    // first free .corrupt-backup[.N] slot. Returns the backup key or null
    // when the backup write itself failed (quota/blocked), so callers can
    // report that honestly instead of claiming a backup was kept.
    function quarantine(key, raw) {
      for (let slot = 1; slot <= 5; slot += 1) {
        const backupKey = slot === 1 ? `${key}.corrupt-backup` : `${key}.corrupt-backup.${slot}`;
        try {
          const existing = backing.getItem(backupKey);
          if (existing === raw) return backupKey;
          if (existing !== null) continue;
          backing.setItem(backupKey, raw);
          return backupKey;
        } catch {
          return null;
        }
      }
      return null;
    }
    return {
      persistent: Boolean(usable),
      quarantine,
      listKeys(prefix) {
        const keys = [];
        try {
          if (usable && typeof backing.length === "number" && typeof backing.key === "function") {
            for (let i = 0; i < backing.length; i += 1) {
              const key = backing.key(i);
              if (key && (!prefix || key.startsWith(prefix))) keys.push(key);
            }
          } else {
            for (const key of memory.keys()) {
              if (!prefix || key.startsWith(prefix)) keys.push(key);
            }
          }
        } catch (error) {
          report(error, prefix || "");
        }
        return keys;
      },
      load(key, fallback) {
        let raw;
        try {
          raw = backing.getItem(key);
        } catch (error) {
          report(error, key);
          return fallback;
        }
        if (raw === null) return fallback;
        try {
          const parsed = JSON.parse(raw);
          succeed(key);
          return parsed;
        } catch (error) {
          const backupKey = quarantine(key, raw);
          report(error, key, { quarantined: Boolean(backupKey), backupKey });
          return fallback;
        }
      },
      save(key, value) {
        try {
          backing.setItem(key, JSON.stringify(value));
          succeed(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      remove(key) {
        try {
          backing.removeItem(key);
          succeed(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      saveText(key, value) {
        try {
          backing.setItem(key, String(value));
          succeed(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      loadText(key, fallback) {
        try {
          const value = backing.getItem(key);
          return value === null ? fallback : value;
        } catch (error) {
          report(error, key);
          return fallback;
        }
      },
    };
  }

  async function performCopy(text, clipboard, fallbackCopy) {
    if (clipboard && typeof clipboard.writeText === "function") {
      try {
        await clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to the legacy path.
      }
    }
    if (typeof fallbackCopy !== "function") return false;
    try {
      return (await fallbackCopy(text)) === true;
    } catch {
      return false;
    }
  }


  /* ---------- Pro, entitlements, and feature flags ----------
   * Honest-commerce architecture: no payment provider, sponsor page,
   * crypto wallet, or license-verification service is configured yet,
   * so COMMERCE holds placeholders only (null / empty). Nothing in
   * this app can take payment, and a license key typed into the UI
   * can never activate Pro locally: activation requires a verified
   * entitlement record issued by a future license service. Every
   * feature that exists today is free and stays free. */
  const COMMERCE = Object.freeze({
    paymentProvider: null,
    sponsorUrl: null,
    cryptoWallets: Object.freeze([]),
    licenseVerification: "not-configured",
  });

  // Single source of truth for plan gating. `status: "planned"` means
  // the feature does not exist yet and its flag is always off, even
  // for a verified Pro entitlement, until it actually ships.
  const FEATURES = Object.freeze([
    Object.freeze({ id: "prompt-library", plan: "free", status: "available", label: "Prompt library, tags, favorites, and search" }),
    Object.freeze({ id: "variables-preview", plan: "free", status: "available", label: "Variables, live preview, copy, and .txt export" }),
    Object.freeze({ id: "version-history", plan: "free", status: "available", label: "Version history with compare and restore" }),
    Object.freeze({ id: "backup-import-export", plan: "free", status: "available", label: "Backup export and validated import" }),
    Object.freeze({ id: "offline-pwa", plan: "free", status: "available", label: "Offline use after first load, no account" }),
    Object.freeze({ id: "curated-prompt-packs", plan: "pro", status: "planned", label: "Curated prompt packs by A.R.J" }),
    Object.freeze({ id: "batch-tools", plan: "pro", status: "planned", label: "Batch tools: bulk tagging and extra export formats" }),
    Object.freeze({ id: "priority-support", plan: "pro", status: "planned", label: "Priority support from A.R.J" }),
  ]);
  const FEATURE_BY_ID = new Map(FEATURES.map((feature) => [feature.id, feature]));

  const FREE_ENTITLEMENT = Object.freeze({
    plan: "free", status: "free", source: null,
    verifiedAt: 0, expiresAt: 0, features: Object.freeze([]),
  });

  // License keys are issued by a future license service in the form
  // PF-XXXX-XXXX-XXXX-XXXX. Format validation is local and proves
  // nothing about ownership; it only catches typing mistakes early.
  function normalizeLicenseKey(value) {
    if (typeof value !== "string") return "";
    return value.toUpperCase().replace(/[\s-]+/g, "");
  }

  function validateLicenseKeyFormat(value) {
    const compact = normalizeLicenseKey(value);
    if (!compact) return { ok: false, code: "empty", error: "Enter a license key first." };
    if (!/^PF[A-Z0-9]{16}$/.test(compact)) {
      return {
        ok: false, code: "invalid-format",
        error: "That key does not match the expected format PF-XXXX-XXXX-XXXX-XXXX. Check for typing mistakes.",
      };
    }
    const groups = compact.slice(2).match(/.{4}/g);
    return { ok: true, normalized: `PF-${groups.join("-")}` };
  }

  function maskLicenseKey(value) {
    const check = validateLicenseKeyFormat(value);
    if (!check.ok) return "";
    return `PF-••••-••••-••••-${check.normalized.slice(-4)}`;
  }

  // Stored entitlement state is untrusted input (anyone can edit
  // localStorage and write source:"license-server" by hand), so a stored
  // record alone can never prove Pro. While no license verification
  // service is configured, every stored Pro claim is invalid/unverifiable
  // and the free plan applies. Only when verification is configured (the
  // record was just returned by that service, passed in via options) can
  // a well-formed, unexpired record be active.
  function validateEntitlementState(raw, now, options) {
    const at = cleanTimestamp(now) || Date.now();
    const verificationConfigured =
      isPlainObject(options) &&
      (options.verificationConfigured === true || options.licenseVerification === "configured");
    if (!isPlainObject(raw)) return { ...FREE_ENTITLEMENT, features: [] };
    if (raw.plan !== "pro" || raw.source !== "license-server" || !verificationConfigured) {
      return { ...FREE_ENTITLEMENT, features: [], status: raw.plan === "pro" ? "invalid" : "free" };
    }
    const verifiedAt = cleanTimestamp(raw.verifiedAt);
    const expiresAt = cleanTimestamp(raw.expiresAt);
    if (!verifiedAt || verifiedAt > at + 5 * 60 * 1000) {
      return { ...FREE_ENTITLEMENT, features: [], status: "invalid" };
    }
    const features = Array.isArray(raw.features)
      ? [...new Set(raw.features.filter((id) => FEATURE_BY_ID.get(id)?.plan === "pro"))]
      : [];
    if (expiresAt && expiresAt <= at) {
      return { plan: "free", status: "expired", source: "license-server", verifiedAt, expiresAt, features };
    }
    return { plan: "pro", status: "active", source: "license-server", verifiedAt, expiresAt, features };
  }

  // Feature flags: free available features are always on; planned
  // features are always off; shipped Pro features need an active
  // verified entitlement (optionally scoped to its feature list).
  function resolveFeatureFlags(rawState, now, options) {
    const state = validateEntitlementState(rawState, now, options);
    const flags = {};
    for (const feature of FEATURES) {
      if (feature.status !== "available") flags[feature.id] = false;
      else if (feature.plan === "free") flags[feature.id] = true;
      else {
        flags[feature.id] =
          state.status === "active" &&
          (state.features.length === 0 || state.features.includes(feature.id));
      }
    }
    return flags;
  }

  function hasFeature(rawState, featureId, now, options) {
    if (!FEATURE_BY_ID.has(featureId)) return false;
    return resolveFeatureFlags(rawState, now, options)[featureId] === true;
  }

  // The activation decision the UI acts on. With no verification
  // service configured, a well-formed key is reported honestly as
  // unverifiable right now; it is never stored and never unlocks
  // anything. When a service exists, the UI sends the key there and
  // stores only the verified entitlement record it returns.
  function planLicenseActivation(value, commerce) {
    const check = validateLicenseKeyFormat(value);
    if (!check.ok) return { ok: false, status: check.code, message: check.error };
    const config = isPlainObject(commerce) ? commerce : COMMERCE;
    if (config.licenseVerification !== "configured") {
      return {
        ok: false,
        status: "verification-unavailable",
        maskedKey: maskLicenseKey(value),
        message:
          "This key has a valid format, but PromptForge Pro is not available yet and license verification is not configured, so the key cannot be checked or activated. Nothing was stored and no payment was taken. Every current feature remains free.",
      };
    }
    return { ok: true, status: "ready-to-verify", normalized: check.normalized, maskedKey: maskLicenseKey(value) };
  }

  return {
    LIMITS,
    VAR_RE,
    isPlainObject,
    sliceChars,
    sanitizeTags,
    parseTags,
    formatTags,
    sanitizePrompt,
    contentFingerprint,
    sanitizeVersion,
    validateVersions,
    snapshotVersion,
    versionsAfterSave,
    restoreVersion,
    diffLines,
    diffStats,
    validateLibrary,
    extractImportEntries,
    parseLibraryImport,
    sanitizeValues,
    validateHistory,
    validateDraft,
    parseVariables,
    detectVariables,
    missingVariables,
    fillTemplate,
    fillTemplateDetailed,
    previewModel,
    escapeHtml,
    searchPrompts,
    sortPrompts,
    duplicatePrompt,
    validatePromptInput,
    textStats,
    createSafeStorage,
    performCopy,
    COMMERCE,
    FEATURES,
    FREE_ENTITLEMENT,
    normalizeLicenseKey,
    validateLicenseKeyFormat,
    maskLicenseKey,
    validateEntitlementState,
    resolveFeatureFlags,
    hasFeature,
    planLicenseActivation,
  };
});
