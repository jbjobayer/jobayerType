import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  Calculator,
  Calendar,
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
  BccErrorCategory,
  buildExamWordAnalysis,
  ExamResultEntry,
  ExamSpaceMode,
  formatExamElapsed,
  getBccCategoryLabel,
  getExamCharErrorSummary,
  getExamPassStatus,
} from '../utils/examResultsStorage';
import { BccRulesModal } from './BccRulesModal';

interface ExamResultsViewProps {
  results: ExamResultEntry[];
  selectedResult: ExamResultEntry | null;
  spaceMode: ExamSpaceMode;
  onChangeSpaceMode: (mode: ExamSpaceMode) => void;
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
  spaceMode,
  onChangeSpaceMode,
  onSelectResult,
  onDeleteResult,
  onDeleteAllResults,
  onBackToExam,
  onDownloadResultCard,
}) => {
  const [searchDraft, setSearchDraft] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [showBccRules, setShowBccRules] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(true);
  const analysisRef = useRef<HTMLDivElement | null>(null);

  const summaryStats = useMemo(() => {
    const total = results.length;
    const passed = results.filter((r) => getExamPassStatus(r, spaceMode)).length;
    const failed = total - passed;
    const passPct = total > 0 ? Math.round((passed / total) * 100) : 0;
    const failPct = total > 0 ? 100 - passPct : 0;

    const bnList = results.filter((r) => r.language === 'bn');
    const bnPass = bnList.filter((r) => getExamPassStatus(r, spaceMode)).length;
    const bnPct = bnList.length > 0 ? Math.round((bnPass / bnList.length) * 100) : 0;

    const enList = results.filter((r) => r.language === 'en');
    const enPass = enList.filter((r) => getExamPassStatus(r, spaceMode)).length;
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
  }, [results, spaceMode]);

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

  const modalCharError = useMemo(() => {
    if (!selectedResult) return null;
    return getExamCharErrorSummary(selectedResult.targetText, selectedResult.typedText);
  }, [selectedResult]);

  const handleOpenDetails = (entry: ExamResultEntry) => {
    setShowAnalysis(true);
    onSelectResult(entry);
  };

  const handleResetFilters = () => {
    setSearchDraft('');
    setAppliedSearch('');
    setConfirmDeleteAll(false);
  };

  return (
    <div className="w-full max-w-none space-y-4 font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif]">
      {/* Top Results Header Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Results <span className="text-slate-400 dark:text-slate-600 font-normal">|</span>{' '}
            <span className="text-blue-600 dark:text-blue-400">রেজাল্ট ২০/২০ গতি</span>
          </h1>
          <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-1">
            ১–১০ মিনিট · Exam মোড · সরকারি ও বিগত প্রশ্নপত্র · Custom (উত্তীর্ণ মানদণ্ড: ২০+ WPM ও ৫% এর কম ভুল — Character with Space অনুযায়ী; ৫%+ হলে FAIL)
          </p>
        </div>

        {/* Language Qualification Summary */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
          <div className="px-3 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/35 text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <span className="font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif] font-semibold text-sky-800 dark:text-sky-300">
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
            <span className="font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif] font-semibold text-rose-800 dark:text-rose-300">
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

          {/* Space Mode Selector for PASS / FAIL Evaluation */}
          <div
            role="group"
            aria-label="রেজাল্ট হিসাবের ধরন"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              onClick={() => onChangeSpaceMode('without')}
              aria-pressed={spaceMode === 'without'}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                spaceMode === 'without'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
              }`}
            >
              Without Space
            </button>
            <button
              type="button"
              onClick={() => onChangeSpaceMode('with')}
              aria-pressed={spaceMode === 'with'}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                spaceMode === 'with'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
              }`}
            >
              With Space
            </button>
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
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-xs sm:text-sm">
                {filteredResults.map((entry, idx) => {
                  const dt = formatTableDateParts(entry.createdAtMs);
                  const activeWpm =
                    spaceMode === 'with' ? entry.wpmWithSpaces : entry.wpmWithoutSpaces;
                  const speedPass = activeWpm >= 20;
                  const accPass = entry.errorPct < 5;
                  const entryPassed = getExamPassStatus(entry, spaceMode);

                  return (
                    <tr
                      key={entry.id}
                      className={`border-l-4 transition-colors ${
                        entryPassed
                          ? 'border-l-emerald-600 bg-emerald-100/95 hover:bg-emerald-200/80 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/65'
                          : 'border-l-red-600 bg-red-100/95 hover:bg-red-200/80 dark:bg-red-950/55 dark:hover:bg-red-900/60'
                      }`}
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
                        <div
                          className={`flex items-center justify-center gap-1 ${
                            spaceMode === 'without'
                              ? 'font-bold text-blue-700 dark:text-blue-400'
                              : 'text-xs text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span>W/O: {entry.wpmWithoutSpaces.toFixed(2)}</span>
                          {spaceMode === 'without' && (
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
                          )}
                        </div>
                        <div
                          className={`flex items-center justify-center gap-1 ${
                            spaceMode === 'with'
                              ? 'font-bold text-emerald-700 dark:text-emerald-400'
                              : 'text-[11px] text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span>With: {entry.wpmWithSpaces.toFixed(2)}</span>
                          {spaceMode === 'with' && (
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
                          )}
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
                          entry.errorPct < 5
                            ? 'text-slate-700 dark:text-slate-300'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        <div>{entry.errorPct.toFixed(2)}%</div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          {typeof entry.wrongCharsWithSpace === 'number'
                            ? `${entry.wrongCharsWithSpace}/${entry.charsWithSpaces} অক্ষর`
                            : `${entry.wrongWordCount}/${entry.typedWordCount} শব্দ`}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1.5">
                          <span
                            className={`px-3 py-0.5 rounded-full text-[11px] font-bold tracking-wide text-white ${
                              entryPassed ? 'bg-emerald-600' : 'bg-red-600'
                            }`}
                          >
                            {entryPassed ? 'PASS' : 'FAIL'}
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
        const selectedPassed = getExamPassStatus(selectedResult, spaceMode);
        const activeStrokeChars =
          spaceMode === 'with'
            ? selectedResult.charsWithSpaces
            : selectedResult.charsWithoutSpaces;
        const strokeWords = Number((activeStrokeChars / 5).toFixed(2));
        const strokeWpmPerMin = ((activeStrokeChars / 5) / safeMinutes).toFixed(2);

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
              {/* Prominent Top ফাইনাল রেজাল্ট Heading + Space Mode Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                    ফাইনাল রেজাল্ট:
                  </h3>
                  <span
                    className={`px-5 py-1 rounded-full text-sm sm:text-base font-extrabold tracking-wide text-white ${
                      selectedPassed ? 'bg-emerald-600' : 'bg-red-600'
                    }`}
                  >
                    {selectedPassed ? 'PASS' : 'FAIL'}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    ({spaceMode === 'with' ? 'With Space অনুযায়ী' : 'Without Space অনুযায়ী'})
                  </span>
                </div>

                <div
                  role="group"
                  aria-label="পাস বা ফেইল হিসাবের মাধ্যম"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => onChangeSpaceMode('without')}
                    aria-pressed={spaceMode === 'without'}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      spaceMode === 'without'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                    }`}
                  >
                    Without Space
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSpaceMode('with')}
                    aria-pressed={spaceMode === 'with'}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      spaceMode === 'with'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                    }`}
                  >
                    With Space
                  </button>
                </div>
              </div>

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

                {/* Card 2: দক্ষতা, গতি, গণনা */}
                <div className="rounded-xl border border-cyan-200/80 dark:border-cyan-900/60 bg-cyan-50/45 dark:bg-cyan-950/20 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-cyan-800 dark:text-cyan-300">
                    দক্ষতা, গতি, গণনা
                  </h3>
                  <div className="space-y-2.5 text-[13px] sm:text-sm text-slate-700 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span className="font-semibold">WPM :</span>{' '}
                        <span className="font-mono-tabular text-base sm:text-lg font-bold text-blue-700 dark:text-blue-400">
                          {(selectedResult.typedWordCount / safeMinutes).toFixed(2)}
                        </span>{' '}
                        <span className="text-xs text-slate-500">
                          ({selectedResult.typedWordCount} শব্দ)
                        </span>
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
                  </div>
                </div>

                {/* Card 3: বিশ্লেষণ / যাচাই */}
                <div className="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/45 dark:bg-rose-950/20 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                    বিশ্লেষণ / যাচাই
                  </h3>
                  <div className="space-y-2 text-[13px] sm:text-sm text-slate-700 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span className="font-semibold">WPM :</span>{' '}
                        <span className="font-mono-tabular text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                          {strokeWpmPerMin}
                        </span>{' '}
                        <span className="text-xs text-slate-500">
                          ({strokeWords} শব্দ)
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-6">
                      <span className="font-semibold">Without Space :</span>
                      <span className="font-mono-tabular text-base font-bold text-blue-700 dark:text-blue-400">
                        {selectedResult.wpmWithoutSpaces.toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pl-6">
                      <span className="font-semibold">With Space :</span>
                      <span className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                        {selectedResult.wpmWithSpaces.toFixed(2)}
                      </span>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-[13px]">
                        <div>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">সঠিক শব্দ:</span>{' '}
                          <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                            {selectedResult.correctWordCount}
                          </span>{' '}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            ({(selectedResult.correctWordCount / safeMinutes).toFixed(2)}/মি.)
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                          <span className="font-semibold">ভুল শব্দ:</span>
                          <span className="font-mono-tabular font-bold text-red-600 dark:text-red-400">
                            {selectedResult.wrongWordCount}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                            ({(selectedResult.wrongWordCount / safeMinutes).toFixed(2)}/মি.)
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Percent className="w-4 h-4 text-red-600 shrink-0" />
                        <span className="font-semibold">ভুলের হার:</span>
                        <span
                          className={`font-mono-tabular font-bold ${
                            selectedResult.errorPct < 5
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {selectedResult.errorPct.toFixed(2)}%
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {typeof selectedResult.wrongCharsWithSpace === 'number'
                            ? `(${selectedResult.wrongCharsWithSpace} ÷ ${selectedResult.charsWithSpaces} অক্ষর)`
                            : `(${selectedResult.wrongWordCount} ÷ ${selectedResult.typedWordCount} শব্দ)`}
                        </span>
                      </div>
                    </div>

                    {typeof selectedResult.wrongCharsWithSpace === 'number' && (() => {
                      const allowedRaw =
                        selectedResult.allowedErrorChars ??
                        Number((selectedResult.charsWithSpaces * 0.05).toFixed(2));
                      const maxSafeChars = Math.floor(allowedRaw);
                      const diff = selectedResult.wrongCharsWithSpace - maxSafeChars;
                      return (
                        <div className="pl-6 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                          <div className="font-mono-tabular">
                            <span className="font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif] font-semibold">
                              ৫% সীমা (স্পেসসহ):
                            </span>{' '}
                            <strong className="text-slate-900 dark:text-white">
                              সর্বোচ্চ {maxSafeChars} অক্ষর
                            </strong>{' '}
                            <span className="text-slate-500 dark:text-slate-400">
                              (ভুল: {selectedResult.wrongCharsWithSpace} অক্ষর)
                            </span>{' '}
                            {selectedResult.errorPct < 5 ? (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                · বাকি {Math.max(0, maxSafeChars - selectedResult.wrongCharsWithSpace)} অক্ষর
                              </span>
                            ) : (
                              <span className="font-semibold text-red-600 dark:text-red-400">
                                · {Math.max(1, diff)} অক্ষর বেশি (FAIL)
                              </span>
                            )}
                          </div>
                          {typeof selectedResult.wordErrorPct === 'number' && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                              <span className="font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif]">
                                শব্দ-ভিত্তিক রেফারেন্স:
                              </span>{' '}
                              {selectedResult.wordErrorPct.toFixed(2)}% ({selectedResult.wrongWordCount}/{selectedResult.typedWordCount} শব্দ)
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {modalCharError && modalCharError.totalChars > 0 && typeof selectedResult.wrongCharsWithSpace !== 'number' && (
                      <div className="pl-6 text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
                        <span className="font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif] font-semibold">
                          অক্ষর/স্ট্রোক ভুল:
                        </span>{' '}
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {modalCharError.errorPct.toFixed(2)}%
                        </span>{' '}
                        <span>
                          ({modalCharError.wrongChars}/{modalCharError.totalChars} অক্ষর)
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1.5 border-t border-rose-200/70 dark:border-rose-900/50 text-xs sm:text-[13px]">
                      <Calculator className="w-4 h-4 text-purple-600 shrink-0" />
                      <div>
                        <span className="font-semibold">গণনা:</span>{' '}
                        <span>5 Stroke = 1 Word · Character with Space (৫% সীমা)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Detailed Text & Skip Analysis Section */}
              {showAnalysis && (
                <div ref={analysisRef} className="space-y-3.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-indigo-800 dark:text-indigo-300">
                      আপনার লেখা ও মূল প্যাসেজ বিশ্লেষণ (BCC নিয়ম অনুযায়ী):
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowBccRules(true)}
                      className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-[11px] font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 transition-colors"
                    >
                      <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>BCC ৯টি নিয়ম দেখুন</span>
                    </button>
                  </div>

                  {/* BCC-Style 3-Column Mistake Analysis Table (matching attached sample) */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-2">
                      <h4 className="text-center text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                        {selectedPassed
                          ? 'BCC ও অন্যান্য ল্যাব পরীক্ষার নিয়মে আপনার ভুলের বিশ্লেষণ'
                          : 'BCC ও অন্যান্য ল্যাব পরীক্ষার নিয়মে আপনার ফেল হওয়ার / ভুলের বিশ্লেষণ'}
                      </h4>

                      {Object.keys(modalAnalysis.breakdown).length > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          {(Object.entries(modalAnalysis.breakdown) as [BccErrorCategory, number][])
                            .filter(([, count]) => count > 0)
                            .map(([cat, count]) => (
                              <span
                                key={cat}
                                className="px-2 py-0.5 rounded-md border border-red-200 dark:border-red-900/70 bg-red-50/80 dark:bg-red-950/40 text-[11px] font-semibold text-red-700 dark:text-red-400 font-mono-tabular"
                              >
                                {getBccCategoryLabel(cat)}: {count}
                              </span>
                            ))}
                        </div>
                      )}
                    </div>

                    {modalAnalysis.issueHints.length === 0 ? (
                      <div className="px-4 py-5 text-center text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20">
                        কোনো শব্দ ভুল, স্পেস ভুল বা প্যারাগ্রাফ ভুল হয়নি — সম্পূর্ণ নির্ভুল টাইপিং!
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-96 overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                          <thead className="sticky top-0 z-10">
                            <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                              <th className="py-2.5 px-3 font-bold text-center border-r border-slate-200 dark:border-slate-700 w-[30%]">
                                মূল শব্দ
                              </th>
                              <th className="py-2.5 px-3 font-bold text-center border-r border-slate-200 dark:border-slate-700 w-[35%]">
                                বিন্যাস (ভুল হিসেবে ধরা)
                              </th>
                              <th className="py-2.5 px-3 font-bold text-center w-[35%]">
                                বিশ্লেষণ
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            {modalAnalysis.issueHints.slice(0, 80).map((hint, idx) => {
                              const contentFontClass =
                                selectedResult.language === 'bn'
                                  ? 'exam-bangla-font'
                                  : selectedResult.language === 'en'
                                    ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                                    : 'typing-passage';
                              const rowBg =
                                idx % 2 === 0
                                  ? 'bg-[#e9e9eb]/60 dark:bg-slate-800/45'
                                  : 'bg-white dark:bg-slate-900';

                              return (
                                <tr key={idx} className={`${rowBg} align-top`}>
                                  {/* Col 1: মূল শব্দ */}
                                  <td
                                    dir={selectedResult.language === 'ar' ? 'rtl' : 'ltr'}
                                    className={`py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 whitespace-pre-line leading-relaxed ${contentFontClass}`}
                                  >
                                    {hint.originalText ?? hint.anchorWord}
                                  </td>

                                  {/* Col 2: বিন্যাস (ভুল হিসেবে ধরা) */}
                                  <td
                                    dir={selectedResult.language === 'ar' ? 'rtl' : 'ltr'}
                                    className={`py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 leading-relaxed ${contentFontClass}`}
                                  >
                                    {hint.paragraphLayout === 'split' ? (
                                      <div className="space-y-2">
                                        <div>{hint.beforeText}</div>
                                        <div className="text-red-600 dark:text-red-400 font-medium">
                                          {hint.wrongPart}
                                        </div>
                                      </div>
                                    ) : hint.paragraphLayout === 'merge' ? (
                                      <div>
                                        <span>{hint.beforeText}</span>
                                        <span className="text-red-600 dark:text-red-400 font-medium">
                                          {hint.wrongPart}
                                        </span>
                                      </div>
                                    ) : hint.kind === 'double_space' ? (
                                      <span>
                                        <span>{hint.beforeText}</span>
                                        <span
                                          title={`${hint.spaceCount ?? 2}টি একটানা স্পেস`}
                                          className="inline-flex items-center px-1 mx-0.5 rounded bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-mono text-[10px] leading-none align-middle"
                                        >
                                          {'␣'.repeat(Math.min(hint.spaceCount ?? 2, 5))}
                                        </span>
                                        <span className="text-red-600 dark:text-red-400 font-medium">
                                          {hint.wrongPart}
                                        </span>
                                      </span>
                                    ) : (
                                      <span>
                                        {hint.beforeText && <span>{hint.beforeText}</span>}
                                        <span className="text-red-600 dark:text-red-400 font-medium">
                                          {hint.wrongPart ?? hint.anchorWord}
                                        </span>
                                        {hint.afterText && <span>{hint.afterText}</span>}
                                      </span>
                                    )}
                                  </td>

                                  {/* Col 3: বিশ্লেষণ */}
                                  <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200 leading-relaxed">
                                    <span>{hint.message}</span>
                                    {typeof hint.deductedChars === 'number' && hint.deductedChars > 0 && (
                                      <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-mono-tabular text-[10px] font-bold align-middle whitespace-nowrap">
                                        −{hint.deductedChars} অক্ষর
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Typed Text with Red/Green Word Highlighting + Paragraph & Double-Space Preservation */}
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
                      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 sm:p-5 text-base sm:text-[17px] leading-[1.85] whitespace-pre-wrap max-h-72 overflow-y-auto ${
                        selectedResult.language === 'bn'
                          ? 'exam-bangla-font'
                          : selectedResult.language === 'en'
                            ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                            : 'typing-passage'
                      }`}
                    >
                      {modalAnalysis.inlineSegments.length === 0 ? (
                        <span className="text-slate-400 text-xs">(কোনো লেখা পাওয়া যায়নি)</span>
                      ) : (
                        modalAnalysis.inlineSegments.map((seg, i) => {
                          if (seg.kind === 'newline') {
                            return <span key={i}>{seg.text}</span>;
                          }
                          if (seg.kind === 'space') {
                            return <span key={i}>{seg.text}</span>;
                          }
                          if (seg.kind === 'multispace') {
                            return (
                              <span
                                key={i}
                                title={`${seg.spaceCount ?? 2}টি একটানা স্পেস — ১টি ভুল`}
                                className="inline-flex items-center px-1 mx-0.5 rounded bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-mono text-[11px] leading-none align-middle"
                              >
                                {'␣'.repeat(Math.min(seg.spaceCount ?? 2, 5))}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={i}
                              title={seg.errorKind ? getBccCategoryLabel(seg.errorKind) : undefined}
                              className={
                                seg.isError
                                  ? 'text-red-600 dark:text-red-400 font-medium'
                                  : 'text-emerald-700 dark:text-emerald-400 font-medium'
                              }
                            >
                              {seg.text}
                            </span>
                          );
                        })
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
                      className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 text-base sm:text-[17px] leading-[1.85] text-slate-800 dark:text-slate-200 max-h-60 overflow-y-auto whitespace-pre-line ${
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
              <div className="flex flex-wrap items-center gap-2">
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
                    setShowAnalysis((v) => !v);
                    requestAnimationFrame(() => {
                      analysisRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    });
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {showAnalysis ? 'Analysis লুকান' : 'Analysis দেখুন'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onDownloadResultCard(selectedResult)}
                  className="px-4 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>রেজাল্ট কার্ড</span>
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
        </div>
        );
      })()}
      <BccRulesModal open={showBccRules} onClose={() => setShowBccRules(false)} />
    </div>
  );
};
