import { SmartLearnLanguage, SmartLearnStage } from '../types/typing';

export interface SmartStageMeta {
  stage: SmartLearnStage;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
}

export const ENGLISH_STAGES: SmartStageMeta[] = [
  {
    stage: 1,
    titleBn: 'ধাপ ১: বর্ণ (Letters)',
    titleEn: 'Letters',
    subtitleBn: 'ফ্রিকোয়েন্সি অনুযায়ী অক্ষর আনলক ও ফ্লুয়েন্সি অনুশীলন',
  },
  {
    stage: 2,
    titleBn: 'ধাপ ২: অক্ষর সংযোগ (Combos)',
    titleEn: 'Letter Combos',
    subtitleBn: 'দ্রুতগতির বাইগ্রাম ও অক্ষর-সংযোগ অনুশীলন',
  },
  {
    stage: 3,
    titleBn: 'ধাপ ৩: সাধারণ শব্দ (Words)',
    titleEn: 'Common Words',
    subtitleBn: 'দুর্বল অক্ষর-কেন্দ্রিক নিয়মিত ইংরেজি শব্দ অনুশীলন',
  },
  {
    stage: 4,
    titleBn: 'ধাপ ৪: কঠিন শব্দ (Difficult)',
    titleEn: 'Difficult Words',
    subtitleBn: 'দীর্ঘ ও জটিল বানানের ইংরেজি শব্দে নির্ভুলতা বৃদ্ধি',
  },
  {
    stage: 5,
    titleBn: 'ধাপ ৫: পূর্ণাঙ্গ বাক্য (Sentences)',
    titleEn: 'Sentences',
    subtitleBn: 'বাস্তব ইংরেজি বাক্যে গতি ও ছন্দের অনুশীলন',
  },
];

export const BANGLA_STAGES: SmartStageMeta[] = [
  {
    stage: 1,
    titleBn: 'ধাপ ১: মৌলিক বর্ণ',
    titleEn: 'Basic Letters',
    subtitleBn: 'সর্বাধিক ব্যবহৃত বাংলা বর্ণ ক্রমান্বয়ে আনলক ও অনুশীলন',
  },
  {
    stage: 2,
    titleBn: 'ধাপ ২: কার ও ফলা',
    titleEn: 'Kars & Pholas',
    subtitleBn: 'স্বরচিহ্ন (া ি ী ু ূ ৃ ে ৈ ো ৌ) ও ফলা (্র ্য র্) অনুশীলন',
  },
  {
    stage: 3,
    titleBn: 'ধাপ ৩: যুক্তবর্ণ',
    titleEn: 'Conjuncts',
    subtitleBn: 'ক্ষ, ত্র, জ্ঞ, ন্ত, স্ত-সহ গুরুত্বপূর্ণ যুক্তবর্ণে দক্ষতা অর্জন',
  },
  {
    stage: 4,
    titleBn: 'ধাপ ৪: কঠিন শব্দ',
    titleEn: 'Difficult Words',
    subtitleBn: 'একাধিক যুক্তবর্ণ ও দীর্ঘ বাংলা শব্দ নির্ভুলভাবে টাইপ',
  },
  {
    stage: 5,
    titleBn: 'ধাপ ৫: পূর্ণাঙ্গ বাক্য',
    titleEn: 'Sentences',
    subtitleBn: 'পূর্ণাঙ্গ বাংলা বাক্যে ইউনিকোড টাইপিং ফ্লুয়েন্সি',
  },
];

export function getStageMetas(lang: SmartLearnLanguage): SmartStageMeta[] {
  return lang === 'bn' ? BANGLA_STAGES : ENGLISH_STAGES;
}

// Keybr-inspired progressive letter unlock order for English
export const ENGLISH_LETTER_ORDER: string[] = [
  'e', 'n', 'i', 't', 'r', 'l',
  's', 'a', 'o', 'u', 'd', 'c',
  'm', 'p', 'g', 'h', 'b', 'f',
  'y', 'k', 'w', 'v', 'j', 'x',
  'q', 'z',
];

export const ENGLISH_INITIAL_UNLOCKED = ['e', 'n', 'i', 't', 'r', 'l'];

export const ENGLISH_COMBOS: string[] = [
  'th', 'he', 'in', 'er', 'an', 're', 'nd', 'on', 'en', 'at',
  'ou', 'ed', 'ha', 'to', 'or', 'it', 'is', 'es', 'ng', 'te',
  'st', 'ar', 'nt', 've', 'co', 'me', 'de', 'hi', 'ri', 'ro',
  'ic', 'ne', 'ea', 'ra', 'ce', 'li', 'ch', 'll', 'be', 'ma',
  'si', 'om', 'ur', 'ca', 'el', 'ta', 'la', 'ns', 'di', 'fo',
  'tion', 'ing', 'the', 'and', 'ent', 'ion', 'for', 'her', 'ter', 'con',
];

