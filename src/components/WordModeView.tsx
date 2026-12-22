import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Award,
  Bold,
  Calculator,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Gauge,
  Globe,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Pause,
  Percent,
  Play,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Sparkles,
  Strikethrough,
  Table2,
  Target,
  Timer,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { downloadExamCertificatePng } from '../utils/examCertificate';
import {
  buildExamWordAnalysis,
  ExamSpaceMode,
  formatExamElapsed,
} from '../utils/examResultsStorage';
import { playKeySound } from '../utils/soundEffects';
import { formatClock, toBanglaDigits } from '../utils/typingMetrics';
import {
  applyAutoProofreadToWordResult,
  applyReferenceComparisonToWordResult,
  buildWordResultEntry,
  cleanWordEditorText,
  clearAllWordResults,
  countWordExtraSpaces,
  deleteWordResult,
  detectWordLanguage,
  getWordActiveWpm,
  getWordMultiSpaceHints,
  getWordPassStatus,
  loadWordResults,
  normalizeWordTokenForMatch,
  saveWordResult,
  setWordAutoCheckError,
  WordSpellingMistake,
  WordTypingResultEntry,
} from '../utils/wordResultsStorage';

interface WordModeViewProps {
  userId?: string;
  learnerDisplayName?: string;
  soundEnabled: boolean;
}

type RibbonTab = 'file' | 'home' | 'insert' | 'layout' | 'view';
type MarginMode = 'normal' | 'narrow' | 'wide';
type OrientationMode = 'portrait' | 'landscape';

const WORD_DURATION_PRESETS: Array<{ seconds: number; label: string }> = [
  { seconds: 60, label: '১ মিনিট' },
  { seconds: 120, label: '২ মিনিট' },
  { seconds: 180, label: '৩ মিনিট' },
  { seconds: 300, label: '৫ মিনিট' },
  { seconds: 600, label: '১০ মিনিট' },
  { seconds: 900, label: '১৫ মিনিট' },
  { seconds: 1200, label: '২০ মিনিট' },
  { seconds: 1800, label: '৩০ মিনিট' },
];

const FONT_FAMILIES = [
  { label: 'SolaimanLipi (বাংলা)', value: "'SolaimanLipi', 'Noto Sans Bengali', sans-serif" },
  { label: 'Noto Sans Bengali', value: "'Noto Sans Bengali', 'SolaimanLipi', sans-serif" },
  { label: 'Calibri', value: "'Calibri', 'Inter', system-ui, sans-serif" },
  { label: 'Times New Roman', value: "'Times New Roman', Georgia, serif" },
  { label: 'Arial', value: "Arial, 'Inter', sans-serif" },
  { label: 'Georgia', value: "Georgia, Cambria, 'Times New Roman', serif" },
  { label: 'JetBrains Mono', value: "'JetBrains Mono', ui-monospace, monospace" },
];

const FONT_SIZES = [11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36];
const LINE_SPACINGS = [
  { label: '1.0', value: '1.2' },
  { label: '1.15', value: '1.35' },
  { label: '1.5', value: '1.65' },
  { label: '1.85', value: '1.85' },
  { label: '2.0', value: '2.15' },
];

