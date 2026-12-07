import { GameLanguage } from '../types/game';

// Curated Space Shooter English word banks tiered by complexity & ship class

export const GAME_WORDS_TIER_1: string[] = [
  'star', 'moon', 'nova', 'beam', 'void', 'warp', 'ship', 'core',
  'flux', 'bolt', 'wing', 'scan', 'lock', 'fire', 'glow', 'halo',
  'dust', 'orb', 'ion', 'jet', 'ray', 'sun', 'sky', 'arc',
  'code', 'fast', 'jump', 'dash', 'zero', 'unit', 'wave', 'zoom',
  'peak', 'rise', 'sync', 'link', 'node', 'grid', 'gate', 'line',
  'byte', 'chip', 'ping', 'echo', 'axis', 'spin', 'drift', 'loop',
  'dawn', 'dusk', 'mist', 'gale', 'volt', 'atom', 'neon', 'dark',
  'blue', 'gold', 'iron', 'rust', 'kite', 'zone', 'true',
];

export const GAME_WORDS_TIER_2: string[] = [
  'planet', 'comet', 'orbit', 'laser', 'shield', 'rocket', 'photon', 'nebula',
  'galaxy', 'quasar', 'pulsar', 'meteor', 'launch', 'thruster', 'beacon', 'cosmos',
  'sensor', 'vector', 'matrix', 'signal', 'target', 'ignite', 'strike', 'defend',
  'plasma', 'fusion', 'engine', 'cockpit', 'flight', 'module', 'stream', 'tunnel',
  'binary', 'cipher', 'kernel', 'router', 'packet', 'server', 'portal', 'silver',
  'carbon', 'chrome', 'cobalt', 'copper', 'quartz', 'energy', 'motion', 'anchor',
  'bridge', 'bunker', 'charge', 'deploy', 'escape', 'impact', 'mirror', 'origin',
  'patrol', 'radius', 'sphere', 'switch', 'temple', 'update', 'voyage',
  'river', 'delta', 'metro', 'rebel', 'flood', 'grain', 'climate', 'budget',
];

export const GAME_WORDS_TIER_3: string[] = [
  'starlight', 'asteroid', 'supernova', 'hyperdrive', 'trajectory', 'horizon',
  'telemetry', 'satellite', 'navigator', 'command', 'interceptor', 'spacecraft',
  'afterburn', 'deflector', 'radiation', 'gravitation', 'ionosphere', 'celestial',
  'constellation', 'expedition', 'frequency', 'algorithm', 'quantum', 'velocity',
  'momentum', 'resonance', 'spectrum', 'terminal', 'vanguard', 'chronicle',
  'eclipse', 'parallax', 'kinetic', 'protocol', 'cybernetic', 'titanium',
  'observatory', 'perimeter', 'precision', 'turbulence', 'wavelength', 'ignition',
  'singularity', 'atmospheric', 'propulsion', 'shielding', 'discovery',
  'heritage', 'monsoon', 'victory', 'glacier', 'stadium', 'reform', 'harvest',
];

export const GAME_WORDS_TIER_4: string[] = [
  'interstellar', 'astrophysics', 'acceleration', 'communication', 'circumference',
  'synchronization', 'electromagnetic', 'reconnaissance', 'constellations', 'countermeasure',
  'microprocessor', 'infrastructure', 'transformation', 'thermodynamics', 'exosphere',
  'gravitational', 'superluminal', 'photosphere', 'magnetosphere', 'stabilization',
  'cybersecurity', 'authentication', 'architecture', 'configuration', 'instrumentation',
  'extraordinary', 'multiplication', 'determination', 'implementation',
  'sustainability', 'modernization', 'sovereignty', 'precipitation', 'agriculture',
];

// Curated Bangla Unicode word banks tiered by complexity & ship class

export const GAME_BANGLA_WORDS_TIER_1: string[] = [
  'আম', 'কল', 'ঘর', 'জল', 'বই', 'ফল', 'মন', 'দিন',
  'রাত', 'হাত', 'পা', 'মুখ', 'চোখ', 'নাক', 'কান', 'বন',
  'নদী', 'ফুল', 'লাল', 'নীল', 'কাল', 'সাদা', 'বড়', 'ছোট',
  'গান', 'ধান', 'চাল', 'ডাল', 'দুধ', 'মাছ', 'পাখি', 'চাঁদ',
  'তারা', 'মেঘ', 'রোদ', 'ঝড়', 'মাটি', 'বাড়ি', 'গাড়ি', 'পথ',
  'দোল', 'খেলা', 'মেলা', 'বেলা', 'ছায়া', 'মায়া', 'আশা', 'ভাষা',
  'কথা', 'সময়', 'জয়', 'ভয়', 'ছয়', 'নয়', 'দশ', 'এক',
  'খবর', 'গতি', 'ডাক', 'থানা', 'ধরা', 'শিশু', 'হাসি', 'উষা',
].map((w) => w.normalize('NFC'));