export const ENGLISH_COMMON_WORDS: string[] = [
  'ten', 'net', 'let', 'tie', 'lie', 'tin', 'lit', 'ill', 'till', 'tell',
  'in', 'it', 'tree', 'reel', 'leer', 'teen', 'tier', 'tine', 'rein', 'lint',
  'rill', 'lilt', 'trill', 'tiller', 'intent', 'retell', 'lent', 'nil', 'nit', 'ire',
  'time', 'line', 'nine', 'tire', 'rent', 'tent', 'letter', 'little', 'title',
  'enter', 'inner', 'inter', 'inert', 'tile', 'rite', 'site', 'sent', 'lest', 'nest',
  'rest', 'test', 'east', 'seat', 'neat', 'lean', 'real', 'read', 'lead', 'deal',
  'near', 'ear', 'year', 'clear', 'clean', 'learn', 'early', 'earth', 'heart', 'start',
  'set', 'sat', 'sit', 'sin', 'son', 'not', 'ton', 'one', 'note', 'tone', 'stone',
  'rail', 'rain', 'sail', 'tail', 'nail', 'late', 'rate', 'star', 'art', 'ant', 'tea',
  'eat', 'sea', 'see', 'sale', 'tale', 'lane', 'sane', 'nose', 'rose', 'lose', 'sole',
  'role', 'lore', 'sore', 'sort', 'torn', 'iron', 'lion', 'list', 'last', 'fast', 'salt',
  'tall', 'all', 'call', 'fall', 'cold', 'told', 'sold', 'old', 'bold', 'land', 'sand',
  'hand', 'band', 'stand', 'send', 'tend', 'mend', 'end', 'and', 'out', 'our', 'turn',
  'run', 'sun', 'fun', 'nut', 'cut', 'but', 'put', 'true', 'rule', 'blue', 'clue',
  'smart', 'part', 'plan', 'plant', 'plate', 'place', 'space', 'speed', 'sound', 'round',
  'found', 'ground', 'around', 'cloud', 'world', 'word', 'work', 'write', 'right', 'light',
  'night', 'might', 'sight', 'bright', 'bring', 'thing', 'think', 'thank', 'track', 'train',
  'brain', 'grain', 'great', 'green', 'group', 'grow', 'shown', 'known', 'power', 'point',
  'focus', 'force', 'form', 'first', 'final', 'field', 'build', 'built', 'guide', 'quick',
  'quiet', 'quite', 'quote', 'equal', 'exact', 'extra', 'exist', 'next', 'text', 'zero',
  'zone', 'jazz', 'buzz', 'puzzle', 'value', 'voice', 'video', 'visit', 'vital', 'valid',
  'magic', 'major', 'maker', 'model', 'modern', 'music', 'human', 'habit', 'happy', 'heavy',
  'daily', 'drive', 'dream', 'drink', 'craft', 'scale', 'score', 'skill', 'study', 'style',
  'solid', 'solve', 'south', 'north', 'water', 'watch', 'write', 'young', 'youth', 'zebra',
  'frame', 'fresh', 'front', 'fruit', 'fully', 'funny', 'giant', 'given', 'glass', 'grace',
  'judge', 'knife', 'knock', 'level', 'local', 'logic', 'lunch', 'lucky', 'month', 'money',
  'mount', 'mouse', 'movie', 'never', 'noise', 'ocean', 'offer', 'often', 'order', 'other',
  'owner', 'paper', 'party', 'peace', 'phase', 'phone', 'photo', 'piece', 'pilot', 'pitch',
  'plain', 'plane', 'pride', 'prime', 'print', 'prize', 'proof', 'proud', 'prove', 'queen',
  'quest', 'radio', 'raise', 'range', 'rapid', 'ratio', 'reach', 'react', 'reply', 'river',
  'rough', 'route', 'royal', 'rural', 'sense', 'serve', 'seven', 'shade', 'shape', 'share',
  'sharp', 'sheet', 'shift', 'shine', 'short', 'shout', 'sight', 'since', 'sixth', 'skill',
  'sleep', 'slide', 'small', 'smile', 'smoke', 'solid', 'sorry', 'spare', 'speak', 'spend',
  'split', 'sport', 'staff', 'stage', 'stand', 'state', 'steel', 'stick', 'still', 'stock',
  'stone', 'store', 'storm', 'story', 'strip', 'stuck', 'stuff', 'sugar', 'suite', 'super',
  'sweet', 'table', 'taken', 'taste', 'teach', 'thank', 'theme', 'there', 'these', 'thick',
  'third', 'those', 'three', 'throw', 'tight', 'today', 'topic', 'total', 'touch', 'tough',
  'tower', 'trade', 'treat', 'trend', 'trial', 'tribe', 'trick', 'tried', 'truck', 'truly',
  'trust', 'truth', 'twice', 'under', 'union', 'unity', 'until', 'upper', 'upset', 'urban',
  'usage', 'usual', 'valid', 'vital', 'waste', 'wheel', 'where', 'which', 'while', 'white',
  'whole', 'whose', 'woman', 'worth', 'would', 'wound', 'wrong', 'wrote', 'yield', 'young',
  'listen', 'silent', 'tinsel', 'inlet', 'liner', 'inter', 'inner', 'enter', 'entire', 'retire',
  'trite', 'title', 'little', 'letter', 'rattle', 'settle', 'tester', 'street', 'sister', 'artist',
  'listen', 'retain', 'rental', 'retail', 'detail', 'attain', 'talent', 'latent', 'intent', 'tenet',
  'stint', 'print', 'spirit', 'strict', 'direct', 'select', 'client', 'notice', 'reason', 'season',
  'lesson', 'person', 'center', 'recent', 'secret', 'create', 'relate', 'rotate', 'action', 'nation',
  'station', 'notion', 'portion', 'motion', 'caution', 'option', 'senior', 'mentor', 'nature', 'return',
  'strain', 'stream', 'stride', 'string', 'strong', 'social', 'single', 'simple', 'sample', 'planet',
];

