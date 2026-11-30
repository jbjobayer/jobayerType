import React, { useMemo, useState } from 'react';
import { Flame, RotateCcw } from 'lucide-react';
import { BIJOY_CHEATSHEET } from '../utils/banglaBijoy';
import { clearKeyErrorCounts, loadKeyErrorCounts } from '../utils/keyHeatmapStorage';
import { toBanglaDigits } from '../utils/typingMetrics';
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

type GuideTab = 'phonetic' | 'bijoy' | 'en';

export const KeyboardGuide: React.FC = () => {
  const [guideTab, setGuideTab] = useState<GuideTab>('phonetic');
  const [selectedKey, setSelectedKey] = useState<KeyDef | null>(null);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [errorCounts, setErrorCounts] = useState<Record<string, number>>(() =>
    loadKeyErrorCounts()
  );

  const lang = guideTab === 'en' ? 'en' : 'bn';
  const banglaLayout = guideTab === 'bijoy' ? 'bijoy' : 'phonetic';

  const topWeakChars = useMemo(() => {
    return Object.entries(errorCounts)
      .filter(([ch]) =>
        guideTab === 'en' ? /^[a-z0-9.,/;:'"?!-]$/i.test(ch) : /[\u0980-\u09FF]/.test(ch)
      )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [errorCounts, guideTab]);

  const handleResetHeatmap = () => {
    clearKeyErrorCounts();
    setErrorCounts({});
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            কীবোর্ড লেআউট, আঙুলের অবস্থান ও এরর হিটম্যাপ
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            যেকোনো কী-তে ক্লিক করে আঙুলের অবস্থান, ফোনেটিক বা বিজয় কী-ম্যাপ এবং আপনার দুর্বল অক্ষরগুলো দেখুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setGuideTab('phonetic')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                guideTab === 'phonetic'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              বাংলা ফোনেটিক
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('bijoy')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                guideTab === 'bijoy'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              বাংলা বিজয় (UniBijoy)
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('en')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                guideTab === 'en'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              English QWERTY
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            aria-pressed={showHeatmap}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              showHeatmap
                ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>এরর হিটম্যাপ</span>
          </button>
        </div>
      </div>

      <VisualKeyboard
        language={lang}
        banglaLayout={banglaLayout}
        selectedCode={selectedKey?.code}
        onSelectKey={(k) => setSelectedKey(k)}
        errorCounts={errorCounts}
        showHeatmap={showHeatmap}
      />

      {/* Heatmap Summary */}
      {showHeatmap && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
              সবচেয়ে বেশি ভুল হওয়া অক্ষর ({guideTab === 'en' ? 'English' : 'বাংলা'})
            </p>
            {topWeakChars.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                সেশন সম্পন্ন করলে কোন অক্ষরগুলোতে বেশি ভুল হচ্ছে তা এখানে এবং উপরের কীবোর্ডে রঙিন হিটম্যাপ আকারে দেখা যাবে।
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                {topWeakChars.map(([char, count]) => (
                  <span key={char} className="font-mono-tabular text-slate-700 dark:text-slate-300">
                    <strong className="text-red-700 dark:text-red-400 text-sm">{char}</strong> ({toBanglaDigits(count)} বার)
                  </span>
                ))}
              </div>
            )}
          </div>

          {Object.keys(errorCounts).length > 0 && (
            <button
              type="button"
              onClick={handleResetHeatmap}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>হিটম্যাপ রিসেট</span>
            </button>
          )}
        </div>
      )}

      {selectedKey && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-blue-800 text-white flex flex-col items-center justify-center font-mono-tabular font-bold">
              <span>{selectedKey.en.toUpperCase()}</span>
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                ইংরেজি: {selectedKey.en.toUpperCase()}
                {selectedKey.enShift ? ` (Shift: ${selectedKey.enShift})` : ''} ·{' '}
                {guideTab === 'bijoy' ? (
                  <>
                    বিজয়: {selectedKey.bnBijoy ?? selectedKey.bnPhonetic}
                    {selectedKey.bnBijoyShift ? ` (Shift: ${selectedKey.bnBijoyShift})` : ''}
                  </>
                ) : (
                  <>
                    ফোনেটিক: {selectedKey.bnPhonetic}
                    {selectedKey.bnShift ? ` (Shift: ${selectedKey.bnShift})` : ''}
                  </>
                )}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                নির্ধারিত আঙুল:{' '}
                <strong className="text-slate-700 dark:text-slate-200">{selectedKey.finger}</strong>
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

      {/* Layout Reference + Touch Typing Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {guideTab === 'bijoy'
              ? 'বাংলা বিজয় (UniBijoy) শর্টকাট ও যুক্তবর্ণ তালিকা'
              : 'ফোনেটিক বাংলা (অভ্র স্টাইল) শর্টকাট তালিকা'}
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {guideTab === 'bijoy'
              ? BIJOY_CHEATSHEET.map((item, idx) => (
                  <div
                    key={idx}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <span className="font-mono-tabular font-semibold text-blue-800 dark:text-blue-400">
                      {item.keys}
                    </span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {item.bangla}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
                      {item.example}
                    </span>
                  </div>
                ))
              : PHONETIC_CHEATSHEET.map((item, idx) => (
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
              বিজয়ে হসন্ত (<code className="font-mono-tabular">g</code>) বা ফোনেটিকে পরপর দুটি ব্যঞ্জনবর্ণ চাপলেই যুক্তাক্ষর তৈরি হয়।
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">৫. প্রতিদিন ১০ মিনিট নিয়মিত চর্চা:</strong>{' '}
              সপ্তাহে একদিন বেশি অনুশীলনের চেয়ে প্রতিদিন ১০ মিনিট অনুশীলন অনেক বেশি কার্যকর।
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
};
