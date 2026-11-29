import React, { useState } from 'react';
import { SessionLanguage } from '../types/typing';
import { KeyDef, VisualKeyboard } from './VisualKeyboard';

const PHONETIC_CHEATSHEET: Array<{ roman: string; bangla: string; example: string }> = [
  { roman: 'a / o / i / I / u / U', bangla: 'আ / অ / ই / ঈ / উ / ঊ', example: 'ami → আমি' },
  { roman: 'e / OI / O / OU / rri', bangla: 'এ / ঐ / ও / ঔ / ঋ', example: 'rriN → ঋণ' },
  { roman: 'k / kh / g / gh / Ng', bangla: 'ক / খ / গ / ঘ / ঙ', example: 'kotha → কথা' },
  { roman: 'c / ch / j / jh / NG', bangla: 'চ / ছ / জ / ঝ / ঞ', example: 'chaya → ছায়া' },
  { roman: 'T / Th / D / Dh / N', bangla: 'ট / ঠ / ড / ঢ / ণ', example: 'Taka → টাকা' },
  { roman: 't / th / d / dh / n', bangla: 'ত / থ / দ / ধ / ন', example: 'tumi → তুমি' },
  { roman: 'kSh / kkh', bangla: 'ক্ষ', example: 'shikkha → শিক্ষা' },
  { roman: 'ng / ^ / : / .', bangla: 'ং / ঁ / ঃ / ।', example: 'ebong → এবং' },
];

export const KeyboardGuide: React.FC = () => {
  const [lang, setLang] = useState<SessionLanguage>('bn');
  const [selectedKey, setSelectedKey] = useState<KeyDef | null>(null);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            কীবোর্ড লেআউট ও আঙুলের অবস্থান গাইড
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            যেকোনো কী-তে ক্লিক করে জেনে নিন কোন আঙুল দিয়ে চাপতে হবে এবং বাংলা ফোনেটিক রূপান্তর কী।
          </p>
        </div>

        <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              lang === 'bn'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            বাংলা ফোনেটিক
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              lang === 'en'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            English QWERTY
          </button>
        </div>
      </div>

      <VisualKeyboard
        language={lang}
        selectedCode={selectedKey?.code}
        onSelectKey={(k) => setSelectedKey(k)}
      />

      {selectedKey && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-blue-800 text-white flex flex-col items-center justify-center font-mono-tabular font-bold">
              <span>{selectedKey.en.toUpperCase()}</span>
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                ইংরেজি: {selectedKey.en.toUpperCase()}
                {selectedKey.enShift ? ` (Shift: ${selectedKey.enShift})` : ''} · বাংলা:{' '}
                {selectedKey.bnPhonetic}
                {selectedKey.bnShift ? ` (Shift: ${selectedKey.bnShift})` : ''}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                নির্ধারিত আঙুল: <strong className="text-slate-700 dark:text-slate-200">{selectedKey.finger}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedKey(null)}
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            নির্বাচন সরান
          </button>
        </div>
      )}

      {/* Phonetic Reference + Touch Typing Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            ফোনেটিক বাংলা (অভ্র স্টাইল) শর্টকাট তালিকা
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {PHONETIC_CHEATSHEET.map((item, idx) => (
              <div
                key={idx}
                className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <span className="font-mono-tabular font-semibold text-blue-800 dark:text-blue-400">
                  {item.roman}
                </span>
                <span className="text-slate-800 dark:text-slate-200 font-medium">
                  {item.bangla}
                </span>
                <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                  {item.example}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            দ্রুত ও নির্ভুল টাইপিংয়ের ৫টি মূল নিয়ম
          </h2>
          <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <li>
              <strong className="text-slate-900 dark:text-slate-100">১. হোম-রো অবস্থান:</strong> বাম হাতের আঙুল{' '}
              <code className="font-mono-tabular">A S D F</code> এবং ডান হাতের আঙুল{' '}
              <code className="font-mono-tabular">J K L ;</code> কী-র ওপর আলতোভাবে রাখুন।
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">২. কীবোর্ডের দিকে তাকাবেন না:</strong>{' '}
              চোখ সবসময় স্ক্রিনের পরবর্তী শব্দের ওপর রাখুন। শুরুতে গতি কম হলেও কয়েক দিনেই মাংসপেশির স্মৃতি তৈরি হবে।
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">৩. গতির আগে সঠিকতা:</strong> ভুলের হার{' '}
              <span className="font-mono-tabular font-semibold">২%</span>-এর নিচে রাখার চেষ্টা করুন। সঠিকতা বাড়লে গতি নিজে থেকেই বাড়বে।
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">৪. বাংলা যুক্তাক্ষর অনুশীলন:</strong>{' '}
              সিস্টেম কীবোর্ডে হসন্ত (<code className="font-mono-tabular">্</code> / <code className="font-mono-tabular">G</code>) বা ফোনেটিকে পরপর দুটি ব্যঞ্জনবর্ণ চাপলেই যুক্তাক্ষর তৈরি হয়।
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">৫. প্রতিদিন ১০ মিনিট নিয়মিত চর্চা:</strong>{' '}
              সप्ताहে একদিন বেশি অনুশীলনের চেয়ে প্রতিদিন ১০ মিনিট অনুশীলন অনেক বেশি কার্যকর।
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
};