export const ENGLISH_DIFFICULT_WORDS: string[] = [
  'rhythm', 'acknowledgement', 'conscientious', 'psychology', 'maintenance',
  'bureaucracy', 'fluorescent', 'guarantee', 'hierarchy', 'millennium',
  'occurrence', 'perseverance', 'questionnaire', 'surveillance', 'temperature',
  'extraordinary', 'pronunciation', 'acquaintance', 'entrepreneur', 'phenomenon',
  'simultaneous', 'characteristic', 'comprehensive', 'determination', 'infrastructure',
  'responsibility', 'recommendation', 'representation', 'chronological', 'authenticity',
  'juxtaposition', 'equilibrium', 'hypothetical', 'kaleidoscope', 'labyrinth',
  'metamorphic', 'nevertheless', 'orchestrate', 'paradoxical', 'quintessential',
  'reminiscence', 'sophisticated', 'transparency', 'unpredictable', 'vulnerability',
  'whimsical', 'xenophobia', 'zealous', 'abbreviation', 'accessibility',
  'accomplishment', 'accountability', 'administration', 'collaboration', 'communication',
  'concentration', 'configuration', 'customization', 'efficiency', 'environment',
  'experimentation', 'flexibility', 'implementation', 'optimization', 'visualization',
  'infrastructure', 'modernization', 'precipitation', 'sovereignty', 'undernourishment',
  'entrepreneurship', 'expenditure', 'automation', 'agricultural', 'deforestation',
  'sustainability', 'reproducibility', 'institution', 'meteorological', 'manufacturing',
  'retention', 'relentless', 'settlement', 'newsletter', 'literature', 'intolerance', 'interstellar',
  'attentive', 'initiative', 'reiterate', 'territorial', 'alternation', 'orientation', 'restoration',
  'translation', 'illustration', 'coordination', 'consideration', 'determination', 'concentration',
  'presentation', 'construction', 'instruction', 'destination', 'combination', 'calculation',
];

