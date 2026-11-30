import { normalizeSpaces, splitGraphemes } from './typingMetrics';

const KEY_ERRORS_STORAGE_KEY = 'bornogoti_key_errors_v1';

export function loadKeyErrorCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(KEY_ERRORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function clearKeyErrorCounts(): void {
  try {
    localStorage.removeItem(KEY_ERRORS_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}

export function recordSessionKeyErrors(targetText: string, typedText: string): void {
  if (!typedText.trim()) return;
  const targetWords = normalizeSpaces(targetText).split(' ').filter(Boolean);
  const endsWithSpace = /\s$/.test(typedText);
  const typedTokens = typedText.trimStart().split(/\s+/).filter(Boolean);
  const inspectCount = Math.min(
    targetWords.length,
    endsWithSpace ? typedTokens.length : Math.max(0, typedTokens.length)
  );

  const counts = loadKeyErrorCounts();
  let changed = false;

  for (let i = 0; i < inspectCount; i++) {
    const expected = targetWords[i];
    const typed = typedTokens[i] ?? '';
    if (!typed || expected === typed) continue;

    const expG = splitGraphemes(expected);
    const typG = splitGraphemes(typed);
    const len = Math.max(expG.length, typG.length);

    for (let j = 0; j < len; j++) {
      const eChar = expG[j];
      const tChar = typG[j];
      if (eChar && eChar !== tChar) {
        const normalizedKey = /^[A-Za-z]$/.test(eChar) ? eChar.toLowerCase() : eChar;
        counts[normalizedKey] = (counts[normalizedKey] ?? 0) + 1;
        changed = true;
      }
    }
  }

  if (!changed) return;
  try {
    localStorage.setItem(KEY_ERRORS_STORAGE_KEY, JSON.stringify(counts));
  } catch {
    // Ignore storage error
  }
}
