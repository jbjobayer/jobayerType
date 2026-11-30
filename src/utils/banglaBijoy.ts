// Built-in UniBijoy (Bijoy Unicode) Bangla keyboard mapping.

const BIJOY_CHAR_MAP: Record<string, string> = {
  // Top row
  q: 'ঙ',
  Q: 'ং',
  w: 'য',
  W: 'য়',
  e: 'ড',
  E: 'ঢ',
  r: 'প',
  R: 'ফ',
  t: 'ট',
  T: 'ঠ',
  y: 'চ',
  Y: 'ছ',
  u: 'জ',
  U: 'ঝ',
  i: 'হ',
  I: 'ঞ',
  o: 'গ',
  O: 'ঘ',
  p: 'ড়',
  P: 'ঢ়',

  // Home row
  a: 'ৃ',
  A: 'র্',
  s: 'ু',
  S: 'ূ',
  d: 'ি',
  D: 'ী',
  f: 'া',
  F: 'অ',
  g: '্',
  G: '।',
  h: 'ব',
  H: 'ভ',
  j: 'ক',
  J: 'খ',
  k: 'ত',
  K: 'থ',
  l: 'দ',
  L: 'ধ',

  // Bottom row
  z: '্র',
  Z: '্য',
  x: 'ও',
  X: 'ৌ',
  c: 'ে',
  C: 'ৈ',
  v: 'র',
  V: 'ল',
  b: 'ন',
  B: 'ণ',
  n: 'স',
  N: 'ষ',
  m: 'ম',
  M: 'শ',

  // Digits & Symbols
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
  '&': 'ঁ',
  '\\': 'ৎ',
  '|': 'ঃ',
};

// Independent vowel shortcuts when preceded by Hasanta ('g' -> '্')
const HASANTA_VOWEL_COMBO: Record<string, string> = {
  f: 'আ',
  d: 'ই',
  D: 'ঈ',
  s: 'উ',
  S: 'ঊ',
  a: 'ঋ',
  c: 'এ',
  C: 'ঐ',
  x: 'ও',
  X: 'ঔ',
};

export function applyBijoyKeystroke(currentText: string, typedChar: string): string {
  if (!typedChar) return currentText;

  // Handle 'g' (্) + vowel key -> independent vowel
  if (currentText.endsWith('্') && HASANTA_VOWEL_COMBO[typedChar]) {
    return currentText.slice(0, -1) + HASANTA_VOWEL_COMBO[typedChar];
  }

  // Handle 'ে' + 'া' ('f') -> 'ো', and 'ৈ' + 'া' -> 'ৌ'
  if (typedChar === 'f') {
    if (currentText.endsWith('ে')) {
      return currentText.slice(0, -1) + 'ো';
    }
    if (currentText.endsWith('ৈ')) {
      return currentText.slice(0, -1) + 'ৌ';
    }
  }

  const mapped = BIJOY_CHAR_MAP[typedChar];
  if (mapped !== undefined) {
    return currentText + mapped;
  }

  return currentText + typedChar;
}

export const BIJOY_CHEATSHEET: Array<{ keys: string; bangla: string; example: string }> = [
  { keys: 'g + f / d / D / s / S', bangla: 'আ / ই / ঈ / উ / ঊ', example: 'gf → আ, gs → উ' },
  { keys: 'g + a / c / C / x / X', bangla: 'ঋ / এ / ঐ / ও / ঔ', example: 'gc → এ, F → অ' },
  { keys: 'j / J / o / O / q', bangla: 'ক / খ / গ / ঘ / ঙ', example: 'jf → কা, o → গ' },
  { keys: 'y / Y / u / U / I', bangla: 'চ / ছ / জ / ঝ / ঞ', example: 'yf → চা, u → জ' },
  { keys: 't / T / e / E / B', bangla: 'ট / ঠ / ড / ঢ / ণ', example: 'tfj → টাক' },
  { keys: 'k / K / l / L / b', bangla: 'ত / থ / দ / ধ / ন', example: 'kl → তদ, b → ন' },
  { keys: 'r / R / h / H / m', bangla: 'প / ফ / ব / ভ / ম', example: 'hf → বা, m → ম' },
  { keys: 'g / z / Z / A / G', bangla: '্ (যুক্ত) / ্র / ্য / র্ / ।', example: 'jgb → ক্ন, G → ।' },
];
