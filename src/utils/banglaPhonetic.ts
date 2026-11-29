// Built-in Avro-style Bangla phonetic transliterator for users on English-only keyboards.

const VOWELS: Array<[string, string, string]> = [
  // [roman, independent, dependent (kar)]
  ['rri', 'ঋ', 'ৃ'],
  ['OI', 'ঐ', 'ৈ'],
  ['OU', 'ঔ', 'ৌ'],
  ['oo', 'উ', 'ু'],
  ['au', 'ঔ', 'ৌ'],
  ['oi', 'ঐ', 'ৈ'],
  ['ou', 'ঔ', 'ৌ'],
  ['a', 'আ', 'া'],
  ['i', 'ই', 'ি'],
  ['I', 'ঈ', 'ী'],
  ['u', 'উ', 'ু'],
  ['U', 'ঊ', 'ূ'],
  ['e', 'এ', 'ে'],
  ['E', 'এ', 'ে'],
  ['O', 'ও', 'ো'],
  ['o', 'অ', '']
];

const CONSONANTS: Array<[string, string]> = [
  // Multi-char patterns ordered longest-first
  ['kSh', 'ক্ষ'],
  ['kkh', 'ক্ষ'],
  ['Ng', 'ঙ'],
  ['ng', 'ং'],
  ['NG', 'ঞ'],
  ['ch', 'ছ'],
  ['c', 'চ'],
  ['kh', 'খ'],
  ['gh', 'ঘ'],
  ['jh', 'ঝ'],
  ['Th', 'ঠ'],
  ['Dh', 'ঢ'],
  ['th', 'থ'],
  ['dh', 'ধ'],
  ['ph', 'ফ'],
  ['bh', 'ভ'],
  ['sh', 'শ'],
  ['Sh', 'ষ'],
  ['Rh', 'ঢ়'],
  ['k', 'ক'],
  ['g', 'গ'],
  ['j', 'জ'],
  ['T', 'ট'],
  ['D', 'ড'],
  ['N', 'ণ'],
  ['t', 'ত'],
  ['d', 'দ'],
  ['n', 'ন'],
  ['p', 'প'],
  ['f', 'ফ'],
  ['b', 'ব'],
  ['v', 'ভ'],
  ['m', 'ম'],
  ['z', 'য'],
  ['r', 'র'],
  ['l', 'ল'],
  ['S', 'ষ'],
  ['s', 'স'],
  ['h', 'হ'],
  ['R', 'ড়'],
  ['y', 'য়'],
  ['Y', 'য়'],
  ['w', 'ও'],
  ['q', 'ক']
];

const SPECIAL_SYMBOLS: Record<string, string> = {
  '^': 'ঁ',
  ':': 'ঃ',
  '.': '।',
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯'
};

// Common exact word overrides for crisp everyday Bangla spelling
const WORD_OVERRIDES: Record<string, string> = {
  ami: 'আমি',
  amra: 'আমরা',
  tumi: 'তুমি',
  tomra: 'তোমরা',
  apni: 'আপনি',
  bangla: 'বাংলা',
  bangladesh: 'বাংলাদেশ',
  desh: 'দেশ',
  desher: 'দেশের',
  bhalo: 'ভালো',
  valo: 'ভালো',
  kivabe: 'কীভাবে',
  kibhabe: 'কীভাবে',
  ki: 'কি',
  kee: 'কী',
  ei: 'এই',
  ebong: 'এবং',
  ar: 'আর',
  ek: 'এক',
  ektu: 'একটু',
  hoy: 'হয়',
  hobe: 'হবে',
  hocche: 'হচ্ছে',
  niye: 'নিয়ে',
  kore: 'করে',
  kora: 'করা',
  parbo: 'পারব',
  pari: 'পারি',
  jatio: 'জাতীয়',
  jatiyo: 'জাতীয়',
  nirbachon: 'নির্বাচন',
  nirbachoner: 'নির্বাচনের',
  folafol: 'ফলাফল',
  rajnoitik: 'রাজনৈতিক',
  bissho: 'বিশ্ব',
  manush: 'মানুষ',
  shomoy: 'সময়',
  somoy: 'সময়',
  shikkha: 'শিক্ষা',
  biggan: 'বিজ্ঞান',
  sundor: 'সুন্দর',
  shundor: 'সুন্দর',
  protidin: 'প্রতিদিন',
  onushilon: 'অনুশীলন',
  goti: 'গতি',
  vhul: 'ভুল',
  bhul: 'ভুল',
  shothik: 'সঠিক',
  sothik: 'সঠিক'
};

export function transliteratePhoneticWord(input: string): string {
  if (!input) return '';

  // Preserve leading/trailing punctuation
  const match = input.match(/^([^\w^:]*)(.*?)([^\w^:]*)$/);
  if (!match) return input;
  const [, prefix, core, suffix] = match;

  const mapPunct = (str: string) =>
    str
      .split('')
      .map((ch) => (ch === '.' ? '।' : SPECIAL_SYMBOLS[ch] ?? ch))
      .join('');

  if (!core) {
    return mapPunct(input);
  }

  const lowerCore = core.toLowerCase();
  if (WORD_OVERRIDES[core] || WORD_OVERRIDES[lowerCore]) {
    const exact = WORD_OVERRIDES[core] ?? WORD_OVERRIDES[lowerCore];
    return `${mapPunct(prefix)}${exact}${mapPunct(suffix)}`;
  }

  let out = '';
  let i = 0;
  let lastWasConsonant = false;

  while (i < core.length) {
    // Explicit z-phala or r-phala / ref / hasanta helpers
    if (core.slice(i, i + 2) === ',,') {
      out += '্';
      i += 2;
      lastWasConsonant = false;
      continue;
    }

    // Check special symbols (digits, chandrabindu, bisarga)
    const ch = core[i];
    if (SPECIAL_SYMBOLS[ch]) {
      out += SPECIAL_SYMBOLS[ch];
      i += 1;
      lastWasConsonant = false;
      continue;
    }

    // Check vowels
    let matchedVowel = false;
    for (const [roman, indep, dep] of VOWELS) {
      if (core.startsWith(roman, i)) {
        if (lastWasConsonant) {
          out += dep;
        } else {
          out += indep;
        }
        i += roman.length;
        lastWasConsonant = false;
        matchedVowel = true;
        break;
      }
    }
    if (matchedVowel) continue;

    // Check consonants
    let matchedConsonant = false;
    for (const [roman, bangla] of CONSONANTS) {
      if (core.startsWith(roman, i)) {
        if (lastWasConsonant) {
          // Handle juktoborno automatically when two consonants are adjacent,
          // except 'ng' (অনুস্বার) or 'y' (অন্তঃস্থ য়)
          if (roman === 'ng') {
            out += 'ং';
            lastWasConsonant = false;
          } else if (roman === 'y' || roman === 'Y') {
            out += '্য';
            lastWasConsonant = true;
          } else {
            out += '্' + bangla;
            lastWasConsonant = true;
          }
        } else {
          out += bangla;
          lastWasConsonant = bangla !== 'ং';
        }
        i += roman.length;
        matchedConsonant = true;
        break;
      }
    }
    if (matchedConsonant) continue;

    // Fallback: keep character as-is
    out += ch;
    i += 1;
    lastWasConsonant = false;
  }

  return `${mapPunct(prefix)}${out}${mapPunct(suffix)}`;
}

export function transliteratePhoneticLive(text: string): string {
  // Transliterate all tokens while preserving exact whitespace
  return text.replace(/[^\s]+/g, (token) => transliteratePhoneticWord(token));
}
