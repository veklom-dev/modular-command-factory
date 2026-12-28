import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '..', 'locales');
export const SUPPORTED_LOCALES = Object.freeze(['en-CA', 'fr-CA', 'es']);
const SUPPORTED_SET = new Set(SUPPORTED_LOCALES);
const cache = new Map();

export function normalizeLocale(input) {
  if (!input) return 'en-CA';
  const raw = String(input).trim();
  if (SUPPORTED_SET.has(raw)) return raw;
  const lower = raw.toLowerCase();
  if (lower.startsWith('fr')) return 'fr-CA';
  if (lower.startsWith('es')) return 'es';
  return 'en-CA';
}

export function loadDictionary(locale = 'en-CA') {
  const norm = normalizeLocale(locale);
  if (cache.has(norm)) return cache.get(norm);
  const filePath = path.join(LOCALES_DIR, `${norm}.json`);
  const dict = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  cache.set(norm, dict);
  return dict;
}

function collectLeafKeys(obj, prefix = '', out = new Set()) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const key of Object.keys(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
      collectLeafKeys(obj[key], next, out);
    } else {
      out.add(next);
    }
  }
  return out;
}

export function auditLocaleParity() {
  const baseline = collectLeafKeys(loadDictionary('en-CA'));
  const missingByLocale = {};
  const extraByLocale = {};
  for (const loc of SUPPORTED_LOCALES) {
    if (loc === 'en-CA') continue;
    const keys = collectLeafKeys(loadDictionary(loc));
    const missing = [...baseline].filter((k) => !keys.has(k));
    const extra = [...keys].filter((k) => !baseline.has(k));
    if (missing.length > 0) missingByLocale[loc] = missing;
    if (extra.length > 0) extraByLocale[loc] = extra;
  }
  return {
    locales: SUPPORTED_LOCALES,
    totalKeys: baseline.size,
    missingByLocale,
    extraByLocale,
    inSync: Object.keys(missingByLocale).length === 0 && Object.keys(extraByLocale).length === 0,
  };
}

export function createTranslator(locale = 'en-CA') {
  const dict = loadDictionary(locale);
  const fallback = loadDictionary('en-CA');

  function lookup(source, keyPath) {
    const parts = keyPath.split('.');
    let cur = source;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, part)) {
        cur = cur[part];
      } else {
        return undefined;
      }
    }
    return typeof cur === 'string' ? cur : undefined;
  }

  function t(keyPath, vars = {}) {
    const template = lookup(dict, keyPath) ?? lookup(fallback, keyPath) ?? keyPath;
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) =>
      Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : `{${k}}`
    );
  }

  return { locale: dict.meta.locale, dict, t };
}