export const ENGLISH_SENTENCES: string[] = [
  'ten little trees line the silent street near ten tall lanterns.',
  'real talent lets true learners retain clean notes in less time.',
  'listen closely to inner rhythm and train every letter in silent ease.',
  'careful learners practice clean lines and master steady speed.',
  'consistent attention builds strong control across common letter patterns.',
  'Consistent daily practice builds lasting muscle memory and effortless speed.',
  'Focus on accuracy first, and clean typing velocity will naturally follow.',
  'Quiet focus turns difficult letter combinations into smooth rhythmic motion.',
  'Every mistake reveals which key deserves extra calm attention in the next round.',
  'Quick brown foxes jump gracefully over lazy wooden fences near the quiet river.',
  'Expert typists keep their eyes on the passage while their fingers glide cleanly.',
  'Balanced hand posture prevents fatigue during long sessions of concentrated work.',
  'Modern software engineering rewards clarity, discipline, and steady improvement.',
  'Small measurable gains every morning compound into remarkable fluency over time.',
  'Precision under gentle pressure prepares you for real typing exams and deadlines.',
  'Careful rhythm beats frantic rushing whenever complex vocabulary appears on screen.',
  'Patient repetition strengthens weak finger reaches until every keystroke feels natural.',
  'Great communication begins when thoughts flow straight to text without hesitation.',
  'Extraordinary craftsmanship grows from deliberate training and honest self review.',
  'Zen concentration transforms challenging paragraphs into satisfying momentum.',
  'Jaguars, zebras, and vibrant quetzals explore jungle valleys beneath azure skies.',
  'Relax your wrists, trust your home row anchors, and keep a steady cadence.',
  'Tracking per-key accuracy exposes subtle blind spots across top and bottom rows.',
  'Typography, layout, and feedback work together to support deep visual focus.',
  'Verify your progress weekly and celebrate every milestone in accuracy and speed.',
  'Curbing money laundering and raising bank interest rates encouraged deposits across the economy.',
  'Alluvial plains and seasonal monsoon rainfall sustain diverse rice and vegetable farming.',
  'Dhaka Metro Rail connects busy urban corridors cleanly and saves commuters hours daily.',
  'National poet Kazi Nazrul Islam inspired generations with messages of courage and equality.',
  'Begum Rokeya championed education for women despite strict social barriers of her era.',
  'Global hunger metrics measure undernourishment, child stunting, wasting, and mortality rates.',
  'Modernizing tax administration through digital automation widens revenue collection fairly.',
  'Rivers constantly reshape fertile delta landscapes across Bangladesh between June and October.',
  'Transitioning toward solar and wind power helps protect vulnerable coastal ecosystems.',
  'Public and private employers increasingly value fast typing, data skills, and clear writing.',
  'Rural fairs bring communities together through folk songs, crafts, and shared heritage.',
  'Honesty and strict punctuality form the enduring foundation of professional trust.',
];

// --- BANGLA UNICODE CURRICULUM ---

export const BANGLA_LETTER_ORDER: string[] = [
  'ক', 'ত', 'ন', 'ম', 'র', 'স',
  'ব', 'প', 'দ', 'ল', 'জ', 'গ',
  'চ', 'হ', 'শ', 'য', 'ভ', 'ধ',
  'ট', 'ড', 'অ', 'আ', 'ই', 'উ',
  'এ', 'ও', 'খ', 'ঘ', 'ছ', 'ঝ',
  'ঠ', 'ঢ', 'থ', 'ফ', 'য়', 'ড়',
  'ণ', 'ষ', 'ঙ', 'ঈ', 'ঐ', 'ৎ',
];

export const BANGLA_INITIAL_UNLOCKED = ['ক', 'ত', 'ন', 'ম', 'র', 'স'];

export const BANGLA_KAR_PHOLA_UNITS: string[] = [
  'া', 'ি', 'ী', 'ু', 'ূ', 'ৃ', 'ে', 'ৈ', 'ো', 'ৌ',
  'ং', 'ঃ', 'ঁ', '্র', '্য', 'র্',
];

export const BANGLA_STARTER_KARS = ['া', 'ি', 'ে'];

export const BANGLA_JUKTO_UNITS: string[] = [
  'ক্ষ', 'ত্র', 'জ্ঞ', 'ন্ত', 'ন্দ', 'স্ত', 'ক্ত', 'ম্প',
  'ঙ্ক', 'ত্ত', 'দ্ব', 'স্ব', 'শ্চ', 'ষ্ট', 'ণ্ড', 'স্প',
  'ঙ্গ', 'ন্ন', 'ল্প', 'ব্ধ', 'স্থ', 'দ্ধ',
];

export const BANGLA_STARTER_JUKTO = ['ক্ষ', 'ত্র', 'ন্ত'];

export const BANGLA_SIMPLE_WORDS: string[] = [
  'কর', 'তর', 'নর', 'মর', 'সর', 'কম', 'তম', 'নম', 'রম', 'সম',
  'মন', 'তন', 'সন', 'কন', 'রস', 'মস', 'নস', 'তস', 'করম', 'নরম',
  'গরম', 'কলম', 'সময়', 'শহর', 'নগর', 'খবর', 'বদন', 'মদন', 'সকল', 'অমল',
  'কমল', 'সরল', 'তরল', 'নকল', 'অচল', 'সফল', 'ফসল', 'জল', 'ফল', 'দল',
  'বল', 'কল', 'চল', 'তল', 'মল', 'গল', 'হল', 'বন', 'জন', 'ধন',
  'পণ', 'রণ', 'কণ', 'ক্ষণ', 'পবন', 'ভবন', 'গগন', 'নয়ন', 'চয়ন', 'শয়ন',
  'দহন', 'বহন', 'গহন', 'সহন', 'কথন', 'পতন', 'রতন', 'যতন', 'মতন', 'শপথ',
  'পথ', 'রথ', 'মত', 'শত', 'গত', 'হত', 'নত', 'কত', 'যত', 'সত',
  'সব', 'তব', 'রব', 'কব', 'জব', 'দম', 'যম', 'ভয়', 'জয়', 'নয়',
  'হয়', 'লয়', 'রয়', 'ক্ষয়', 'ব্যয়', 'ধর', 'ভর', 'ঘর', 'চর', 'পর',
  'ঝড়', 'বড়', 'দৃঢ়', 'পড়', 'গড়', 'চড়', 'নড়', 'ঝর', 'ছল', 'ঢল',
  'ঠক', 'ঢক', 'খর', 'ঘন', 'ছন', 'থর', 'ফর', 'আশা', 'ইট', 'উট',
  'এক', 'ওই', 'অপর', 'আসল', 'উঠ', 'এখন', 'ওজন', 'কথা', 'গল্প',
];

