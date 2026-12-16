import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Gauge,
  Globe,
  Percent,
  RotateCcw,
  Search,
  Target,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  buildExamWordAnalysis,
  ExamResultEntry,
  formatExamElapsed,
} from '../utils/examResultsStorage';

interface ExamResultsViewProps {
  results: ExamResultEntry[];
  selectedResult: ExamResultEntry | null;
  onSelectResult: (entry: ExamResultEntry | null) => void;
  onDeleteResult: (id: string) => void;
  onDeleteAllResults: () => void;
  onBackToExam: () => void;
  onDownloadResultCard: (entry: ExamResultEntry) => void;
}

function formatTableDateParts(ms: number): { date: string; time: string } {
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = monthNames[d.getMonth()] ?? '';
  let hours = d.getHours();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  return {
    date: `${day}-${mon}`,
    time: `${String(hours).padStart(2, '0')}:${mins}:${secs} ${ampm}`,
  };
}

function formatModalDateTime(ms: number): string {
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = monthNames[d.getMonth()] ?? '';
  const year = d.getFullYear();
  let hours = d.getHours();
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, '0');
  const secs = String(d.getSeconds()).padStart(2, '0');
  return `${day} ${mon} ${year}, ${String(hours).padStart(2, '0')}:${mins}:${secs} ${ampm}`;
}

function getLanguageLabel(lang: ExamResultEntry['language']): string {
  if (lang === 'bn') return 'বাংলা';
  if (lang === 'ar') return 'আরবি';
  return 'English';
}

