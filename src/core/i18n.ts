export type Dictionary = Record<string, string>;
export const DEFAULT_LOCALE = 'it';

let dictionary: Dictionary = {};

export function setDictionary(next: Dictionary): void {
  dictionary = next;
}

export async function loadLocale(lang: string = DEFAULT_LOCALE): Promise<void> {
  const res = await fetch(`locales/${lang}.json`);
  if (!res.ok) throw new Error(`Locale ${lang}: HTTP ${res.status}`);
  setDictionary(await res.json());
  document.documentElement.lang = lang;
}

/** Looks up a dot-notation key. A missing key is returned as is, so it is visible on screen. */
export function t(key: string, params: Record<string, string | number> = {}): string {
  const text = dictionary[key];
  if (text === undefined) {
    console.warn(`Missing translation: ${key}`);
    return key;
  }
  return text.replace(/\{(\w+)\}/g, (match, name) => String(params[name] ?? match));
}