export const BANGLA_KAR_PHOLA_WORDS: string[] = [
  // আ-কার (া)
  'কাজ', 'নাম', 'পাতা', 'বাবা', 'মামা', 'দাদা', 'আকাশ', 'বাতাস', 'খাবার', 'সকাল', 'বাগান', 'ভাষা',
  // ই-কার (ি)
  'দিন', 'চিনি', 'লিখি', 'পাখি', 'চিঠি', 'শিশির', 'মিষ্টি', 'লিপি', 'গিরি', 'তিন', 'বিকাল', 'হাসি',
  // ঈ-কার (ী)
  'নদী', 'জীবন', 'শীতল', 'নীরব', 'তীর', 'বীর', 'গভীর', 'নীল', 'ধীর', 'শরীর', 'সঙ্গী', 'প্রাণী',
  // উ-কার (ু)
  'ফুল', 'চুল', 'সুখ', 'মুখ', 'দুপুর', 'মধুর', 'সবুজ', 'পুকুর', 'মানুষ', 'কুকুর', 'শুরু', 'গুরু',
  // ঊ-কার (ূ)
  'দূর', 'মূল', 'ধূসর', 'ভূমি', 'রূপ', 'কূপ', 'নূতন', 'সূর্য', 'দূত', 'চূড়া', 'পূজা', 'মূল্য',
  // ঋ-কার (ৃ)
  'কৃষি', 'পৃথিবী', 'মৃদু', 'হৃদয়', 'তৃণ', 'দৃশ্য', 'বৃষ্টি', 'সৃষ্টি', 'গৃহ', 'মৃত্যু', 'কৃতী', 'বৃহৎ',
  // এ-কার (ে)
  'দেশ', 'মেঘ', 'খেলা', 'ছেলে', 'বেলা', 'তেল', 'রেল', 'দেয়াল', 'চেয়ার', 'লেখা', 'শেষ', 'কেমন',
  // ঐ-কার (ৈ)
  'বৈকাল', 'তৈরি', 'সৈনিক', 'দৈনিক', 'বৈঠক', 'চৈত্র', 'শৈশব', 'নৈশ', 'বৈভব', 'দৈর্ঘ্য', 'জৈব', 'কৈশোর',
  // ও-কার (ো)
  'ভোর', 'চোখ', 'শোনা', 'আলো', 'ভালো', 'কালো', 'খোলা', 'রোজ', 'লোক', 'সোনা', 'তোমার', 'কোথায়',
  // ৌ-কার (ৌ)
  'নৌকা', 'গৌরব', 'দৌড়', 'মৌসুমি', 'পৌষ', 'সৌরভ', 'যৌবন', 'কৌশল', 'মৌন', 'লৌহ', 'চৌকি', 'সৌন্দর্য',
  // ং, ঃ, ঁ
  'বাংলা', 'সংগীত', 'রং', 'সঙ', 'অংশ', 'মাংস', 'দুঃখ', 'নিঃশ্বাস', 'পুনঃ', 'চাঁদ', 'বাঁশি', 'হাঁস', 'কাঁথা', 'পাঁচ',
  // র-ফলা (্র), য-ফলা (্য), রেফ (র্)
  'প্রথম', 'গ্রাম', 'প্রাণ', 'শ্রম', 'ভ্রমণ', 'প্রিয়', 'ক্রয়', 'দ্রুত', 'গ্রহ', 'স্রোত',
  'সত্য', 'ন্যায়', 'বিদ্যা', 'ধন্য', 'অন্য', 'জন্য', 'কল্যাণ', 'ব্যবহার', 'ব্যাখ্যা', 'সহ্য',
  'কর্ম', 'ধর্ম', 'বর্ণ', 'পূর্ণ', 'স্বর্ণ', 'তর্ক', 'শর্ত', 'গর্ব', 'পর্বত', 'অর্থ', 'সূর্য', 'কার্য',
];