const TEXT_COLORS = ['#0f172a', '#1d4ed8', '#dc2626', '#059669', '#7c3aed', '#b45309'];
const HIGHLIGHT_COLORS = ['transparent', '#fef08a', '#bbf7d0', '#bae6fd', '#fecdd3', '#ddd6fe'];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLanguageLabel(lang: WordTypingResultEntry['language']): string {
  if (lang === 'bn') return 'বাংলা';
  if (lang === 'ar') return 'আরবি';
  return 'English';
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

function downloadTextAsFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadWordDoc(title: string, plainText: string): void {
  const safeTitle = (title.trim() || 'Document1').replace(/[^\w\u0980-\u09FF-]+/g, '_');
  const paragraphsHtml = plainText
    .split('\n')
    .map((line) => `<p style="margin:0 0 8pt 0;font-family:SolaimanLipi,Calibri,sans-serif;font-size:12pt;line-height:1.5;">${escapeHtml(line) || '&nbsp;'}</p>`)
    .join('\n');
  const htmlDoc = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body>${paragraphsHtml}</body>
</html>`;
  downloadTextAsFile(htmlDoc, `${safeTitle}.doc`, 'application/msword;charset=utf-8');
}

export const WordModeView: React.FC<WordModeViewProps> = ({
  userId,
  learnerDisplayName = 'শিক্ষার্থী',
  soundEnabled,
}) => {
  const [viewMode, setViewMode] = useState<'editor' | 'results'>('editor');
  const [activeRibbon, setActiveRibbon] = useState<RibbonTab>('home');
  const [documentTitle, setDocumentTitle] = useState('Document1');
  const [duration, setDuration] = useState<number>(300); // default 5 min
  const [customMinutes, setCustomMinutes] = useState<string>('5');
  const [timeLeft, setTimeLeft] = useState<number>(300);
  const [status, setStatus] = useState<'idle' | 'running' | 'paused' | 'finished'>('idle');
  const [showCompleteSplash, setShowCompleteSplash] = useState(false);

  const [spaceMode, setSpaceMode] = useState<ExamSpaceMode>(() => {
    try {
      return localStorage.getItem('besttype_word_space_mode') === 'with' ? 'with' : 'without';
    } catch {
      return 'without';
    }
  });

  const handleChangeSpaceMode = (mode: ExamSpaceMode) => {
    setSpaceMode(mode);
    try {
      localStorage.setItem('besttype_word_space_mode', mode);
    } catch {
      // Ignore storage errors
    }
  };

  // Word Formatting & View States
  const [fontFamily, setFontFamily] = useState(FONT_FAMILIES[0].value);
  const [fontSize, setFontSize] = useState<number>(16);
  const [lineSpacing, setLineSpacing] = useState<string>('1.65');
  const [marginMode, setMarginMode] = useState<MarginMode>('normal');
  const [orientation, setOrientation] = useState<OrientationMode>('portrait');
  const [textDir, setTextDir] = useState<'ltr' | 'rtl'>('ltr');
  const [showRuler, setShowRuler] = useState<boolean>(true);
  const [spellCheck, setSpellCheck] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(100);
  const [textColor, setTextColor] = useState<string>('#0f172a');
  const [highlightColor, setHighlightColor] = useState<string>('#fef08a');
  const [showColorMenu, setShowColorMenu] = useState<'text' | 'highlight' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Live Stats from contentEditable editor
  const [liveStats, setLiveStats] = useState({
    words: 0,
    charsWithSpaces: 0,
    charsWithoutSpaces: 0,
    lines: 0,
    extraSpaces: 0,
    language: 'bn' as 'bn' | 'en' | 'ar',
  });

  // Results & Comparison States
  const [results, setResults] = useState<WordTypingResultEntry[]>(() => loadWordResults(userId));
  const [selectedResult, setSelectedResult] = useState<WordTypingResultEntry | null>(null);
  const [searchDraft, setSearchDraft] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [showCompareBox, setShowCompareBox] = useState(false);
  const [referenceDraft, setReferenceDraft] = useState('');
  const [emojiBurst, setEmojiBurst] = useState<{ key: number; passed: boolean } | null>(null);
  const [proofreadingId, setProofreadingId] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const isComposingRef = useRef(false);
  const finishingRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const colorMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setResults(loadWordResults(userId));
  }, [userId]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (colorMenuRef.current && !colorMenuRef.current.contains(e.target as Node)) {
        setShowColorMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!emojiBurst) return;
    const id = window.setTimeout(() => setEmojiBurst(null), 3500);
    return () => window.clearTimeout(id);
  }, [emojiBurst]);

  const showToast = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 2600);
  }, []);

  const readEditorPlainText = useCallback((): string => {
    const el = editorRef.current;
    if (!el) return '';
    return cleanWordEditorText(el.innerText || '');
  }, []);

  const refreshLiveStats = useCallback(() => {
    const text = readEditorPlainText();
    const trimmed = text.trim();
    if (!trimmed) {
      setLiveStats({
        words: 0,
        charsWithSpaces: 0,
        charsWithoutSpaces: 0,
        lines: 0,
        extraSpaces: 0,
        language: 'bn',
      });
      return text;
    }
    const words = trimmed.split(/\s+/).filter(Boolean).length;
    const charsWithSpaces = Array.from(text.replace(/\n+/g, '')).length;
    const charsWithoutSpaces = Array.from(text.replace(/\s+/g, '')).length;
    const lines = Math.max(1, text.split('\n').filter((l) => l.trim().length > 0).length);
    const extraSpaces = countWordExtraSpaces(trimmed);
    const language = detectWordLanguage(trimmed);
    setLiveStats({ words, charsWithSpaces, charsWithoutSpaces, lines, extraSpaces, language });
    return text;
  }, [readEditorPlainText]);

  const resetDocument = useCallback(
    (nextDuration?: number, clearText = true) => {
      finishingRef.current = false;
      isComposingRef.current = false;
      if (finishTimerRef.current) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      setShowCompleteSplash(false);
      setEmojiBurst(null);
      const targetDur = nextDuration ?? duration;
      setTimeLeft(targetDur);
      setStatus('idle');
      if (clearText && editorRef.current) {
        editorRef.current.innerHTML = '';
        setLiveStats({
          words: 0,
          charsWithSpaces: 0,
          charsWithoutSpaces: 0,
          lines: 0,
          extraSpaces: 0,
          language: 'bn',
        });
      }
      requestAnimationFrame(() => {
        editorRef.current?.focus({ preventScroll: true });
      });
    },
    [duration]
  );

  const runAutoProofread = useCallback(
    async (entry: WordTypingResultEntry, triggerBurst = false) => {
      if (entry.hasComparison || !entry.typedText.trim()) return;
      setProofreadingId(entry.id);
      try {
        const res = await fetch('/api/word/proofread', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: entry.typedText }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          mistakes?: WordSpellingMistake[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            payload.error || 'বানান যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
          );
        }
        const mistakes = Array.isArray(payload.mistakes) ? payload.mistakes : [];
        const updatedEntry = applyAutoProofreadToWordResult(entry, mistakes);
        const nextList = saveWordResult(userId, updatedEntry);
        setResults(nextList);
        setSelectedResult((curr) => (curr && curr.id === updatedEntry.id ? updatedEntry : curr));
        if (triggerBurst) {
          setEmojiBurst({
            key: Date.now(),
            passed: getWordPassStatus(updatedEntry, spaceMode),
          });
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'বানান যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
        const erroredEntry = setWordAutoCheckError(entry, message);
        const nextList = saveWordResult(userId, erroredEntry);
        setResults(nextList);
        setSelectedResult((curr) => (curr && curr.id === erroredEntry.id ? erroredEntry : curr));
        if (triggerBurst) {
          setEmojiBurst({
            key: Date.now(),
            passed: getWordPassStatus(erroredEntry, spaceMode),
          });
        }
      } finally {
        setProofreadingId((curr) => (curr === entry.id ? null : curr));
      }
    },
    [userId, spaceMode]
  );

  const handleFinishSession = useCallback(() => {
    if (finishingRef.current) return;
    const text = readEditorPlainText();
    if (text.replace(/\s+/g, '').length < 5) {
      setStatus('finished');
      showToast('ফলাফল দেখার জন্য অন্তত কয়েকটি শব্দ টাইপ করুন।');
      return;
    }
    finishingRef.current = true;
    const elapsed = status === 'idle' ? 1 : Math.max(1, duration - timeLeft);
    const entry = buildWordResultEntry({
      documentTitle,
      typedText: text,
      elapsedSeconds: elapsed,
      targetDurationSeconds: duration,
    });
    const updated = saveWordResult(userId, entry);
    setResults(updated);
    setSelectedResult(entry);
    setReferenceDraft('');
    setShowCompareBox(false);
    setStatus('finished');
    setViewMode('results');
    if (soundEnabled) {
      playKeySound('complete');
    }
    void runAutoProofread(entry, true);
  }, [readEditorPlainText, status, duration, timeLeft, documentTitle, userId, soundEnabled, showToast, runAutoProofread]);

  // Countdown tick
  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  // Auto-finish on timer 00:00 with সমাপ্ত! splash
  useEffect(() => {
    if (status !== 'running' || timeLeft !== 0) return;
    if (showCompleteSplash || finishingRef.current) return;

    const text = readEditorPlainText();
    if (text.replace(/\s+/g, '').length < 5) {
      setStatus('finished');
      showToast('নির্ধারিত সময় শেষ হয়েছে। ফলাফল দেখার জন্য অন্তত কয়েকটি শব্দ টাইপ করুন।');
      return;
    }

    if (soundEnabled) {
      playKeySound('complete');
    }
    setShowCompleteSplash(true);
    finishTimerRef.current = window.setTimeout(() => {
      finishTimerRef.current = null;
      setShowCompleteSplash(false);
      handleFinishSession();
    }, 1250);
  }, [status, timeLeft, showCompleteSplash, readEditorPlainText, soundEnabled, handleFinishSession, showToast]);

  const execFormat = useCallback(
    (command: string, value?: string) => {
      const editor = editorRef.current;
      if (!editor) return;
      editor.focus();
      try {
        document.execCommand(command, false, value);
      } catch {
        // Ignore unsupported browser commands
      }
      refreshLiveStats();
    },
    [refreshLiveStats]
  );

  const handleApplyFontFamily = (family: string) => {
    setFontFamily(family);
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      execFormat('fontName', family);
    } else {
      editorRef.current?.focus();
    }
  };

  const handleApplyFontSize = (sizePx: number) => {
    const clamped = Math.max(11, Math.min(48, sizePx));
    setFontSize(clamped);
    editorRef.current?.focus();
  };

  const handleTogglePause = () => {
    if (status === 'running') {
      setStatus('paused');
    } else if (status === 'paused') {
      setStatus('running');
      requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }));
    } else if (status === 'idle') {
      setStatus('running');
      requestAnimationFrame(() => editorRef.current?.focus({ preventScroll: true }));
    }
  };

  const handleDurationSelect = (seconds: number) => {
    setDuration(seconds);
    setCustomMinutes(String(Math.round(seconds / 60)));
    resetDocument(seconds, false);
    showToast(`টাইমার সেট করা হয়েছে: ${formatClock(seconds)}`);
  };

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(customMinutes);
    if (!Number.isFinite(mins) || mins < 0.5 || mins > 120) {
      showToast('১ থেকে ১২০ মিনিটের মধ্যে সময় দিন।');
      return;
    }
    const secs = Math.round(mins * 60);
    setDuration(secs);
    resetDocument(secs, false);
    showToast(`কাস্টম সময় সেট হয়েছে: ${formatClock(secs)}`);
  };

  const handleInsertTable = () => {
    editorRef.current?.focus();
    const tableHtml =
      '<table style="width:100%;border-collapse:collapse;margin:8px 0;"><tbody>' +
      '<tr><td style="border:1px solid #94a3b8;padding:6px 8px;">শিরোনাম ১</td><td style="border:1px solid #94a3b8;padding:6px 8px;">শিরোনাম ২</td><td style="border:1px solid #94a3b8;padding:6px 8px;">শিরোনাম ৩</td></tr>' +
      '<tr><td style="border:1px solid #94a3b8;padding:6px 8px;">&nbsp;</td><td style="border:1px solid #94a3b8;padding:6px 8px;">&nbsp;</td><td style="border:1px solid #94a3b8;padding:6px 8px;">&nbsp;</td></tr>' +
      '</tbody></table><p></p>';
    execFormat('insertHTML', tableHtml);
    showToast('৩×২ টেবিল যুক্ত করা হয়েছে।');
  };

  const handleInsertDate = () => {
    const label = new Date().toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    execFormat('insertText', label);
  };

  const handleInsertPageBreak = () => {
    execFormat(
      'insertHTML',
      '<hr style="border:none;border-top:2px dashed #94a3b8;margin:20px 0;" /><p></p>'
    );
  };

  const handlePasteClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        execFormat('insertText', clipText);
      }
    } catch {
      showToast('সরাসরি পেস্ট করতে Ctrl+V ব্যবহার করুন।');
    }
  };

  const handleDownloadTxt = (title: string, text: string) => {
    const safeTitle = (title.trim() || 'Document1').replace(/[^\w\u0980-\u09FF-]+/g, '_');
    downloadTextAsFile(text, `${safeTitle}.txt`, 'text/plain;charset=utf-8');
  };

  const handleEditorInput = () => {
    if (status === 'paused' || status === 'finished' || showCompleteSplash) return;
    const text = refreshLiveStats();
    if (status === 'idle' && text.replace(/\s+/g, '').length > 0) {
      setStatus('running');
    }
    if (soundEnabled && !isComposingRef.current) {
      playKeySound('click');
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (showCompleteSplash || status === 'paused' || status === 'finished') {
      if (e.key !== 'Escape') e.preventDefault();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleFinishSession();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      execFormat('insertText', '    ');
      return;
    }
  };

  const handleRunReferenceCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResult) return;
    const trimmedRef = referenceDraft.trim();
    if (!trimmedRef) {
      showToast('তুলনা করার জন্য মূল শীটের লেখা পেস্ট করুন।');
      return;
    }
    const updatedEntry = applyReferenceComparisonToWordResult(selectedResult, trimmedRef);
    const nextList = saveWordResult(userId, updatedEntry);
    setResults(nextList);
    setSelectedResult(updatedEntry);
    setEmojiBurst({
      key: Date.now(),
      passed: getWordPassStatus(updatedEntry, spaceMode),
    });
    showToast('মূল লেখার সাথে মিলিয়ে ভুল যাচাই সম্পন্ন হয়েছে।');
  };

  const handleClearReferenceCheck = () => {
    if (!selectedResult) return;
    const reverted = applyReferenceComparisonToWordResult(selectedResult, '');
    const nextList = saveWordResult(userId, reverted);
    setResults(nextList);
    setSelectedResult(reverted);
    setReferenceDraft('');
  };

  const summaryStats = useMemo(() => {
    const total = results.length;
    const passed = results.filter((r) => getWordPassStatus(r, spaceMode)).length;
    const failed = total - passed;
    const passPct = total > 0 ? Math.round((passed / total) * 100) : 0;
    const failPct = total > 0 ? 100 - passPct : 0;

    const bnList = results.filter((r) => r.language === 'bn');
    const bnPass = bnList.filter((r) => getWordPassStatus(r, spaceMode)).length;
    const bnPct = bnList.length > 0 ? Math.round((bnPass / bnList.length) * 100) : 0;

    const enList = results.filter((r) => r.language === 'en');
    const enPass = enList.filter((r) => getWordPassStatus(r, spaceMode)).length;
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
        r.documentTitle.toLowerCase().includes(q) ||
        r.typedText.toLowerCase().includes(q) ||
        getLanguageLabel(r.language).toLowerCase().includes(q)
    );
  }, [results, appliedSearch]);

  const modalAnalysis = useMemo(() => {
    if (!selectedResult || !selectedResult.hasComparison || !selectedResult.referenceText) {
      return null;
    }
    return buildExamWordAnalysis(selectedResult.referenceText, selectedResult.typedText);
  }, [selectedResult]);

  const modalMultiSpaceHints = useMemo(() => {
    if (!selectedResult) return [];
    return getWordMultiSpaceHints(selectedResult.typedText);
  }, [selectedResult]);

  const modalInlinePreviewParts = useMemo(() => {
    if (!selectedResult || modalAnalysis) return null;
    const mistakes = selectedResult.spellingMistakes ?? [];
    const remainingMap = new Map<string, WordSpellingMistake[]>();
    for (const m of mistakes) {
      const key = normalizeWordTokenForMatch(m.word);
      if (!key) continue;
      const list = remainingMap.get(key) ?? [];
      list.push(m);
      remainingMap.set(key, list);
    }

    const parts = selectedResult.typedText.split(/([ \t]+|\n)/);
    return parts.map((part, idx) => {
      if (part === '\n') {
        return { kind: 'newline' as const, key: idx };
      }
      if (/^[ \t]+$/.test(part)) {
        if (/ {2,}/.test(part)) {
          return { kind: 'multispace' as const, key: idx, count: part.length, raw: part };
        }
        return { kind: 'space' as const, key: idx, raw: part };
      }
      if (!part) return null;
      const norm = normalizeWordTokenForMatch(part);
      const list = norm ? remainingMap.get(norm) : undefined;
      if (list && list.length > 0) {
        const mistake = list.shift()!;
        return {
          kind: 'mistake' as const,
          key: idx,
          raw: part,
          suggestion: mistake.suggestion,
          reason: mistake.reason,
        };
      }
      return { kind: 'ok' as const, key: idx, raw: part };
    });
  }, [selectedResult, modalAnalysis]);

  // Derived timer metrics
  const remainingRatio = duration > 0 ? Math.max(0, Math.min(1, timeLeft / duration)) : 0;
  const remainingPct = Math.round(remainingRatio * 100);
  const elapsedSec = status === 'idle' ? 0 : Math.max(0, duration - timeLeft);
  const isFinalTen = status === 'running' && timeLeft > 0 && timeLeft <= 10;
  const isCaution = status === 'running' && timeLeft > 10 && timeLeft <= 30;

  const pagePaddingClass =
    marginMode === 'narrow'
      ? 'px-8 py-8 sm:px-10 sm:py-9'
      : marginMode === 'wide'
        ? 'px-12 py-12 sm:px-24 sm:py-16'
        : 'px-10 py-10 sm:px-16 sm:py-14';

  const pageWidthClass = orientation === 'landscape' ? 'max-w-[1056px]' : 'max-w-[816px]';

  const rulerMarks = useMemo(() => {
    const count = orientation === 'landscape' ? 20 : 15;
    return Array.from({ length: count + 1 }, (_, i) => i);
  }, [orientation]);

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] flex flex-col bg-[#f3f4f6] dark:bg-slate-950 font-['SolaimanLipi','Noto_Sans_Bengali',sans-serif]">
      {viewMode === 'editor' ? (
        <>
          {/* Authentic MS Word Blue Title Bar with Integrated Top Timer */}
          <div className="bg-[#185abd] dark:bg-slate-900 text-white border-b border-[#124898] dark:border-slate-800 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2.5">
            {/* Left: Word Mark + Quick Actions + Editable Document Name */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded bg-white text-[#185abd] font-extrabold text-sm flex items-center justify-center shadow-xs shrink-0">
                W
              </span>

              <div className="hidden sm:flex items-center gap-0.5 pr-2 border-r border-white/25">
                <button
                  type="button"
                  onClick={() => execFormat('undo')}
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                  className="w-7 h-7 rounded hover:bg-white/15 inline-flex items-center justify-center transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('redo')}
                  title="Redo (Ctrl+Y)"
                  aria-label="Redo"
                  className="w-7 h-7 rounded hover:bg-white/15 inline-flex items-center justify-center transition-colors"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => downloadWordDoc(documentTitle, readEditorPlainText())}
                  title="ডকুমেন্ট ডাউনলোড (.doc)"
                  aria-label="ডকুমেন্ট ডাউনলোড"
                  className="w-7 h-7 rounded hover:bg-white/15 inline-flex items-center justify-center transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                </button>
              </div>

              <input
                type="text"
                value={documentTitle}
                onChange={(e) => setDocumentTitle(e.target.value)}
                aria-label="ডকুমেন্টের নাম"
                className="bg-transparent hover:bg-white/10 focus:bg-white/15 rounded px-2 py-1 text-xs sm:text-sm font-semibold text-white placeholder:text-white/70 focus:outline-none w-32 sm:w-44 truncate"
              />
            </div>

            {/* Center: Prominent Top Timer Set & Live Countdown Controls */}
            <div className="flex flex-wrap items-center gap-2 bg-white/12 dark:bg-slate-800/90 border border-white/20 dark:border-slate-700 rounded-lg px-2.5 py-1">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-100 shrink-0" />
                <select
                  aria-label="সময় নির্ধারণ করুন"
                  value={WORD_DURATION_PRESETS.some((p) => p.seconds === duration) ? duration : 'custom'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val !== 'custom') handleDurationSelect(Number(val));
                  }}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
                >
                  {WORD_DURATION_PRESETS.map((opt) => (
                    <option key={opt.seconds} value={opt.seconds} className="text-slate-900 bg-white">
                      {opt.label}
                    </option>
                  ))}
                  {!WORD_DURATION_PRESETS.some((p) => p.seconds === duration) && (
                    <option value="custom" className="text-slate-900 bg-white">
                      কাস্টম ({formatClock(duration)})
                    </option>
                  )}
                </select>
              </div>

              <span className="h-4 w-px bg-white/25 hidden sm:inline-block" aria-hidden="true" />

              <div className="flex items-center gap-1.5 font-mono-tabular">
                <Timer
                  className={`w-3.5 h-3.5 ${
                    isFinalTen ? 'text-red-300 animate-pulse' : isCaution ? 'text-amber-200' : 'text-white'
                  }`}
                />
                <span
                  className={`text-sm sm:text-base font-extrabold tracking-tight ${
                    isFinalTen ? 'text-red-200' : isCaution ? 'text-amber-200' : 'text-white'
                  }`}
                >
                  {formatClock(timeLeft)}
                </span>
                <span className="text-[11px] text-blue-100 hidden md:inline">
                  {status === 'idle'
                    ? 'লিখলেই শুরু'
                    : status === 'paused'
                      ? 'বিরতি'
                      : isFinalTen
                        ? `শেষ ${toBanglaDigits(timeLeft)} সে.!`
                        : 'চলছে'}
                </span>
              </div>

              {(status === 'running' || status === 'paused') && (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  {status === 'paused' ? (
                    <>
                      <Play className="w-3 h-3" />
                      <span>চালু</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>বিরতি</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => resetDocument(duration, true)}
                title="নতুন পেজ ও টাইমার রিসেট"
                className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">রিসেট</span>
              </button>

              <button
                type="button"
                onClick={handleFinishSession}
                disabled={showCompleteSplash}
                className="px-2.5 py-0.5 rounded bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>শেষ করুন</span>
              </button>
            </div>

            {/* Right: Space Mode + Saved Results */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                role="group"
                aria-label="রেজাল্ট হিসাবের মাধ্যম"
                className="hidden lg:inline-flex items-center bg-white/12 rounded p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => handleChangeSpaceMode('without')}
                  aria-pressed={spaceMode === 'without'}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors whitespace-nowrap ${
                    spaceMode === 'without'
                      ? 'bg-white text-[#185abd]'
                      : 'text-white/90 hover:bg-white/15'
                  }`}
                >
                  Without Space
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeSpaceMode('with')}
                  aria-pressed={spaceMode === 'with'}
                  className={`px-2 py-0.5 rounded font-semibold transition-colors whitespace-nowrap ${
                    spaceMode === 'with'
                      ? 'bg-emerald-500 text-white'
                      : 'text-white/90 hover:bg-white/15'
                  }`}
                >
                  With Space
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedResult(null);
                  setViewMode('results');
                }}
                className="h-7 px-2.5 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Results ({results.length})</span>
              </button>
            </div>
          </div>

          {/* Subtle Countdown Progress Hairline */}
          <div className="h-[3px] w-full bg-[#e2e8f0] dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-700 ease-linear ${
                isFinalTen
                  ? 'bg-red-600'
                  : isCaution
                    ? 'bg-amber-500'
                    : status === 'paused'
                      ? 'bg-amber-400'
                      : 'bg-[#185abd] dark:bg-blue-500'
              }`}
              style={{ width: `${remainingPct}%` }}
            />
          </div>

          {/* MS Word Ribbon Tabs Row */}
          <div className="bg-[#f3f4f6] dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-0.5 pt-1">
              {(
                [
                  { id: 'file', label: 'File' },
                  { id: 'home', label: 'Home' },
                  { id: 'insert', label: 'Insert' },
                  { id: 'layout', label: 'Layout' },
                  { id: 'view', label: 'View' },
                ] as const
              ).map((tab) => {
                const isActive = activeRibbon === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveRibbon(tab.id)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-t-md transition-colors whitespace-nowrap ${
                      tab.id === 'file'
                        ? isActive
                          ? 'bg-[#185abd] text-white'
                          : 'text-[#185abd] dark:text-blue-400 hover:bg-blue-100/70 dark:hover:bg-slate-800'
                        : isActive
                          ? 'bg-white dark:bg-slate-800 text-[#185abd] dark:text-blue-400 border-t border-x border-slate-200 dark:border-slate-700 -mb-px'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap py-1">
              <span>অতিবাহিত: {formatClock(elapsedSec)}</span>
              <span aria-hidden="true">·</span>
              <span>বাকি: {toBanglaDigits(remainingPct)}%</span>
            </div>
          </div>

          {/* MS Word Active Ribbon Toolbar */}
          <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-3 py-2 min-h-[76px] flex flex-wrap items-center gap-y-2 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-x-auto">
            {activeRibbon === 'home' && (
              <>
                {/* Clipboard Group */}
                <div className="flex flex-col justify-between pr-3 mr-3 border-r border-slate-200 dark:border-slate-700 self-stretch">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => execFormat('cut')}
                      title="Cut"
                      className="px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] inline-flex flex-col items-center gap-0.5"
                    >
                      <Scissors className="w-4 h-4" />
                      <span>Cut</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('copy')}
                      title="Copy"
                      className="px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] inline-flex flex-col items-center gap-0.5"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      title="Paste"
                      className="px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] inline-flex flex-col items-center gap-0.5"
                    >
                      <ClipboardPaste className="w-4 h-4" />
                      <span>Paste</span>
                    </button>
                  </div>
                  <span className="text-[10px] text-center text-slate-400 dark:text-slate-500">Clipboard</span>
                </div>

                {/* Font Group */}
                <div
                  ref={colorMenuRef}
                  className="flex flex-col justify-between pr-3 mr-3 border-r border-slate-200 dark:border-slate-700 gap-1 self-stretch"
                >
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="ফন্ট নির্বাচন করুন"
                      value={fontFamily}
                      onChange={(e) => handleApplyFontFamily(e.target.value)}
                      className="h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600 max-w-[165px]"
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f.label} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="ফন্ট সাইজ"
                      value={fontSize}
                      onChange={(e) => handleApplyFontSize(Number(e.target.value))}
                      className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600 w-14"
                    >
                      {FONT_SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleApplyFontSize(fontSize + 2)}
                      title="ফন্ট বড় করুন"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      A+
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyFontSize(fontSize - 2)}
                      title="ফন্ট ছোট করুন"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                    >
                      A-
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5 relative">
                    <button
                      type="button"
                      onClick={() => execFormat('bold')}
                      title="Bold (Ctrl+B)"
                      aria-label="Bold"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-800 dark:text-slate-100"
                    >
                      <Bold className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('italic')}
                      title="Italic (Ctrl+I)"
                      aria-label="Italic"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-800 dark:text-slate-100"
                    >
                      <Italic className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('underline')}
                      title="Underline (Ctrl+U)"
                      aria-label="Underline"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-800 dark:text-slate-100"
                    >
                      <Underline className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('strikeThrough')}
                      title="Strikethrough"
                      aria-label="Strikethrough"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-800 dark:text-slate-100"
                    >
                      <Strikethrough className="w-3.5 h-3.5" />
                    </button>

                    <span className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />

                    <button
                      type="button"
                      onClick={() => setShowColorMenu((v) => (v === 'highlight' ? null : 'highlight'))}
                      title="Text Highlight Color"
                      aria-label="Text Highlight Color"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex flex-col items-center justify-center text-slate-800 dark:text-slate-100"
                    >
                      <Highlighter className="w-3.5 h-3.5" />
                      <span
                        className="w-4 h-0.5 rounded-full"
                        style={{ backgroundColor: highlightColor === 'transparent' ? '#cbd5e1' : highlightColor }}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowColorMenu((v) => (v === 'text' ? null : 'text'))}
                      title="Font Color"
                      aria-label="Font Color"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex flex-col items-center justify-center text-slate-800 dark:text-slate-100"
                    >
                      <Type className="w-3.5 h-3.5" />
                      <span className="w-4 h-0.5 rounded-full" style={{ backgroundColor: textColor }} />
                    </button>

                    <button
                      type="button"
                      onClick={() => execFormat('removeFormat')}
                      title="Clear Formatting"
                      className="ml-1 px-1.5 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Clear
                    </button>

                    {showColorMenu === 'text' && (
                      <div className="absolute left-20 top-8 z-30 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg flex items-center gap-1.5">
                        {TEXT_COLORS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => {
                              setTextColor(col);
                              execFormat('foreColor', col);
                              setShowColorMenu(null);
                            }}
                            aria-label={`Color ${col}`}
                            className="w-5 h-5 rounded border border-slate-300"
                            style={{ backgroundColor: col }}
                          />
                        ))}
                      </div>
                    )}

                    {showColorMenu === 'highlight' && (
                      <div className="absolute left-12 top-8 z-30 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg flex items-center gap-1.5">
                        {HIGHLIGHT_COLORS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => {
                              setHighlightColor(col);
                              execFormat('hiliteColor', col);
                              setShowColorMenu(null);
                            }}
                            aria-label={`Highlight ${col}`}
                            className="w-5 h-5 rounded border border-slate-300 flex items-center justify-center text-[9px] text-slate-600"
                            style={{ backgroundColor: col === 'transparent' ? '#ffffff' : col }}
                          >
                            {col === 'transparent' ? '×' : ''}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Paragraph Group */}
                <div className="flex flex-col justify-between pr-3 mr-3 border-r border-slate-200 dark:border-slate-700 gap-1 self-stretch">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => execFormat('insertUnorderedList')}
                      title="Bullets"
                      aria-label="Bullets"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <List className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('insertOrderedList')}
                      title="Numbering"
                      aria-label="Numbering"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <ListOrdered className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('outdent')}
                      title="Decrease Indent"
                      aria-label="Decrease Indent"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <IndentDecrease className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('indent')}
                      title="Increase Indent"
                      aria-label="Increase Indent"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <IndentIncrease className="w-3.5 h-3.5" />
                    </button>
                    <select
                      aria-label="Line spacing"
                      value={lineSpacing}
                      onChange={(e) => setLineSpacing(e.target.value)}
                      className="ml-1 h-7 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-[11px] font-mono-tabular text-slate-800 dark:text-slate-100"
                    >
                      {LINE_SPACINGS.map((ls) => (
                        <option key={ls.value} value={ls.value}>
                          ↕ {ls.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => execFormat('justifyLeft')}
                      title="Align Left"
                      aria-label="Align Left"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <AlignLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('justifyCenter')}
                      title="Center"
                      aria-label="Center"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <AlignCenter className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('justifyRight')}
                      title="Align Right"
                      aria-label="Align Right"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <AlignRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => execFormat('justifyFull')}
                      title="Justify"
                      aria-label="Justify"
                      className="w-7 h-7 rounded hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200"
                    >
                      <AlignJustify className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Custom Timer Quick Input */}
                <form
                  onSubmit={handleApplyCustomMinutes}
                  className="flex flex-col justify-between self-stretch gap-1"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      কাস্টম (মিনিট):
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(e.target.value)}
                      className="w-14 h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="h-7 px-2.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                    >
                      সেট
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 dark:text-slate-500">
                    <span>Ctrl+Enter: শেষ ও রেজাল্ট</span>
                  </div>
                </form>
              </>
            )}

            {activeRibbon === 'file' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => resetDocument(duration, true)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <FilePlus2 className="w-4 h-4 text-blue-600" />
                  <span>নতুন পেজ (Blank)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadWordDoc(documentTitle, readEditorPlainText())}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-blue-600" />
                  <span>ডাউনলোড (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTxt(documentTitle, readEditorPlainText())}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>ডাউনলোড (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>প্রিন্ট</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedResult(null);
                    setViewMode('results');
                  }}
                  className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Award className="w-4 h-4" />
                  <span>সংরক্ষিত রেজাল্ট ({results.length})</span>
                </button>
              </div>
            )}

            {activeRibbon === 'insert' && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleInsertTable}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <Table2 className="w-4 h-4 text-blue-600" />
                  <span>টেবিল (৩×২)</span>
                </button>
                <button
                  type="button"
                  onClick={handleInsertDate}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  <span>আজকের তারিখ</span>
                </button>
                <button
                  type="button"
                  onClick={handleInsertPageBreak}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5"
                >
                  <Minus className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>অনুভূমিক রেখা</span>
                </button>
              </div>
            )}

            {activeRibbon === 'layout' && (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">মার্জিন:</span>
                  {(['normal', 'narrow', 'wide'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMarginMode(m)}
                      className={`px-2.5 py-1.5 rounded font-semibold transition-colors ${
                        marginMode === m
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {m === 'normal' ? 'Normal' : m === 'narrow' ? 'Narrow' : 'Wide'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">Orientation:</span>
                  {(['portrait', 'landscape'] as const).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setOrientation(o)}
                      className={`px-2.5 py-1.5 rounded font-semibold transition-colors ${
                        orientation === o
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {o === 'portrait' ? 'Portrait' : 'Landscape'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">দিক:</span>
                  {(['ltr', 'rtl'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setTextDir(d)}
                      className={`px-2.5 py-1.5 rounded font-semibold transition-colors ${
                        textDir === d
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {d === 'ltr' ? 'LTR (বাংলা/Eng)' : 'RTL (আরবি)'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeRibbon === 'view' && (
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => setShowRuler((v) => !v)}
                  className={`px-3 py-1.5 rounded border font-semibold transition-colors ${
                    showRuler
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Ruler {showRuler ? 'চালু' : 'বন্ধ'}
                </button>
                <button
                  type="button"
                  onClick={() => setSpellCheck((v) => !v)}
                  className={`px-3 py-1.5 rounded border font-semibold transition-colors ${
                    spellCheck
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Spell Check {spellCheck ? 'চালু' : 'বন্ধ'}
                </button>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">Zoom:</span>
                  {[75, 100, 115, 130].map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setZoom(z)}
                      className={`px-2.5 py-1.5 rounded font-mono-tabular font-semibold transition-colors ${
                        zoom === z
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {z}%
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {notice && (
            <div className="px-4 py-1.5 bg-blue-50 dark:bg-blue-950/60 border-b border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-800 dark:text-blue-200 text-center">
              {notice}
            </div>
          )}

          {/* Optional Finished-with-empty Notice */}
          {status === 'finished' && !showCompleteSplash && viewMode === 'editor' && (
            <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-center gap-3 text-xs">
              <span className="font-semibold text-amber-900 dark:text-amber-200">
                নির্ধারিত সময় শেষ হয়েছে। ফলাফল দেখার জন্য অন্তত কয়েকটি শব্দ লিখে আবার চেষ্টা করুন।
              </span>
              <button
                type="button"
                onClick={() => resetDocument(duration, false)}
                className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-semibold"
              >
                টাইমার আবার চালু করুন
              </button>
            </div>
          )}

          {/* Authentic Horizontal Ruler */}
          {showRuler && (
            <div className="bg-[#e8eaed] dark:bg-slate-900/90 border-b border-slate-300/80 dark:border-slate-800 py-1 px-4 flex justify-center overflow-hidden select-none">
              <div
                className={`w-full ${pageWidthClass} h-4 bg-white dark:bg-slate-800 border-x border-slate-300 dark:border-slate-700 flex items-center justify-between px-2 font-mono-tabular text-[9px] text-slate-500 dark:text-slate-400`}
              >
                {rulerMarks.map((mark) => (
                  <div key={mark} className="flex flex-col items-center leading-none">
                    <span>{mark === 0 ? '' : mark}</span>
                    <span className="w-px h-1 bg-slate-400 dark:bg-slate-600 mt-0.5" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main MS Word Desk & White A4 Paper Canvas */}
          <div
            className="flex-1 overflow-auto bg-[#e6e8ec] dark:bg-slate-950 px-3 sm:px-6 py-6 sm:py-8 flex justify-center items-start cursor-text"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                editorRef.current?.focus({ preventScroll: true });
              }
            }}
          >
            <div
              style={{
                transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
                transformOrigin: 'top center',
              }}
              className={`w-full ${pageWidthClass} min-h-[760px] bg-white dark:bg-slate-900 border border-slate-300/90 dark:border-slate-700 shadow-[0_6px_28px_rgba(15,23,42,0.12)] dark:shadow-[0_6px_28px_rgba(2,6,23,0.65)] transition-transform duration-150`}
            >
              <div
                ref={editorRef}
                role="textbox"
                aria-multiline="true"
                aria-label="MS Word ডকুমেন্ট লেখার পেজ"
                contentEditable={status !== 'paused' && status !== 'finished' && !showCompleteSplash}
                suppressContentEditableWarning
                dir={textDir}
                spellCheck={spellCheck}
                onInput={handleEditorInput}
                onKeyDown={handleEditorKeyDown}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={() => {
                  isComposingRef.current = false;
                  handleEditorInput();
                }}
                data-placeholder={
                  textDir === 'rtl'
                    ? 'ابدأ الكتابة هنا...'
                    : 'হাতে থাকা শীট বা লেখা দেখে এখানে টাইপ করা শুরু করুন... (লেখা শুরু করলেই টাইমার চলবে)'
                }
                style={{
                  fontFamily,
                  fontSize: `${fontSize}px`,
                  lineHeight: lineSpacing,
                }}
                className={`word-editor-page w-full min-h-[760px] ${pagePaddingClass} text-slate-900 dark:text-slate-100 focus:outline-none break-words whitespace-pre-wrap empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 dark:empty:before:text-slate-500 empty:before:pointer-events-none`}
              />
            </div>
          </div>

          {/* Authentic Bottom MS Word Status Bar */}
          <div className="bg-[#f3f4f6] dark:bg-slate-900 border-t border-slate-300/80 dark:border-slate-800 px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 font-mono-tabular select-none">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>Page 1 of 1</span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-slate-900 dark:text-white">{liveStats.words}</strong> words
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-slate-900 dark:text-white">{liveStats.charsWithoutSpaces}</strong> chars (W/O)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="text-slate-900 dark:text-white">{liveStats.charsWithSpaces}</strong> chars (With)
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">{liveStats.lines} lines</span>
              <span aria-hidden="true" className="hidden md:inline">·</span>
              <span className="hidden md:inline">{getLanguageLabel(liveStats.language)}</span>
              {liveStats.extraSpaces > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>একাধিক স্পেস: {liveStats.extraSpaces}টি</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(70, z - 10))}
                aria-label="Zoom out"
                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={70}
                max={140}
                step={5}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="পেজ জুম"
                className="w-20 accent-[#185abd]"
              />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(140, z + 10))}
                aria-label="Zoom in"
                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <span className="w-9 text-right">{zoom}%</span>
            </div>
          </div>

          {/* Big Center-Screen সমাপ্ত! Overlay */}
          {showCompleteSplash && (
            <div
              role="status"
              aria-live="assertive"
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
            >
              <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-500 dark:border-emerald-400 shadow-[0_25px_80px_rgba(16,185,129,0.38)] px-10 py-8 sm:px-16 sm:py-12 text-center space-y-3 animate-countdown-pop">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8 sm:w-9 sm:h-9" />
                </div>
                <div className="text-5xl sm:text-7xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight exam-bangla-font leading-tight">
                  সমাপ্ত!
                </div>
                <p className="text-sm sm:text-base font-semibold text-slate-600 dark:text-slate-300 exam-bangla-font">
                  নির্ধারিত সময় শেষ হয়েছে — ফলাফল তৈরি হচ্ছে...
                </p>
              </div>
            </div>
          )}
        </>
      ) : (
        /* MS Word Results History Table (Matching Exam Results Style) */
        <div className="w-full max-w-none px-3 sm:px-6 lg:px-8 py-5 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                MS Word Results <span className="text-slate-400 dark:text-slate-600 font-normal">|</span>{' '}
                <span className="text-[#185abd] dark:text-blue-400">শীট দেখে টাইপিং ফলাফল</span>
              </h1>
              <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-1">
                ৫ Character = ১ Word ÷ সময় · উত্তীর্ণ মানদণ্ড: ২০+ WPM (এবং মূল লেখা মিলিয়ে যাচাই করলে ৫% এর কম ভুল; ৫%+ হলে FAIL)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
              <div className="px-3 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/35 text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <span className="font-semibold text-sky-800 dark:text-sky-300">বাংলা:</span>
                <span className="font-bold">
                  {summaryStats.bnPass}/{summaryStats.bnTotal}
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  PASS {summaryStats.bnPct}%
                </span>
              </div>

              <div className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/35 text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <span className="font-semibold text-rose-800 dark:text-rose-300">English:</span>
                <span className="font-bold">
                  {summaryStats.enPass}/{summaryStats.enTotal}
                </span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  PASS {summaryStats.enPct}%
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedResult(null);
                  setEmojiBurst(null);
                  setViewMode('editor');
                  resetDocument(duration, status === 'finished');
                }}
                className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Word পেজে ফিরুন</span>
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

              <div
                role="group"
                aria-label="রেজাল্ট হিসাবের ধরন"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <button
                  type="button"
                  onClick={() => handleChangeSpaceMode('without')}
                  aria-pressed={spaceMode === 'without'}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    spaceMode === 'without'
                      ? 'bg-[#185abd] text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  Without Space
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeSpaceMode('with')}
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
                        clearAllWordResults(userId);
                        setResults([]);
                        setSelectedResult(null);
                        setConfirmDeleteAll(false);
                      }}
                      className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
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
                  placeholder="ডকুমেন্ট সার্চ করুন..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                />
              </div>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-900 dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchDraft('');
                  setAppliedSearch('');
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </form>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            {filteredResults.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-3">
                <FileText className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  {results.length === 0
                    ? 'এখনো কোনো MS Word টাইপিং ফলাফল সংরক্ষিত হয়নি। লেখা শেষ করে "শেষ করুন" চাপুন।'
                    : 'সার্চ অনুযায়ী কোনো ফলাফল পাওয়া যায়নি।'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (results.length === 0) {
                      setViewMode('editor');
                    } else {
                      setSearchDraft('');
                      setAppliedSearch('');
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[#185abd] hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  {results.length === 0 ? 'MS Word পেজে টাইপ শুরু করুন' : 'ফিল্টার রিসেট করুন'}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#185abd] text-white text-xs sm:text-[13px] font-semibold">
                      <th className="py-3 px-4 whitespace-nowrap">তারিখ।সময়</th>
                      <th className="py-3 px-3 whitespace-nowrap">ভাষা</th>
                      <th className="py-3 px-3 min-w-[180px]">ডকুমেন্ট</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">গতি (W/O | With)</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">স্ট্রোক (Character)</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">শব্দ / লাইন</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">সময়</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">যাচাই</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">ফলাফল</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800 text-xs sm:text-sm">
                    {filteredResults.map((entry, idx) => {
                      const dt = formatTableDateParts(entry.createdAtMs);
                      const entryPassed = getWordPassStatus(entry, spaceMode);
                      const activeWpm = getWordActiveWpm(entry, spaceMode);
                      const speedPass = activeWpm >= 20;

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
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                  RECENT
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 max-w-[260px]">
                            <button
                              type="button"
                              onClick={() => {
                                setReferenceDraft(entry.referenceText || '');
                                setShowCompareBox(false);
                                setSelectedResult(entry);
                              }}
                              className="text-left text-xs sm:text-[13px] font-medium text-slate-800 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 line-clamp-2"
                            >
                              {entry.documentTitle}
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
                              <span>
                                W/O:{' '}
                                {(entry.hasComparison
                                  ? entry.netWpmWithoutSpaces ?? entry.wpmWithoutSpaces
                                  : entry.wpmWithoutSpaces
                                ).toFixed(2)}
                              </span>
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
                              <span>
                                With:{' '}
                                {(entry.hasComparison
                                  ? entry.netWpmWithSpaces ?? entry.wpmWithSpaces
                                  : entry.wpmWithSpaces
                                ).toFixed(2)}
                              </span>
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
                              ছাড়া: <span className="font-semibold">{entry.charsWithoutSpaces}</span>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              সহ: <span className="font-semibold">{entry.charsWithSpaces}</span>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                            <div>{entry.typedWordCount} শব্দ</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.lineCount} লাইন
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                            {formatExamElapsed(entry.elapsedSeconds)}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap text-xs font-mono-tabular">
                            {entry.hasComparison || entry.autoChecked || entry.extraSpaceErrorCount > 0 ? (
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {(entry.accuracyPct ?? 0).toFixed(1)}%
                                </div>
                                <div
                                  className={`text-[11px] ${
                                    (entry.wrongWordCount ?? 0) === 0
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-red-600 dark:text-red-400'
                                  }`}
                                >
                                  ভুল: {entry.wrongWordCount ?? 0}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                যাচাই হয়নি
                              </span>
                            )}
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
                                  onClick={() => {
                                    setReferenceDraft(entry.referenceText || '');
                                    setShowCompareBox(false);
                                    setSelectedResult(entry);
                                  }}
                                  title="বিস্তারিত ফলাফল দেখুন"
                                  aria-label="বিস্তারিত ফলাফল দেখুন"
                                  className="w-8 h-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = deleteWordResult(userId, entry.id);
                                    setResults(next);
                                    if (selectedResult?.id === entry.id) setSelectedResult(null);
                                  }}
                                  title="মুছে ফেলুন"
                                  aria-label="মুছে ফেলুন"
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
        </div>
      )}

      {/* Detailed Result Modal (Matches Exam Result Card Layout) */}
      {selectedResult && (() => {
        const safeMinutes = Math.max(1, selectedResult.elapsedSeconds) / 60;
        const selectedPassed = getWordPassStatus(selectedResult, spaceMode);
        const activeStrokeChars =
          spaceMode === 'with' ? selectedResult.charsWithSpaces : selectedResult.charsWithoutSpaces;
        const strokeWords = Number((activeStrokeChars / 5).toFixed(2));
        const strokeWpmPerMin = ((activeStrokeChars / 5) / safeMinutes).toFixed(2);
        const displayWithoutWpm = selectedResult.hasComparison
          ? selectedResult.netWpmWithoutSpaces ?? selectedResult.wpmWithoutSpaces
          : selectedResult.wpmWithoutSpaces;
        const displayWithWpm = selectedResult.hasComparison
          ? selectedResult.netWpmWithSpaces ?? selectedResult.wpmWithSpaces
          : selectedResult.wpmWithSpaces;

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-label="MS Word টাইপিং ফলাফল"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedResult(null);
            }}
          >
            <div className="w-full max-w-6xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
              {/* Modal Header */}
              <div className="px-5 sm:px-7 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-900">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                      MS Word Results <span className="text-slate-400 font-normal">|</span>{' '}
                      <span className="text-[#185abd] dark:text-blue-400">রেজাল্ট ২০/২০ গতি</span>
                    </h2>
                    <span className="px-2.5 py-0.5 rounded bg-emerald-600 text-white text-xs font-bold">
                      BestType
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                    MS Word মোড · {selectedResult.documentTitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedResult(null)}
                  aria-label="বন্ধ করুন"
                  className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                {/* Prominent Top ফাইনাল রেজাল্ট Bar + Space Mode Toggle */}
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
                      onClick={() => handleChangeSpaceMode('without')}
                      aria-pressed={spaceMode === 'without'}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        spaceMode === 'without'
                          ? 'bg-[#185abd] text-white shadow-xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                      }`}
                    >
                      Without Space
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeSpaceMode('with')}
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

                {/* 3 Side-by-Side Detail Cards */}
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
                            {selectedResult.wpmByWords.toFixed(2)}
                          </span>{' '}
                          <span className="text-xs text-slate-500">
                            ({selectedResult.typedWordCount} শব্দ)
                          </span>
                        </div>
                      </div>
                      {selectedResult.hasComparison ? (
                        <div className="flex items-center gap-2">
                          <Target className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div>
                            <span className="font-semibold">Accuracy:</span>{' '}
                            <span className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                              {(selectedResult.accuracyPct ?? 0).toFixed(2)}%
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Target className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div>
                            <span className="font-semibold">CPM:</span>{' '}
                            <span className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                              {selectedResult.cpm}
                            </span>
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                        <div>
                          <span className="font-semibold">টাইপ (শব্দ):</span>{' '}
                          <span className="font-mono-tabular font-bold text-indigo-700 dark:text-indigo-400">
                            {selectedResult.typedWordCount}
                          </span>
                          <span className="text-xs text-slate-500 ml-2">
                            ({selectedResult.lineCount} লাইন · {selectedResult.paragraphCount} প্যারা)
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
                          {displayWithoutWpm.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pl-6">
                        <span className="font-semibold">With Space :</span>
                        <span className="font-mono-tabular text-base font-bold text-emerald-700 dark:text-emerald-400">
                          {displayWithWpm.toFixed(2)}
                        </span>
                      </div>

                      {selectedResult.hasComparison ||
                      selectedResult.autoChecked ||
                      selectedResult.extraSpaceErrorCount > 0 ? (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <div className="flex items-center gap-1.5">
                              <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                              <span className="font-semibold">ভুল শব্দ:</span>
                              <span className="font-mono-tabular font-bold text-red-600 dark:text-red-400">
                                {selectedResult.wrongWordCount ?? 0}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Percent className="w-4 h-4 text-red-600 shrink-0" />
                              <span className="font-semibold">ভুলের হার:</span>
                              <span
                                className={`font-mono-tabular font-bold ${
                                  (selectedResult.errorPct ?? 0) < 5
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {(selectedResult.errorPct ?? 0).toFixed(2)}%
                              </span>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                                ({selectedResult.wrongWordCount ?? 0} ÷ {selectedResult.typedWordCount} শব্দ)
                              </span>
                            </div>
                          </div>

                          {!selectedResult.hasComparison && (
                            <div className="pl-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                              <span>
                                বানান ভুল:{' '}
                                <strong className="font-mono-tabular text-red-600 dark:text-red-400">
                                  {selectedResult.spellingMistakes?.length ?? 0}
                                </strong>
                              </span>
                              <span>
                                একাধিক স্পেস:{' '}
                                <strong className="font-mono-tabular text-red-600 dark:text-red-400">
                                  {selectedResult.extraSpaceErrorCount}
                                </strong>
                              </span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
                          <span>
                            Character (ছাড়া):{' '}
                            <strong className="font-mono-tabular">{selectedResult.charsWithoutSpaces}</strong>
                          </span>
                          <span>
                            Character (সহ):{' '}
                            <strong className="font-mono-tabular">{selectedResult.charsWithSpaces}</strong>
                          </span>
                        </div>
                      )}

                      {!selectedResult.hasComparison && (
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          {proofreadingId === selectedResult.id ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              <span>বাংলা ও ইংরেজি বানান যাচাই হচ্ছে...</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void runAutoProofread(selectedResult, false)}
                              className="px-2.5 py-1 rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[11px] font-semibold text-blue-700 dark:text-blue-300 inline-flex items-center gap-1 transition-colors"
                            >
                              <Sparkles className="w-3 h-3 shrink-0" />
                              <span>
                                {selectedResult.autoChecked ? 'বানান পুনরায় যাচাই করুন' : 'বানান ও স্পেস যাচাই করুন'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}

                      {!selectedResult.hasComparison && selectedResult.autoCheckError && (
                        <p className="text-[11px] leading-snug text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-lg px-2.5 py-1.5">
                          {selectedResult.autoCheckError}
                        </p>
                      )}

                      <div className="flex items-center gap-2 pt-1.5 border-t border-rose-200/70 dark:border-rose-900/50 text-xs sm:text-[13px]">
                        <Calculator className="w-4 h-4 text-purple-600 shrink-0" />
                        <div>
                          <span className="font-semibold">গণনা:</span>{' '}
                          <span>5 Stroke = 1 Word</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional Reference Sheet Comparison Panel */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 overflow-hidden">
                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      মূল শীটের লেখা মিলিয়ে ভুল যাচাই করুন (ঐচ্ছিক)
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedResult.hasComparison && (
                        <button
                          type="button"
                          onClick={handleClearReferenceCheck}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                        >
                          তুলনা মুছুন
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCompareBox((v) => !v)}
                        className="px-3 py-1 rounded bg-[#185abd] hover:bg-blue-700 text-white text-xs font-semibold"
                      >
                        {showCompareBox ? 'লুকান' : selectedResult.hasComparison ? 'মূল লেখা পরিবর্তন করুন' : 'মূল লেখা দিন'}
                      </button>
                    </div>
                  </div>

                  {showCompareBox && (
                    <form onSubmit={handleRunReferenceCheck} className="px-4 pb-4 space-y-2.5">
                      <textarea
                        rows={4}
                        value={referenceDraft}
                        onChange={(e) => setReferenceDraft(e.target.value)}
                        placeholder="আপনার হাতে থাকা শীট বা মূল অনুচ্ছেদটি এখানে পেস্ট করে 'ভুল যাচাই করুন' বাটনে চাপুন..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 exam-bangla-font"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          ভুল যাচাই করুন
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Comparison or Auto-Proofread + Multi-Space Hints */}
                {modalAnalysis ? (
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
                ) : (selectedResult.autoChecked || modalMultiSpaceHints.length > 0) ? (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-400">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>স্বয়ংক্রিয় বানান ও স্পেস যাচাই:</span>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-400">
                        মোট ভুল: {(selectedResult.spellingMistakes?.length ?? 0) + modalMultiSpaceHints.length}
                      </span>
                    </div>
                    {(selectedResult.spellingMistakes?.length ?? 0) === 0 &&
                    modalMultiSpaceHints.length === 0 ? (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        কোনো বাংলা/ইংরেজি বানান ভুল বা একাধিক স্পেস পাওয়া যায়নি!
                      </p>
                    ) : (
                      <ol className="space-y-1 text-xs text-slate-700 dark:text-slate-300 max-h-40 overflow-y-auto pr-1">
                        {(selectedResult.spellingMistakes ?? []).map((m, idx) => (
                          <li key={`sp-${idx}`} className="leading-relaxed">
                            <span className="font-mono-tabular font-semibold text-red-600 dark:text-red-400 mr-1.5">
                              {idx + 1}.
                            </span>
                            <span className="font-semibold text-red-700 dark:text-red-400">
                              &ldquo;{m.word}&rdquo;
                            </span>{' '}
                            → সঠিক:{' '}
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              &ldquo;{m.suggestion}&rdquo;
                            </span>{' '}
                            <span className="text-slate-500 dark:text-slate-400">({m.reason})</span>
                          </li>
                        ))}
                        {modalMultiSpaceHints.map((msg, idx) => (
                          <li key={`ms-${idx}`} className="leading-relaxed">
                            <span className="font-mono-tabular font-semibold text-red-600 dark:text-red-400 mr-1.5">
                              {(selectedResult.spellingMistakes?.length ?? 0) + idx + 1}.
                            </span>
                            <span>{msg}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                ) : null}

                {/* Typed Text Preview */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    আপনার লেখা:
                  </span>
                  <div
                    dir={selectedResult.language === 'ar' ? 'rtl' : 'ltr'}
                    className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4 sm:p-5 text-base sm:text-[17px] leading-[1.85] max-h-64 overflow-y-auto ${
                      selectedResult.language === 'bn'
                        ? 'exam-bangla-font'
                        : selectedResult.language === 'en'
                          ? "font-[Georgia,Cambria,'Times_New_Roman',serif]"
                          : 'typing-passage'
                    }`}
                  >
                    {modalAnalysis ? (
                      <div className="flex flex-wrap gap-x-1.5 gap-y-0.5">
                        {modalAnalysis.typedWordAnnotations.map((tok, i) => (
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
                        ))}
                      </div>
                    ) : modalInlinePreviewParts ? (
                      <div className="whitespace-pre-wrap text-slate-900 dark:text-slate-100">
                        {modalInlinePreviewParts.map((part) => {
                          if (!part) return null;
                          if (part.kind === 'newline') return <br key={part.key} />;
                          if (part.kind === 'space') return <span key={part.key}>{part.raw}</span>;
                          if (part.kind === 'multispace') {
                            return (
                              <span
                                key={part.key}
                                title={`${part.count}টি একটানা স্পেস — ১টি ভুল`}
                                className="inline-flex items-center px-1 mx-0.5 rounded bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-mono text-[11px] leading-none align-middle"
                              >
                                {'␣'.repeat(Math.min(part.count, 5))}
                              </span>
                            );
                          }
                          if (part.kind === 'mistake') {
                            return (
                              <span
                                key={part.key}
                                title={`সঠিক বানান: ${part.suggestion} (${part.reason})`}
                                className="text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/50 underline decoration-wavy decoration-red-500 rounded-xs px-0.5 font-medium"
                              >
                                {part.raw}
                              </span>
                            );
                          }
                          return <span key={part.key}>{part.raw}</span>;
                        })}
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap text-slate-900 dark:text-slate-100">
                        {selectedResult.typedText}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 sm:px-7 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedResult(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    সব রেজাল্ট তালিকা দেখুন
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadWordDoc(selectedResult.documentTitle, selectedResult.typedText)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>.doc সেভ</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const activeWpm = Math.round(getWordActiveWpm(selectedResult, spaceMode));
                      const accuracyVal = selectedResult.hasComparison
                        ? selectedResult.accuracyPct ?? 100
                        : 100;
                      downloadExamCertificatePng({
                        candidateName: learnerDisplayName,
                        bnWpm: selectedResult.language === 'bn' ? activeWpm : 0,
                        bnAccuracy: selectedResult.language === 'bn' ? accuracyVal : 0,
                        enWpm: selectedResult.language === 'en' ? activeWpm : 0,
                        enAccuracy: selectedResult.language === 'en' ? accuracyVal : 0,
                        passed: getWordPassStatus(selectedResult, spaceMode),
                        dateLabel: new Date(selectedResult.createdAtMs).toLocaleDateString('bn-BD'),
                        strokeBreakdown: {
                          languageLabel: `${getLanguageLabel(selectedResult.language)} (MS Word)`,
                          elapsedLabel: formatExamElapsed(selectedResult.elapsedSeconds),
                          charsWithoutSpaces: selectedResult.charsWithoutSpaces,
                          correctCharsWithoutSpaces:
                            selectedResult.correctCharsWithoutSpaces ?? selectedResult.charsWithoutSpaces,
                          wpmWithoutSpaces: displayWithoutWpm,
                          charsWithSpaces: selectedResult.charsWithSpaces,
                          correctCharsWithSpaces:
                            selectedResult.correctCharsWithSpaces ?? selectedResult.charsWithSpaces,
                          wpmWithSpaces: displayWithWpm,
                        },
                      });
                    }}
                    className="px-4 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>রেজাল্ট কার্ড (PNG)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedResult(null);
                      setEmojiBurst(null);
                      setViewMode('editor');
                      resetDocument(duration, true);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#185abd] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>নতুন করে লিখুন</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pass / Fail Falling Emoji Celebration Overlay (4 emojis) */}
      {emojiBurst && (
        <div
          key={emojiBurst.key}
          aria-hidden="true"
          className="fixed inset-0 z-[70] pointer-events-none overflow-hidden select-none"
        >
          {(emojiBurst.passed
            ? [
                { emoji: '❤️', posClass: 'left-[14%] [animation-delay:0ms] [animation-duration:2600ms]' },
                { emoji: '🥳', posClass: 'left-[37%] [animation-delay:200ms] [animation-duration:2950ms]' },
                { emoji: '💖', posClass: 'left-[62%] [animation-delay:110ms] [animation-duration:2750ms]' },
                { emoji: '🎉', posClass: 'left-[82%] [animation-delay:310ms] [animation-duration:3050ms]' },
              ]
            : [
                { emoji: '😢', posClass: 'left-[14%] [animation-delay:0ms] [animation-duration:2700ms]' },
                { emoji: '😭', posClass: 'left-[37%] [animation-delay:220ms] [animation-duration:3000ms]' },
                { emoji: '💔', posClass: 'left-[62%] [animation-delay:120ms] [animation-duration:2800ms]' },
                { emoji: '😔', posClass: 'left-[82%] [animation-delay:320ms] [animation-duration:3100ms]' },
              ]
          ).map((item, idx) => (
            <span
              key={idx}
              className={`absolute -top-14 text-5xl sm:text-6xl drop-shadow-md animate-exam-emoji-fall ${item.posClass}`}
            >
              {item.emoji}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
