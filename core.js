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
    variableValues: 200,
    renderEntries: 100,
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
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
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

    return {
      id,
      icon: cleanString(raw.icon, LIMITS.iconChars).trim() || "⭐",
      title: sliceChars(raw.title.trim(), LIMITS.titleChars),
      tags: sanitizeTags(raw.tags),
      favorite: raw.favorite === true,
      template: raw.template,
      createdAt: cleanTimestamp(raw.createdAt),
      updatedAt: cleanTimestamp(raw.updatedAt),
    };
  }

  function promptFingerprint(prompt) {
    return `${prompt.title.trim().toLowerCase()}\u0000${prompt.template}`;
  }

  function validateLibrary(value, uid) {
    if (!Array.isArray(value)) return [];
    const seenIds = new Set();
    const result = [];
    for (const raw of value.slice(0, LIMITS.libraryEntries)) {
      const prompt = sanitizePrompt(raw, { uid });
      if (!prompt) continue;
      if (seenIds.has(prompt.id)) prompt.id = uid();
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
      library: [...imported.reverse(), ...existing],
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
    for (const [key, raw] of Object.entries(value).slice(0, LIMITS.variableValues)) {
      if (typeof raw === "string") {
        result[sliceChars(key, 128)] = raw.slice(0, LIMITS.templateChars);
      }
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
    if (value.template.length > LIMITS.templateChars) return null;
    const ids = new Set((Array.isArray(library) ? library : []).map((p) => p && p.id));
    return {
      editingId: typeof value.editingId === "string" && ids.has(value.editingId) ? value.editingId : null,
      title: sliceChars(value.title, LIMITS.titleChars),
      template: value.template,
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
      if (!name || seen.has(name)) continue;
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

  function fillTemplate(template, values) {
    if (typeof template !== "string") return "";
    const vals = values && typeof values === "object" ? values : {};
    const specs = new Map(parseVariables(template).map((variable) => [variable.name, variable]));
    VAR_RE.lastIndex = 0;
    return template.replace(VAR_RE, (whole, rawName) => {
      const variable = specs.get(rawName.trim());
      if (!variable) return whole;
      const value = variableValue(variable, vals);
      return value.trim() ? value : whole;
    });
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
    const tagFilter = opts.tag ? String(opts.tag).toLowerCase() : "";
    const scored = [];
    for (const prompt of list) {
      if (!prompt) continue;
      if (opts.favoritesOnly && !prompt.favorite) continue;
      const tags = sanitizeTags(prompt.tags);
      if (tagFilter && !tags.some((tag) => tag.toLowerCase() === tagFilter)) continue;
      if (!tokens.length) {
        scored.push({ prompt, score: 0 });
        continue;
      }
      const title = String(prompt.title || "").toLowerCase();
      const tagText = tags.join(" ").toLowerCase();
      let templateText = null; // Lowercased lazily: templates can be large.
      let score = 0;
      let matched = true;
      for (const token of tokens) {
        if (title.includes(token)) score += 4;
        else if (tagText.includes(token)) score += 2;
        else {
          if (templateText === null) templateText = String(prompt.template || "").toLowerCase();
          if (templateText.includes(token)) score += 1;
          else { matched = false; break; }
        }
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
    return {
      chars: value.length,
      words: value.trim() ? value.trim().split(/\s+/).length : 0,
      tokens: Math.ceil(value.length / 4),
    };
  }

  function createSafeStorage(storage, onError, onSuccess) {
    const report = typeof onError === "function" ? onError : function () {};
    const succeed = typeof onSuccess === "function" ? onSuccess : function () {};
    return {
      load(key, fallback) {
        let raw;
        try {
          raw = storage.getItem(key);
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
          // Quarantine corrupt data instead of letting the next save destroy
          // the only copy. Best effort: quota may also block the backup.
          try { storage.setItem(`${key}.corrupt-backup`, raw); } catch { /* ignore */ }
          report(error, key);
          return fallback;
        }
      },
      save(key, value) {
        try {
          storage.setItem(key, JSON.stringify(value));
          succeed(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      remove(key) {
        try {
          storage.removeItem(key);
          succeed(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      saveText(key, value) {
        try {
          storage.setItem(key, String(value));
          succeed(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      loadText(key, fallback) {
        try {
          const value = storage.getItem(key);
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

  return {
    LIMITS,
    VAR_RE,
    isPlainObject,
    sliceChars,
    sanitizeTags,
    parseTags,
    formatTags,
    sanitizePrompt,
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
    escapeHtml,
    searchPrompts,
    sortPrompts,
    duplicatePrompt,
    validatePromptInput,
    textStats,
    createSafeStorage,
    performCopy,
  };
});