export const ExamResultsView: React.FC<ExamResultsViewProps> = ({
  results,
  selectedResult,
  onSelectResult,
  onDeleteResult,
  onDeleteAllResults,
  onBackToExam,
  onDownloadResultCard,
}) => {
  const [searchDraft, setSearchDraft] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [spaceMode, setSpaceMode] = useState<'without' | 'with'>('without');
  const [showAnalysis, setShowAnalysis] = useState(true);
  const analysisRef = useRef<HTMLDivElement | null>(null);

  const summaryStats = useMemo(() => {
    const total = results.length;
    const passed = results.filter((r) => r.passed).length;
    const failed = total - passed;
    const passPct = total > 0 ? Math.round((passed / total) * 100) : 0;
    const failPct = total > 0 ? 100 - passPct : 0;

    const bnList = results.filter((r) => r.language === 'bn');
    const bnPass = bnList.filter((r) => r.passed).length;
    const bnPct = bnList.length > 0 ? Math.round((bnPass / bnList.length) * 100) : 0;

    const enList = results.filter((r) => r.language === 'en');
    const enPass = enList.filter((r) => r.passed).length;
    const enPct = enList.length > 0 ? Math.round((enPass / enList.length) * 100) : 0;

    return {
      total,
      passed,
      failed,
      passPct,
      failPct,
      bnTotal: bnList.length,
      bnPass,
      bnPct,
      enTotal: enList.length,
      enPass,
      enPct,
    };
  }, [results]);

  const filteredResults = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    if (!q) return results;
    return results.filter(
      (r) =>
        r.passageTitle.toLowerCase().includes(q) ||
        r.targetText.toLowerCase().includes(q) ||
        getLanguageLabel(r.language).toLowerCase().includes(q)
    );
  }, [results, appliedSearch]);

  const modalAnalysis = useMemo(() => {
    if (!selectedResult) return null;
    return buildExamWordAnalysis(selectedResult.targetText, selectedResult.typedText);
  }, [selectedResult]);

  const handleOpenDetails = (entry: ExamResultEntry) => {
    setSpaceMode('without');
    setShowAnalysis(true);
    onSelectResult(entry);
  };

  const handleResetFilters = () => {
    setSearchDraft('');
    setAppliedSearch('');
    setConfirmDeleteAll(false);
  };

  return (
    <div className="w-full max-w-none space-y-4">
      {/* Top Results Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Results <span className="text-slate-400 dark:text-slate-600 font-normal">|</span>{' '}
            <span className="text-blue-600 dark:text-blue-400">রেজাল্ট ২০/২০ গতি</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ১–১০ মিনিট · Exam মোড · সরকারি ও বিগত প্রশ্নপত্র · Custom (উত্তীর্ণ মানদণ্ড: ২০+ WPM ও ৮০%+ সঠিকতা)
          </p>
        </div>

        {/* Language Qualification Summary */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
          <div className="px-3 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/35 text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <span className="font-sans font-semibold text-sky-800 dark:text-sky-300">
              বাংলা যোগ্যতা:
            </span>
            <span className="font-bold">
              {summaryStats.bnPass}/{summaryStats.bnTotal}
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
              PASS {summaryStats.bnPct}%
            </span>
          </div>

          <div className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/35 text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <span className="font-sans font-semibold text-rose-800 dark:text-rose-300">
              English যোগ্যতা:
            </span>
            <span className="font-bold">
              {summaryStats.enPass}/{summaryStats.enTotal}
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
              PASS {summaryStats.enPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Toolbar: Back, PASS/FAIL Counts, Delete All & Search */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToExam}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-emerald-600 text-white text-xs font-bold font-mono-tabular whitespace-nowrap">
            <span>PASS:</span>
            <span>{summaryStats.passed}</span>
            <span className="opacity-90">({summaryStats.passPct}%)</span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-red-600 text-white text-xs font-bold font-mono-tabular whitespace-nowrap">
            <span>FAIL:</span>
            <span>{summaryStats.failed}</span>
            <span className="opacity-90">({summaryStats.failPct}%)</span>
          </div>

          {results.length > 0 &&
            (confirmDeleteAll ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAllResults();
                    setConfirmDeleteAll(false);
                  }}
                  className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  সব মুছুন নিশ্চিত?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAll(false)}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  বাতিল
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(true)}
                className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-800 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
              >
                Delete All
              </button>
            ))}
        </div>

        {/* Search & Reset */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchDraft);
          }}
          className="flex flex-wrap items-center gap-2 w-full sm:w-auto"
        >
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="প্যাসেজ সার্চ করুন..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-900 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Search
          </button>
          <button
            type="button"
            onClick={handleResetFilters}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </form>
      </div>

      {/* Results Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        {filteredResults.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <FileText className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {results.length === 0
                ? 'এখনো কোনো পরীক্ষার ফলাফল সংরক্ষিত হয়নি। পরীক্ষা দিয়ে Go to Finish চাপুন।'
                : 'সার্চ অনুযায়ী কোনো ফলাফল পাওয়া যায়নি।'}
            </p>
            <div>
              <button
                type="button"
                onClick={results.length === 0 ? onBackToExam : handleResetFilters}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                {results.length === 0 ? 'নতুন পরীক্ষা শুরু করুন' : 'ফিল্টার রিসেট করুন'}
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-blue-600 text-white text-xs sm:text-[13px] font-semibold">
                  <th className="py-3 px-4 whitespace-nowrap">তারিখ।সময়</th>
                  <th className="py-3 px-3 whitespace-nowrap">ভাষা</th>
                  <th className="py-3 px-3 min-w-[180px]">অনুচ্ছেদ</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">গতি (W/O | With)</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">স্ট্রোক (Character)</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">সঠিকতা</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">সময়</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">ভুলশব্দ</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">ভুল%</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">ফলাফল</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                {filteredResults.map((entry, idx) => {
                  const dt = formatTableDateParts(entry.createdAtMs);
                  const speedPass = entry.wpmWithoutSpaces >= 20;
                  const accPass = entry.accuracyPct >= 80;

                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                        <div>{dt.date} |</div>
                        <div>{dt.time}</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-700 text-white text-[11px] font-semibold">
                            {getLanguageLabel(entry.language)}
                          </span>
                          {idx === 0 && !appliedSearch && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold tracking-wide">
                              RECENT
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 max-w-[260px]">
                        <button
                          type="button"
                          onClick={() => handleOpenDetails(entry)}
                          className={`text-left text-xs sm:text-[13px] font-medium text-slate-800 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2 transition-colors ${
                            entry.language === 'bn' ? 'exam-bangla-font' : ''
                          }`}
                        >
                          {entry.passageTitle || entry.targetText}
                        </button>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap font-mono-tabular">
                        <div className="flex items-center justify-center gap-1 font-semibold text-slate-900 dark:text-white">
                          <span>{entry.wpmWithoutSpaces.toFixed(2)}</span>
                          <span
                            aria-hidden="true"
                            className={`text-[10px] ${
                              speedPass
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-500 dark:text-red-400'
                            }`}
                          >
                            {speedPass ? '▲' : '▼'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          With: <span className="font-semibold text-emerald-700 dark:text-emerald-400">{entry.wpmWithSpaces.toFixed(2)}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap font-mono-tabular text-[11px]">
                        <div className="text-slate-700 dark:text-slate-300">
                          ছাড়া: <span className="font-semibold">{entry.correctCharsWithoutSpaces}</span>/{entry.charsWithoutSpaces}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          সহ: <span className="font-semibold">{entry.correctCharsWithSpaces}</span>/{entry.charsWithSpaces}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap font-mono-tabular">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {entry.accuracyPct.toFixed(2)}%
                        </div>
                        <span
                          aria-hidden="true"
                          className={`text-[10px] ${
                            accPass
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-500 dark:text-red-400'
                          }`}
                        >
                          {accPass ? '▲' : '▼'}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-center whitespace-nowrap font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                        {formatExamElapsed(entry.elapsedSeconds)}
                      </td>

                      <td
                        className={`py-3 px-3 text-center whitespace-nowrap font-mono-tabular font-semibold ${
                          entry.wrongWordCount === 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {entry.wrongWordCount}
                      </td>

                      <td
                        className={`py-3 px-3 text-center whitespace-nowrap font-mono-tabular font-semibold ${
                          entry.errorPct <= 20
                            ? 'text-slate-700 dark:text-slate-300'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {entry.errorPct.toFixed(2)}%
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1.5">
                          <span
                            className={`px-3 py-0.5 rounded-full text-[11px] font-bold tracking-wide text-white ${
                              entry.passed ? 'bg-emerald-600' : 'bg-red-600'
                            }`}
                          >
                            {entry.passed ? 'PASS' : 'FAIL'}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenDetails(entry)}
                              title="বিস্তারিত ফলাফল ও বিশ্লেষণ দেখুন"
                              aria-label="বিস্তারিত ফলাফল ও বিশ্লেষণ দেখুন"
                              className="w-8 h-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteResult(entry.id)}
                              title="এই ফলাফল মুছে ফেলুন"
                              aria-label="এই ফলাফল মুছে ফেলুন"
                              className="w-7 h-6 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 inline-flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detailed Result & Word-by-Word Analysis Modal */}
      {selectedResult && modalAnalysis && (() => {
        const safeMinutes = Math.max(1, selectedResult.elapsedSeconds) / 60;
        const netWordsWithout = selectedResult.correctCharsWithoutSpaces / 5;
        const grossWordsWithout = selectedResult.charsWithoutSpaces / 5;
        const grossWpmWithout =
          selectedResult.grossWpmWithoutSpaces ??
          Number((grossWordsWithout / safeMinutes).toFixed(2));
        const netWordsWith = selectedResult.correctCharsWithSpaces / 5;
        const grossWordsWith = selectedResult.charsWithSpaces / 5;
        const grossWpmWith =
          selectedResult.grossWpmWithSpaces ??
          Number((grossWordsWith / safeMinutes).toFixed(2));

        return (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="পরীক্ষার বিস্তারিত ফলাফল ও বিশ্লেষণ"
          onClick={(e) => {
            if (e.target === e.currentTarget) onSelectResult(null);
          }}
        >
          <div className="w-full max-w-6xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
            {/* Modal Header */}
            <div className="px-5 sm:px-7 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                    Results <span className="text-slate-400 font-normal">|</span>{' '}
                    <span className="text-blue-600 dark:text-blue-400">রেজাল্ট ২০/২০ গতি</span>
                  </h2>
                  <span className="px-2.5 py-0.5 rounded bg-emerald-600 text-white text-xs font-bold">
                    BestType
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                  ১–১০ মিনিট · Exam মোড · {selectedResult.passageTitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectResult(null)}
                aria-label="বন্ধ করুন"
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* 3 Side-by-Side Detail Cards (Larger Card Sizing) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Card 1: তারিখ, ভাষা, সময় */}
                <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/45 dark:bg-emerald-950/20 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    তারিখ, ভাষা, সময়
                  </h3>
                  <div className="space-y-2.5 text-[13px] sm:text-sm text-slate-700 dark:text-slate-300">
                    <div className="flex items-start gap-2">
                      <Calendar className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold">তারিখ:</span>{' '}
                        <span className="font-mono-tabular">
                          {formatModalDateTime(selectedResult.createdAtMs)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-semibold">ভাষা:</span>{' '}
                        <span className="font-bold text-blue-700 dark:text-blue-400">
                          {getLanguageLabel(selectedResult.language)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-sky-600 shrink-0" />
                      <div>
                        <span className="font-semibold">সময় (টাইপ):</span>{' '}
                        <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                          {formatExamElapsed(selectedResult.elapsedSeconds)}
                        </span>{' '}
                        <span className="text-xs text-slate-500 font-mono-tabular">
                          ({safeMinutes.toFixed(2)} Min)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 2: দক্ষতা, গতি, গণনা [Without Space / With Space] */}
                <div className="rounded-xl border border-cyan-200/80 dark:border-cyan-900/60 bg-cyan-50/45 dark:bg-cyan-950/20 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-cyan-800 dark:text-cyan-300">
                    দক্ষতা, গতি, গণনা [{spaceMode === 'without' ? 'Without Space' : 'With Space'}]
                  </h3>
                  <div className="space-y-2.5 text-[13px] sm:text-sm text-slate-700 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span className="font-semibold">মিনিটে (গতি):</span>{' '}
                        <span className="font-mono-tabular text-base sm:text-lg font-bold text-blue-700 dark:text-blue-400">
                          {(spaceMode === 'without'
                            ? selectedResult.wpmWithoutSpaces
                            : selectedResult.wpmWithSpaces
                          ).toFixed(2)}
                        </span>{' '}
                        <span className="text-slate-500 text-xs">(WPM)</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Target className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-semibold">Accuracy:</span>{' '}
                        <span className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                          {selectedResult.accuracyPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <span className="font-semibold">টাইপ (শব্দ):</span>{' '}
                        <span className="font-mono-tabular font-bold text-indigo-700 dark:text-indigo-400">
                          {selectedResult.typedWordCount}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-purple-600 shrink-0" />
                      <div>
                        <span className="font-semibold">গণনা:</span>{' '}
                        <span>5 Stroke = 1 Word হিসেবে</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 3: বিশ্লেষণ / যাচাই */}
                <div className="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/45 dark:bg-rose-950/20 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                    বিশ্লেষণ / যাচাই [{spaceMode === 'without' ? 'Space ছাড়া' : 'Space সহ'}]
                  </h3>
                  <div className="space-y-2.5 text-[13px] sm:text-sm text-slate-700 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span className="font-semibold">
                          {spaceMode === 'without'
                            ? 'Character (Space ছাড়া):'
                            : 'Character (Space সহ):'}
                        </span>{' '}
                        <span className="font-mono-tabular text-base font-bold text-rose-600 dark:text-rose-400">
                          {spaceMode === 'without'
                            ? selectedResult.charsWithoutSpaces
                            : selectedResult.charsWithSpaces}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-semibold">
                          {spaceMode === 'without'
                            ? 'সঠিক Character (Space ছাড়া):'
                            : 'সঠিক Character (Space সহ):'}
                        </span>{' '}
                        <span className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                          {spaceMode === 'without'
                            ? selectedResult.correctCharsWithoutSpaces
                            : selectedResult.correctCharsWithSpaces}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <div>
                        <span className="font-semibold">ভুল শব্দ:</span>{' '}
                        <span className="font-mono-tabular font-bold text-red-600 dark:text-red-400">
                          {selectedResult.wrongWordCount}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Percent className="w-4 h-4 text-red-600 shrink-0" />
                      <div>
                        <span className="font-semibold">ভুলের হার:</span>{' '}
                        <span className="font-mono-tabular font-bold text-red-600 dark:text-red-400">
                          {selectedResult.errorPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Dual Stroke Result Comparison: Character Without Space vs Character With Space (5 Char = 1 Word ÷ Time) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Without Space Breakdown */}
                <div
                  className={`rounded-xl border p-4 sm:p-5 space-y-2.5 transition-colors ${
                    spaceMode === 'without'
                      ? 'border-blue-400 dark:border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 ring-1 ring-blue-400/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-blue-800 dark:text-blue-300">
                      ১. Character Without Space (Space ছাড়া হিসাব)
                    </span>
                    <span className="font-mono-tabular text-lg sm:text-xl font-extrabold text-blue-700 dark:text-blue-400">
                      {selectedResult.wpmWithoutSpaces.toFixed(2)} WPM
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs sm:text-[13px] text-slate-700 dark:text-slate-300">
                    <div>
                      মোট স্ট্রোক: <span className="font-mono-tabular font-bold">{selectedResult.charsWithoutSpaces}</span>
                    </div>
                    <div>
                      সঠিক স্ট্রোক: <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">{selectedResult.correctCharsWithoutSpaces}</span>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-blue-200/70 dark:border-blue-800/50 text-xs text-slate-600 dark:text-slate-300 font-mono-tabular space-y-1">
                    <div>
                      সঠিক হিসাব: ({selectedResult.correctCharsWithoutSpaces} ÷ 5 = {netWordsWithout.toFixed(2)} Word) ÷ {safeMinutes.toFixed(2)} মিনিট ={' '}
                      <span className="font-bold text-blue-700 dark:text-blue-300">{selectedResult.wpmWithoutSpaces.toFixed(2)} WPM</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      মোট স্ট্রোক গতি: ({selectedResult.charsWithoutSpaces} ÷ 5 = {grossWordsWithout.toFixed(2)} Word) ÷ {safeMinutes.toFixed(2)} মিনিট = {grossWpmWithout.toFixed(2)} WPM
                    </div>
                  </div>
                </div>

                {/* With Space Breakdown */}
                <div
                  className={`rounded-xl border p-4 sm:p-5 space-y-2.5 transition-colors ${
                    spaceMode === 'with'
                      ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 ring-1 ring-emerald-400/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      ২. Character With Space (Space সহ হিসাব)
                    </span>
                    <span className="font-mono-tabular text-lg sm:text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                      {selectedResult.wpmWithSpaces.toFixed(2)} WPM
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs sm:text-[13px] text-slate-700 dark:text-slate-300">
                    <div>
                      মোট স্ট্রোক: <span className="font-mono-tabular font-bold">{selectedResult.charsWithSpaces}</span>
                    </div>
                    <div>
                      সঠিক স্ট্রোক: <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">{selectedResult.correctCharsWithSpaces}</span>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-emerald-200/70 dark:border-emerald-800/50 text-xs text-slate-600 dark:text-slate-300 font-mono-tabular space-y-1">
                    <div>
                      সঠিক হিসাব: ({selectedResult.correctCharsWithSpaces} ÷ 5 = {netWordsWith.toFixed(2)} Word) ÷ {safeMinutes.toFixed(2)} মিনিট ={' '}
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">{selectedResult.wpmWithSpaces.toFixed(2)} WPM</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      মোট স্ট্রোক গতি: ({selectedResult.charsWithSpaces} ÷ 5 = {grossWordsWith.toFixed(2)} Word) ÷ {safeMinutes.toFixed(2)} মিনিট = {grossWpmWith.toFixed(2)} WPM
                    </div>
                  </div>
                </div>
              </div>

              {/* Final Result Status Bar & Withspace / Analysis Toggles */}
              <div
                className={`rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                  selectedResult.passed
                    ? 'bg-emerald-600 text-white'
                    : 'bg-gradient-to-r from-emerald-600 to-lime-600 text-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold">Final Result:</span>
                  <span
                    className={`px-4 py-1 rounded-full text-xs font-extrabold tracking-wide bg-white ${
                      selectedResult.passed ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {selectedResult.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSpaceMode((m) => (m === 'without' ? 'with' : 'without'))
                    }
                    className="px-3.5 py-1.5 rounded-full bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-bold transition-colors whitespace-nowrap shadow-xs"
                  >
                    {spaceMode === 'without' ? 'Withspace Result' : 'Withoutspace Result'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowAnalysis((v) => !v);
                      requestAnimationFrame(() => {
                        analysisRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                      });
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white text-xs font-bold transition-colors whitespace-nowrap"
                  >
                    Analysis
                  </button>

                  <button
                    type="button"
                    onClick={() => onDownloadResultCard(selectedResult)}
                    className="px-3 py-1.5 rounded-full bg-white/95 hover:bg-white text-blue-700 text-xs font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>রেজাল্ট কার্ড</span>
                  </button>
                </div>
              </div>

              {/* Detailed Text & Skip Analysis Section */}
              {showAnalysis && (
                <div ref={analysisRef} className="space-y-3.5 pt-1">
                  <h3 className="text-sm font-bold text-indigo-800 dark:text-indigo-300">
                    আপনার লেখা ও মূল প্যাসেজ বিশ্লেষণ:
                  </h3>

                  {/* Warning / Mistake Summary Box */}
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>আপনি যেখানে ভুল করেছেন:</span>
                    </div>

                    {modalAnalysis.issueHints.length === 0 ? (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        কোনো শব্দ ভুল বা স্কিপ হয়নি — সম্পূর্ণ নির্ভুল টাইপিং!
                      </p>
                    ) : (
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300 max-h-36 overflow-y-auto pr-1">
                        {modalAnalysis.issueHints.slice(0, 40).map((hint, idx) => (
                          <li key={idx} className="leading-relaxed">
                            <span className="font-mono-tabular font-semibold text-red-600 dark:text-red-400 mr-1.5">
                              {idx + 1}.
                            </span>
                            <span>{hint.message}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  {/* Typed Text with Red/Green Word Highlighting */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        আপনার লেখা:
                      </span>
                      {selectedResult.wrongWordCount > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                          Checking Line Issue
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                          সঠিক
                        </span>
                      )}
                    </div>

                    <div
                      dir={selectedResult.language === 'ar' ? 'rtl' : 'ltr'}
                      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 sm:p-5 text-base sm:text-[17px] leading-[1.85] flex flex-wrap gap-x-1.5 gap-y-0.5 ${
                        selectedResult.language === 'bn'
                          ? 'exam-bangla-font'
                          : selectedResult.language === 'en'
                            ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                            : 'typing-passage'
                      }`}
                    >
                      {modalAnalysis.typedWordAnnotations.length === 0 ? (
                        <span className="text-slate-400 text-xs">(কোনো লেখা পাওয়া যায়নি)</span>
                      ) : (
                        modalAnalysis.typedWordAnnotations.map((tok, i) => (
                          <span
                            key={i}
                            className={
                              tok.isCorrect
                                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                : 'text-red-600 dark:text-red-400 font-medium'
                            }
                          >
                            {tok.word}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Original Passage */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                      মূল প্যাসেজ:
                    </span>
                    <div
                      dir={selectedResult.language === 'ar' ? 'rtl' : 'ltr'}
                      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 text-base sm:text-[17px] leading-[1.85] text-slate-800 dark:text-slate-200 max-h-60 overflow-y-auto ${
                        selectedResult.language === 'bn'
                          ? 'exam-bangla-font'
                          : selectedResult.language === 'en'
                            ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                            : 'typing-passage'
                      }`}
                    >
                      {selectedResult.targetText}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 sm:px-7 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => onSelectResult(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                সব রেজাল্ট তালিকা দেখুন
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectResult(null);
                  onBackToExam();
                }}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition-colors"
              >
                আবার পরীক্ষা দিন
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
};