export const BANGLA_JUKTO_WORDS: string[] = [
  // ক্ষ
  'শিক্ষা', 'রক্ষা', 'পরীক্ষা', 'দক্ষ', 'ক্ষমা', 'লক্ষ্য', 'লক্ষণ', 'অক্ষর', 'কক্ষ', 'প্রশিক্ষণ',
  // ত্র
  'পত্র', 'ছাত্র', 'মাত্র', 'সূত্র', 'চিত্র', 'মিত্র', 'যাত্রা', 'ক্ষেত্র', 'নেত্র', 'স্বাধীনতা', 'পবিত্র',
  // জ্ঞ
  'জ্ঞান', 'বিজ্ঞান', 'প্রজ্ঞা', 'অজ্ঞ', 'সংজ্ঞা', 'জিজ্ঞাসা', 'বিজ্ঞপ্তি', 'অভিজ্ঞতা', 'কৃতজ্ঞ',
  // ন্ত
  'শান্তি', 'কিন্তু', 'অন্তর', 'সীমান্ত', 'চিন্তা', 'অত্যন্ত', 'প্রান্ত', 'বসন্ত', 'অনন্ত', 'সন্তান',
  // ন্দ
  'সুন্দর', 'ছন্দ', 'আনন্দ', 'মন্দির', 'বন্দনা', 'পছন্দ', 'সন্দেহ', 'ছন্দময়', 'নন্দন', 'বিন্দু',
  // স্ত
  'বাস্তব', 'ব্যস্ত', 'সস্তা', 'মস্তক', 'অস্তিত্ব', 'প্রস্তুত', 'সমস্ত', 'হস্ত', 'প্রশস্ত', 'নিস্তব্ধ',
  // ক্ত
  'রক্ত', 'ভক্তি', 'শক্তি', 'যুক্ত', 'মুক্ত', 'ব্যক্তি', 'ভক্ত', 'যুক্তি', 'আসক্ত', 'সংযুক্ত',
  // ম্প
  'সম্পর্ক', 'কম্পন', 'সম্পূর্ণ', 'সম্পদ', 'সাম্প্রতিক', 'সম্পাদক', 'কম্পিউটার', 'উৎকম্প',
  // ঙ্ক
  'অঙ্ক', 'শঙ্কা', 'পঙ্কজ', 'অলঙ্কার', 'আশঙ্কা', 'লঙ্কা', 'সঙ্কেত', 'সঙ্কট',
  // ত্ত
  'উত্তর', 'সত্তা', 'তত্ত্ব', 'বিত্ত', 'চিত্ত', 'উত্তম', 'নিত্য', 'সত্ত্ব', 'দত্ত',
  // দ্ব
  'দ্বীপ', 'দ্বার', 'দ্বন্দ্ব', 'উদ্বিগ্ন', 'বিদ্বান', 'দ্বিতীয়', 'সদ্ব্যবহার', 'উদ্বেগ',
  // স্ব
  'স্বপ্ন', 'স্বদেশ', 'স্বাধীন', 'স্বভাব', 'স্বাস্থ্য', 'স্বর', 'বিশ্ব', 'ঈশ্বর', 'স্বাগতম',
  // শ্চ
  'নিশ্চয়', 'পশ্চিম', 'আশ্চর্য', 'নিশ্চিত', 'পশ্চাৎ', 'দুশ্চিন্তা',
  // ষ্ট
  'কষ্ট', 'নষ্ট', 'স্পষ্ট', 'মিষ্টি', 'দৃষ্টি', 'বৃষ্টি', 'সৃষ্টি', 'শ্রেষ্ঠ', 'প্রতিষ্ঠা',
  // ণ্ড
  'কাণ্ড', 'ঠাণ্ডা', 'প্রচণ্ড', 'গণ্ডি', 'দণ্ড', 'অখণ্ড', 'পণ্ডিত', 'মণ্ডল',
  // স্প
  'স্পর্শ', 'স্পষ্ট', 'আস্পর্ধা', 'বাষ্প', 'পরস্পর', 'নিষ্পাপ',
  // ঙ্গ
  'সঙ্গী', 'বঙ্গ', 'অঙ্গ', 'তরঙ্গ', 'প্রসঙ্গ', 'মঙ্গল', 'জঙ্গল', 'গঙ্গা',
  // ন্ন
  'অন্ন', 'ভিন্ন', 'উন্নতি', 'সম্পন্ন', 'নিরবচ্ছিন্ন', 'বিপন্ন', 'প্রসন্ন', 'ছিন্ন',
  // ল্প
  'গল্প', 'অল্প', 'কল্পনা', 'বিকল্প', 'সংকল্প', 'শিল্প', 'প্রকল্প',
  // ব্ধ
  'শব্দ', 'লব্ধ', 'স্তব্ধ', 'ক্ষুব্ধ', 'আবদ্ধ', 'উপলব্ধি',
  // স্থ
  'স্বাস্থ্য', 'স্থান', 'অবস্থা', 'উপস্থিত', 'ব্যবস্থা', 'সুস্থ', 'অস্থির',
  // দ্ধ
  'শুদ্ধ', 'বুদ্ধি', 'সিদ্ধান্ত', 'সমৃদ্ধ', 'যুদ্ধ', 'বিরুদ্ধ', 'বদ্ধ', 'নিষিদ্ধ',
  // পরীক্ষার অতিরিক্ত যুক্তবর্ণ শব্দ
  'শতাব্দী', 'বৃত্তান্ত', 'প্রজাপতি', 'মন্দির', 'অরণ্য', 'নক্ষত্র', 'অক্সিজেন', 'বিদ্যুৎ',
  'অন্তর', 'সন্তান', 'বসন্ত', 'প্রান্ত', 'দক্ষ', 'রক্ষা', 'পত্র', 'মাত্র', 'মিত্র', 'সূত্র',
  'মুক্ত', 'রক্ত', 'মস্ত', 'সমস্ত', 'সস্তা', 'বাস্তব', 'তত্ত্ব', 'উত্তম', 'মত্ত', 'সত্তা',
];

