import React, { useMemo, useState } from 'react';
import { Check, Edit3, FileText, Search, Shuffle, X } from 'lucide-react';
import { DifficultyLevel, LanguageMode, PassageItem, SessionLanguage } from '../types/typing';
import { normalizeSpaces } from '../utils/typingMetrics';

interface ExamContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: SessionLanguage;
  onChangeLanguage: (lang: LanguageMode) => void;
  passages: PassageItem[];
  selectedPassageId: string;
  isCustomMode: boolean;
  onSelectPassage: (passage: PassageItem) => void;
  onPickRandomPassage: () => void;
  onApplyCustomText: (text: string) => void;
}

export const ExamContentModal: React.FC<ExamContentModalProps> = ({
  isOpen,
  onClose,
  language,
  onChangeLanguage,
  passages,
  selectedPassageId,
  isCustomMode,
  onSelectPassage,
  onPickRandomPassage,
  onApplyCustomText,
}) => {
  const [tab, setTab] = useState<'library' | 'custom'>('library');
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'exam' | DifficultyLevel>('all');
  const [customDraft, setCustomDraft] = useState('');

  const filteredPassages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return passages.filter((p) => {
      if (difficultyFilter === 'exam' && !p.isExamSet) return false;
      if (
        difficultyFilter !== 'all' &&
        difficultyFilter !== 'exam' &&
        p.difficulty !== difficultyFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.text.toLowerCase().includes(q)
      );
    });
  }, [passages, difficultyFilter, searchQuery]);

  if (!isOpen) return null;

  const customWordCount = normalizeSpaces(customDraft)
    .split(' ')
    .filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="পরীক্ষার প্রশ্নপত্র নির্বাচন (Content)"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                পরীক্ষার প্রশ্নপত্র (Content)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                যেকোনো প্যাসেজ বেছে নিন অথবা নিজের পরীক্ষার লেখা পেস্ট করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language & Mode Tabs */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'bn', label: 'বাংলা' },
                { id: 'ar', label: 'আরবি' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeLanguage(item.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  language === item.id
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('library')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'library'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>প্রশ্ন ব্যাংক</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('custom')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'custom'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>নিজের লেখা</span>
            </button>
          </div>
        </div>

        {tab === 'library' ? (
          <>
            {/* Search & Filter Strip */}
            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="প্রশ্ন বা বিষয় খুঁজুন..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>

              <select
                aria-label="প্রশ্নের ধরন ফিল্টার"
                value={difficultyFilter}
                onChange={(e) =>
                  setDifficultyFilter(e.target.value as 'all' | 'exam' | DifficultyLevel)
                }
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">সব প্রশ্ন ({passages.length})</option>
                <option value="exam">সরকারি ও BCC পরীক্ষা</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  onPickRandomPassage();
                  onClose();
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>এলোমেলো প্রশ্ন</span>
              </button>
            </div>

            {/* Passage List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {filteredPassages.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  কোনো প্যাসেজ পাওয়া যায়নি। অন্য কীওয়ার্ড দিয়ে খুঁজুন।
                </div>
              ) : (
                filteredPassages.map((item) => {
                  const isSelected = !isCustomMode && item.id === selectedPassageId;
                  const wordCount = normalizeSpaces(item.text).split(' ').filter(Boolean).length;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectPassage(item);
                        onClose();
                      }}
                      className={`w-full text-left p-4 rounded-xl border transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/35'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                            <span className="font-semibold text-blue-700 dark:text-blue-400">
                              {item.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{item.difficulty}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{wordCount} words</span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h3>
                        </div>

                        {isSelected && (
                          <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>

                      <p
                        dir={item.language === 'ar' ? 'rtl' : 'ltr'}
                        className={`mt-2 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed ${
                          item.language === 'bn' ? 'exam-bangla-font text-[13px]' : ''
                        }`}
                      >
                        {item.text}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </>
        ) : (
          /* Custom Exam Text Tab */
          <div className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="exam-custom-content"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
              >
                আপনার পরীক্ষার প্যাসেজ পেস্ট করুন (ইংরেজি, বাংলা বা আরবি)
              </label>
              <textarea
                id="exam-custom-content"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                rows={7}
                placeholder="এখানে পরীক্ষার অনুচ্ছেদ লিখুন বা পেস্ট করুন (কমপক্ষে ১০ অক্ষর)..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                <span>মোট শব্দ: {customWordCount} টি</span>
                <span>মোট অক্ষর: {normalizeSpaces(customDraft).length} টি</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={normalizeSpaces(customDraft).length < 10}
                onClick={() => {
                  onApplyCustomText(customDraft);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
              >
                এই প্রশ্ন দিয়ে পরীক্ষা শুরু করুন
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