export const GAME_BANGLA_WORDS_TIER_2: string[] = [
  'বিজয়', 'সকাল', 'বিকাল', 'দুপুর', 'বাগান', 'পুকুর', 'সাগর', 'পাহাড়',
  'ঝরনা', 'সবুজ', 'হলুদ', 'গোলাপ', 'শাপলা', 'দোয়েল', 'ময়না', 'কোকিল',
  'বকুল', 'শিউলি', 'কদম', 'পলাশ', 'শিমুল', 'নদীতে', 'শহরে', 'গ্রামে',
  'দেশের', 'মানুষ', 'জীবন', 'আলোয়', 'ছুটি', 'খাতা', 'কলম', 'টেবিল',
  'চেয়ার', 'জানালা', 'দরজা', 'উঠান', 'ফসল', 'কৃষক', 'জেলে', 'নৌকা',
  'বিমান', 'রকেট', 'আকাশ', 'বাতাস', 'তারকা', 'আলো', 'মেঘলা', 'ভোরের',
  'আগুন', 'উদয়', 'গগন', 'তরঙ্গ', 'ধবল', 'নীলিমা', 'পবন', 'রঙের',
  'ইলিশ', 'পদ্মা', 'মেঘনা', 'দাবা', 'পারুল', 'মুকুল', 'বর্ষণ', 'কবুতর',
].map((w) => w.normalize('NFC'));

export const GAME_BANGLA_WORDS_TIER_3: string[] = [
  'শিক্ষা', 'বিজ্ঞান', 'সুন্দর', 'স্বাধীন', 'বাংলা', 'প্রযুক্তি', 'ভবিষ্যৎ', 'স্বপ্ন',
  'সৃষ্টি', 'প্রকৃতি', 'আনন্দ', 'বন্ধুত্ব', 'বিশ্বাস', 'সংগ্রাম', 'প্রচেষ্টা', 'সম্মান',
  'পরিশ্রম', 'উন্নতি', 'সাফল্য', 'দক্ষতা', 'দ্রুত', 'লক্ষ্য', 'মহাকাশ', 'মহাবিশ্ব',
  'নক্ষত্র', 'সূর্যোদয়', 'প্রভাতি', 'রঙিন', 'স্পন্দন', 'গন্তব্য', 'প্রেরণা', 'উদ্দীপনা',
  'অসীম', 'উজ্জ্বল', 'শক্তি', 'কক্ষপথ', 'ধূমকেতু', 'উল্কা', 'জ্যোতিষ্ক', 'সূর্য',
  'বৃষ্টি', 'অগ্নি', 'তীব্র', 'সন্ধ্যা', 'রাত্রি', 'বিদ্যুৎ', 'চুম্বক', 'তরুণ',
  'মেট্রোরেল', 'সততা', 'ঐতিহ্য', 'অরণ্য', 'শতাব্দী', 'নজরুল', 'রোকেয়া', 'জোছনা',
].map((w) => w.normalize('NFC'));

export const GAME_BANGLA_WORDS_TIER_4: string[] = [
  'বাংলাদেশ', 'মহাকাশযান', 'জ্যোতির্বিজ্ঞান', 'আলোকবর্ষ', 'যোগাযোগ', 'প্রতিরক্ষা',
  'মহাকর্ষ', 'সৌরজগৎ', 'তথ্যপ্রযুক্তি', 'কম্পিউটার', 'সফটওয়্যার', 'অনুশীলন',
  'গতিশীলতা', 'স্বয়ংক্রিয়', 'আত্মবিশ্বাস', 'একাগ্রতা', 'সৃজনশীলতা', 'প্রতিযোগিতা',
  'দূরদর্শিতা', 'বিস্ময়কর', 'অপরিহার্য', 'পর্যবেক্ষণ', 'বিশ্লেষণ', 'গবেষণাগার',
  'মহাশূন্য', 'নক্ষত্রপুঞ্জ', 'ছায়াপথ', 'দিগন্তরেখা', 'অভিযাত্রী', 'আন্তর্জাতিক',
  'সময়ানুবর্তিতা', 'সার্বভৌমত্ব', 'অবকাঠামো', 'সংরক্ষণ', 'কৃষিনির্ভর', 'অর্থনীতি',
].map((w) => w.normalize('NFC'));

function getFirstCodePoint(word: string, language: GameLanguage): string {
  const first = Array.from(word.normalize('NFC'))[0] ?? '';
  return language === 'en' ? first.toLowerCase() : first;
}

export function pickWordForEnemy(
  tier: 1 | 2 | 3 | 4,
  usedFirstLetters: Set<string>,
  recentlyUsedWords: Set<string>,
  language: GameLanguage = 'en'
): string {
  const pool =
    language === 'bn'
      ? tier === 1
        ? GAME_BANGLA_WORDS_TIER_1
        : tier === 2
          ? GAME_BANGLA_WORDS_TIER_2
          : tier === 3
            ? GAME_BANGLA_WORDS_TIER_3
            : GAME_BANGLA_WORDS_TIER_4
      : tier === 1
        ? GAME_WORDS_TIER_1
        : tier === 2
          ? GAME_WORDS_TIER_2
          : tier === 3
            ? GAME_WORDS_TIER_3
            : GAME_WORDS_TIER_4;

  // Prefer words whose starting character is NOT currently active on screen
  const distinctStart = pool.filter(
    (w) =>
      !usedFirstLetters.has(getFirstCodePoint(w, language)) &&
      !recentlyUsedWords.has(w)
  );
  if (distinctStart.length > 0) {
    return distinctStart[Math.floor(Math.random() * distinctStart.length)];
  }

  const anyDistinctStart = pool.filter(
    (w) => !usedFirstLetters.has(getFirstCodePoint(w, language))
  );
  if (anyDistinctStart.length > 0) {
    return anyDistinctStart[Math.floor(Math.random() * anyDistinctStart.length)];
  }

  return pool[Math.floor(Math.random() * pool.length)];
}