export const BANGLA_DIFFICULT_WORDS: string[] = [
  'স্বাধীনতা', 'কৃতজ্ঞতা', 'অভ্যন্তরীণ', 'বিশ্ববিদ্যালয়', 'প্রতিদ্বন্দ্বিতা',
  'বৈজ্ঞানিক', 'দায়িত্বশীল', 'সংস্কৃতি', 'অনুপ্রেরণা', 'সহানুভূতি',
  'পরিবেশগত', 'ঐতিহাসিক', 'উল্লেখযোগ্য', 'আত্মবিশ্বাস', 'পরিশ্রমী',
  'চিন্তাশীল', 'কৌতূহল', 'স্থায়িত্ব', 'শৃঙ্খলাবদ্ধ', 'সমৃদ্ধশালী',
  'অসাধারণ', 'মনস্তাত্ত্বিক', 'প্রয়োজনীয়তা', 'ব্যবস্থাপনা', 'নির্ভরযোগ্য',
  'আন্তর্জাতিক', 'উদ্ভাবনী', 'কার্যকারিতা', 'প্রযুক্তিগত', 'সৃজনশীলতা',
  'ধারাবাহিকতা', 'সমালোচনামূলক', 'অধ্যাবসায়', 'বুদ্ধিমত্তা', 'নিরাপত্তা',
  'সাক্ষরতা', 'প্রতিকূলতা', 'সমন্বয়সাধন', 'পরিকল্পনা', 'উপস্থাপনা',
  'অপরিবর্তনীয়', 'সম্মিলিতভাবে', 'সুশৃঙ্খল', 'জ্ঞানপিপাসু', 'প্রতিফলন',
  'উৎকর্ষসাধন', 'সহনশীলতা', 'মানবিকতা', 'প্রগতিশীল', 'দূরদর্শিতা',
  'স্বতঃস্ফূর্ত', 'অবিস্মরণীয়', 'নৈপুণ্য', 'সংবেদনশীল', 'আত্মনির্ভরশীল',
  'সার্বভৌমত্ব', 'সময়ানুবর্তিতা', 'অবকাঠামো', 'জবাবদিহিতা', 'পারমাণবিক',
  'প্রতিকারব্যবস্থা', 'অর্থনৈতিক', 'জনদুর্ভোগ', 'কম্পিউটার', 'সৌন্দর্যমণ্ডিত',
];

