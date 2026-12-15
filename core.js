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
  });

  const VAR_RE = /\{\{\s*([A-Za-z0-9_\- ]+?)\s*\}\}/g;

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function cleanString(value, maxChars) {
    return typeof value === "string" ? value.slice(0, maxChars) : "";
  }

  function sanitizeTags(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const tags = [];
    for (const raw of value) {
      if (typeof raw !== "string") continue;
      const tag = raw.trim().replace(/\s+/g, " ").slice(0, LIMITS.tagChars);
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
      title: raw.title.trim().slice(0, LIMITS.titleChars),
      tags: sanitizeTags(raw.tags),
      favorite: raw.favorite === true,
      template: raw.template,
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

  function parseLibraryImport(data, existingLibrary, uid) {
    if (!Array.isArray(data)) {
      return { ok: false, error: "Library import must be a JSON array." };
    }
    if (data.length > LIMITS.importEntries) {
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

    for (const raw of data) {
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
    if (!isPlainObject(value)) return {};
    const result = {};
    for (const [key, raw] of Object.entries(value).slice(0, 200)) {
      if (typeof raw === "string") result[key.slice(0, 128)] = raw.slice(0, LIMITS.templateChars);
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
        title: raw.title.trim().slice(0, LIMITS.titleChars) || "Untitled",
        template: raw.template,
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
      title: value.title.slice(0, LIMITS.titleChars),
      template: value.template,
      tags: sanitizeTags(value.tags),
      values: sanitizeValues(value.values),
      dirty: value.dirty === true,
    };
  }

  function detectVariables(template) {
    const found = [];
    if (typeof template !== "string") return found;
    VAR_RE.lastIndex = 0;
    let match;
    while ((match = VAR_RE.exec(template)) !== null) {
      const name = match[1].trim();
      if (name && !found.includes(name)) found.push(name);
    }
    return found;
  }

  function missingVariables(template, values) {
    const vals = isPlainObject(values) ? values : {};
    return detectVariables(template).filter((name) => !String(vals[name] ?? "").trim());
  }

  function fillTemplate(template, values) {
    if (typeof template !== "string") return "";
    const vals = isPlainObject(values) ? values : {};
    VAR_RE.lastIndex = 0;
    return template.replace(VAR_RE, (whole, rawName) => {
      const value = vals[rawName.trim()];
      return typeof value === "string" && value.trim() ? value : whole;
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

  function createSafeStorage(storage, onError) {
    const report = typeof onError === "function" ? onError : function () {};
    return {
      load(key, fallback) {
        try {
          const raw = storage.getItem(key);
          return raw === null ? fallback : JSON.parse(raw);
        } catch (error) {
          report(error, key);
          return fallback;
        }
      },
      save(key, value) {
        try {
          storage.setItem(key, JSON.stringify(value));
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      remove(key) {
        try {
          storage.removeItem(key);
          return true;
        } catch (error) {
          report(error, key);
          return false;
        }
      },
      saveText(key, value) {
        try {
          storage.setItem(key, String(value));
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
    sanitizeTags,
    parseTags,
    formatTags,
    sanitizePrompt,
    validateLibrary,
    parseLibraryImport,
    sanitizeValues,
    validateHistory,
    validateDraft,
    detectVariables,
    missingVariables,
    fillTemplate,
    escapeHtml,
    createSafeStorage,
    performCopy,
  };
});