export const BANGLA_SENTENCES: string[] = [
  'সকাল বেলা বাগান পথে নীরব মন নিয়ে সহজ কথা পড়া আর লেখা শুরু করি।',
  'কাজ আর সময় ঠিক রাখলে মন সবসময় সরল ও শান্ত থাকে।',
  'পাতা ঝরা বনে নরম বাতাস বয়ে যায় আর নদীর তীরে দিন শেষ হয়।',
  'নিয়মিত ও ধৈর্যশীল অনুশীলনের মাধ্যমে বাংলা ইউনিকোড টাইপিংয়ে দ্রুত দক্ষতা অর্জন করা যায়।',
  'প্রথমে নির্ভুলতার দিকে মনোযোগ দিলে সময়ের সাথে সাথে টাইপিংয়ের গতি স্বয়ংক্রিয়ভাবে বৃদ্ধি পায়।',
  'প্রতিটি ভুল অক্ষর ও যুক্তবর্ণ চিহ্নিত করে অনুশীলন করলে হাতের ছন্দ অনেক সুন্দর হয়।',
  'শুদ্ধ বানান, সঠিক বিরামচিহ্ন ও দ্রুত গতির সমন্বয় একজন দক্ষ টাইপিস্টের মূল পরিচয়।',
  'কঠিন যুক্তবর্ণ যেমন ক্ষ, ত্র, জ্ঞ এবং ন্ত প্রতিদিন অল্প সময় চর্চা করলে সহজেই আয়ত্তে আসে।',
  'স্বাধীনতা, শিক্ষা ও প্রযুক্তির বিকাশে বাংলা ভাষার ডিজিটাল ব্যবহার আজ সর্বত্র ছড়িয়ে পড়েছে।',
  'সকালে শান্ত মনে দশ মিনিট মন দিয়ে টাইপ করলে পুরো দিনের কাজে মনোযোগ বেড়ে যায়।',
  'সঠিক আঙুল বিন্যাস বজায় রাখলে দীর্ঘ সময় টাইপ করলেও হাতে ক্লান্তি আসে না।',
  'প্রযুক্তিগত দক্ষতা বাড়াতে হলে প্রতিটি দুর্বল বর্ণ আলাদাভাবে চিহ্নিত করে চর্চা করতে হবে।',
  'বাংলা সাহিত্যের সমৃদ্ধ শব্দভাণ্ডার টাইপ করার অনুশীলন আপনার ভাষাগত দখলকেও শক্তিশালী করে।',
  'পরিশ্রম, শৃঙ্খলা এবং ধারাবাহিকতা যেকোনো জটিল কাজকে সহজ ও আনন্দময় করে তোলে।',
  'প্রতিদিনের ক্ষুদ্র ক্ষুদ্র উন্নতি একসময় অসাধারণ গতি ও নির্ভুলতায় রূপান্তরিত হয়।',
  'নিজের প্রগ্রেস নিয়মিত পর্যবেক্ষণ করলে কোন বর্ণে বেশি ভুল হচ্ছে তা সহজেই বোঝা যায়।',
  'কম্পিউটারের নিজস্ব ইউনিকোড কীবোর্ড ব্যবহার করে সরাসরি বাংলা লেখা এখন অত্যন্ত সহজ।',
  'মনোযোগ ধরে রেখে ছন্দময় গতিতে টাইপ করলে পরীক্ষার চাপের মধ্যেও নির্ভুল থাকা সম্ভব।',
  'আত্মবিশ্বাস ও নিয়মিত অনুশীলনের কোনো বিকল্প নেই, তাই প্রতিদিন অন্তত একটি রাউন্ড শেষ করুন।',
  'ব্যাংকিং খাতে আমানতের ইতিবাচক ধারা অব্যাহত থাকলে সামগ্রিক অর্থনীতিতে স্থিতিশীলতা ফিরে আসে।',
  'বোরো, আমন ও আউশ ধানের পাশাপাশি আধুনিক কৃষিপ্রযুক্তি দেশের খাদ্য নিরাপত্তা জোরদার করেছে।',
  'জাতীয় কবি কাজী নজরুল ইসলাম অন্যায়ের বিরুদ্ধে প্রতিবাদ ও মানবতার জয়গান গেয়েছেন।',
  'ইলিশ আমাদের জাতীয় মাছ এবং এর সংরক্ষণে নদী দূষণ রোধ ও জাটকা রক্ষা করা জরুরি।',
  'ঢাকা মেট্রোরেল রাজধানীর গণপরিবহন ব্যবস্থায় সময় সাশ্রয় ও আধুনিক সেবার নতুন দিগন্ত খুলে দিয়েছে।',
  'সততা ও সময়ানুবর্তিতা মানুষের চরিত্রের দুটি মহৎ গুণ এবং পেশাগত সাফল্যের মূল চাবিকাঠি।',
  'গ্রামীণ মেলা আমাদের লোকসংস্কৃতি ও মানুষের পারস্পরিক মিলনের এক চিরন্তন ঐতিহ্য বহন করে।',
  'বেগম রোকেয়ার শিক্ষাজীবন ও সাহিত্যসাধনা নারী জাগরণের ইতিহাসে চিরস্মরণীয় হয়ে আছে।',
  'প্রাচীন ভারতে চতুরঙ্গ নামে শুরু হওয়া খেলাটিই আজ বিশ্বজুড়ে জনপ্রিয় দাবা হিসেবে পরিচিত।',
  'উন্নত বীজ ও বৈজ্ঞানিক চাষাবাদের ফলে এখন সারা বছরই টাটকা শাকসবজি উৎপাদিত হচ্ছে।',
  'জলবায়ু পরিবর্তনের ঝুঁকি মোকাবিলায় পরিবেশ সংরক্ষণ ও ব্যাপক বৃক্ষরোপণের কোনো বিকল্প নেই।',
];
