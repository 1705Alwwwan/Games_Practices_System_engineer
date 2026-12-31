import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  GripVertical,
  HelpCircle,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { ImageAttachment, Question, QuestionType, UserProgress } from '../types';
import { evaluateSyntaxAnswer } from '../utils/storage';
import { ResilientImagePreview } from './ImageLightbox';

interface DrillArenaProps {
  isAdmin: boolean;
  questions: Question[];
  tracks: string[];
  progress: UserProgress;
  forcedSingleQuestion: Question | null;
  preferredMode: SessionMode | null;
  homeResetSignal?: number;
  onClearForcedQuestion: () => void;
  onClearPreferredMode: () => void;
  onRecordAnswer: (question: Question, isCorrect: boolean, userSummary: string) => void;
  onGoToBuilder: () => void;
  onLoadStarterSamples: () => void;
  onZoomImage: (img: ImageAttachment) => void;
}

export type SessionMode = 'random' | 'sequential' | 'review';

interface SessionResultItem {
  question: Question;
  isCorrect: boolean;
  userAnswerSummary: string;
}

const QUICK_KEYS = ['-', '--', '/', '|', '\\', ':', '=', '_', '"', "'", '~', '*', '$'];

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildShuffledOrdering(steps: string[]): string[] {
  if (steps.length <= 1) return [...steps];
  let shuffled = shuffleArray(steps);
  let attempts = 0;
  while (attempts < 5 && shuffled.every((val, idx) => val === steps[idx])) {
    shuffled = shuffleArray(steps);
    attempts++;
  }
  return shuffled;
}

export const DrillArena: React.FC<DrillArenaProps> = ({
  isAdmin,
  questions,
  tracks,
  progress,
  forcedSingleQuestion,
  preferredMode,
  homeResetSignal = 0,
  onClearForcedQuestion,
  onClearPreferredMode,
  onRecordAnswer,
  onGoToBuilder,
  onLoadStarterSamples,
  onZoomImage,
}) => {
  // Setup states
  const [filterTrack, setFilterTrack] = useState<string>('ALL');
  const [filterType, setFilterType] = useState<QuestionType | 'ALL'>('ALL');
  const [sessionMode, setSessionMode] = useState<SessionMode>('random');
  const [questionLimit, setQuestionLimit] = useState<number>(10);

  // Active drill state
  const [sessionQueue, setSessionQueue] = useState<Question[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionResults, setSessionResults] = useState<SessionResultItem[]>([]);
  const [isSummary, setIsSummary] = useState(false);

  // Per-question answer state
  const [showHint, setShowHint] = useState(false);
  const [syntaxCommands, setSyntaxCommands] = useState<string[]>([]);
  const [syntaxInput, setSyntaxInput] = useState('');
  const [orderingItems, setOrderingItems] = useState<string[]>([]);
  const [selectedTapStep, setSelectedTapStep] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [selectedMcq, setSelectedMcq] = useState<number | null>(null);

  const [submittedState, setSubmittedState] = useState<{
    isCorrect: boolean;
    detailNote: string;
  } | null>(null);

  const syntaxInputRef = useRef<HTMLInputElement>(null);

  const reviewQuestions = useMemo(
    () => questions.filter((q) => progress.wrongQueueIds.includes(q.id)),
    [questions, progress.wrongQueueIds]
  );

  React.useEffect(() => {
    if (preferredMode) {
      setSessionMode(preferredMode);
      setSessionQueue(null);
      setIsSummary(false);
      onClearPreferredMode();
    }
  }, [preferredMode, onClearPreferredMode]);

  const matchingPool = useMemo(() => {
    const base = sessionMode === 'review' ? reviewQuestions : questions;
    return base.filter((q) => {
      if (filterTrack !== 'ALL' && q.track !== filterTrack) return false;
      if (filterType !== 'ALL' && q.type !== filterType) return false;
      return true;
    });
  }, [questions, reviewQuestions, sessionMode, filterTrack, filterType]);

  React.useEffect(() => {
    if (homeResetSignal > 0) {
      setSessionQueue(null);
      setIsSummary(false);
      setSubmittedState(null);
    }
  }, [homeResetSignal]);

  const initQuestionState = (q: Question) => {
    setShowHint(false);
    setSyntaxCommands([]);
    setSyntaxInput('');
    setSelectedMcq(null);
    setSelectedTapStep(null);
    setDragIndex(null);
    setSubmittedState(null);
    if (q.type === 'ordering' && q.orderingConfig) {
      setOrderingItems(buildShuffledOrdering(q.orderingConfig.steps));
    } else {
      setOrderingItems([]);
    }
  };

  // Start forced single question if triggered from QuestionBank
  React.useEffect(() => {
    if (forcedSingleQuestion) {
      setSessionQueue([forcedSingleQuestion]);
      setCurrentIndex(0);
      setSessionResults([]);
      setIsSummary(false);
      initQuestionState(forcedSingleQuestion);
      onClearForcedQuestion();
    }
  }, [forcedSingleQuestion, onClearForcedQuestion]);

  const startSession = (overrideQueue?: Question[]) => {
    const pool = overrideQueue || matchingPool;
    if (pool.length === 0) return;

    const ordered = sessionMode === 'sequential' ? [...pool] : shuffleArray(pool);
    const sliced = overrideQueue ? ordered : ordered.slice(0, Math.min(questionLimit, ordered.length));

    setSessionQueue(sliced);
    setCurrentIndex(0);
    setSessionResults([]);
    setIsSummary(false);
    initQuestionState(sliced[0]);
  };

  const activeQuestion = sessionQueue ? sessionQueue[currentIndex] : null;

  const insertQuickKey = (token: string) => {
    const el = syntaxInputRef.current;
    if (!el) {
      setSyntaxInput((prev) => prev + token);
      return;
    }
    const start = el.selectionStart ?? syntaxInput.length;
    const end = el.selectionEnd ?? syntaxInput.length;
    const nextVal = syntaxInput.slice(0, start) + token + syntaxInput.slice(end);
    setSyntaxInput(nextVal);
    requestAnimationFrame(() => {
      el.focus();
      const caret = start + token.length;
      el.setSelectionRange(caret, caret);
    });
  };

  const commitSyntaxLine = () => {
    if (submittedState) return;
    const line = syntaxInput.trim();
    if (!line) {
      syntaxInputRef.current?.focus();
      return;
    }
    setSyntaxCommands((prev) => [...prev, line]);
    setSyntaxInput('');
    requestAnimationFrame(() => {
      syntaxInputRef.current?.focus();
    });
  };

  const removeSyntaxLine = (index: number) => {
    if (submittedState) return;
    setSyntaxCommands((prev) => prev.filter((_, idx) => idx !== index));
    syntaxInputRef.current?.focus();
  };

  const editSyntaxLine = (index: number) => {
    if (submittedState) return;
    const target = syntaxCommands[index];
    if (target === undefined) return;
    setSyntaxCommands((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      if (syntaxInput.trim()) {
        next.push(syntaxInput.trim());
      }
      return next;
    });
    setSyntaxInput(target);
    requestAnimationFrame(() => {
      syntaxInputRef.current?.focus();
    });
  };

  const moveOrderingItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= orderingItems.length || fromIdx === toIdx) return;
    const next = [...orderingItems];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setOrderingItems(next);
    setSelectedTapStep(null);
  };

  const handleTapStep = (idx: number) => {
    if (submittedState) return;
    if (selectedTapStep === null) {
      setSelectedTapStep(idx);
    } else if (selectedTapStep === idx) {
      setSelectedTapStep(null);
    } else {
      const next = [...orderingItems];
      [next[selectedTapStep], next[idx]] = [next[idx], next[selectedTapStep]];
      setOrderingItems(next);
      setSelectedTapStep(null);
    }
  };

  const handleSubmitAnswer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeQuestion || submittedState) return;

    let isCorrect = false;
    let detailNote = '';
    let userSummary = '';

    if (activeQuestion.type === 'syntax' && activeQuestion.syntaxConfig) {
      const allLines = [...syntaxCommands, syntaxInput.trim()].filter(Boolean);
      const combinedInput = allLines.join('\n');
      const result = evaluateSyntaxAnswer(combinedInput, activeQuestion.syntaxConfig);
      isCorrect = result.isCorrect;
      userSummary = allLines.length > 0 ? allLines.join(' ; ') : '(kosong)';
      if (isCorrect) {
        detailNote =
          result.matchedVia === 'primary'
            ? 'Cocok persis dengan sintaks utama.'
            : result.matchedVia === 'alias'
            ? 'Cocok dengan salah satu variasi/alias jawaban valid.'
            : 'Memenuhi seluruh keyword/flag wajib yang ditentukan.';
      } else if (result.missingKeywords.length > 0) {
        detailNote = `Keyword/flag wajib belum terpenuhi: ${result.missingKeywords.join(', ')}`;
      } else {
        detailNote = 'Sintaks belum sesuai dengan kunci jawaban atau alias yang terdaftar.';
      }
    } else if (activeQuestion.type === 'ordering' && activeQuestion.orderingConfig) {
      const target = activeQuestion.orderingConfig.steps;
      isCorrect =
        orderingItems.length === target.length &&
        orderingItems.every((step, idx) => step === target[idx]);
      userSummary = orderingItems.map((s, i) => `${i + 1}. ${s}`).join(' → ');
      detailNote = isCorrect
        ? 'Seluruh urutan langkah prosedur sudah tepat.'
        : 'Urutan langkah belum sesuai dengan prosedur yang ditentukan.';
    } else if (activeQuestion.type === 'mcq' && activeQuestion.mcqConfig) {
      if (selectedMcq === null) return;
      isCorrect = selectedMcq === activeQuestion.mcqConfig.correctIndex;
      userSummary = activeQuestion.mcqConfig.options[selectedMcq] || '';
      detailNote = isCorrect
        ? 'Pilihan jawaban tepat.'
        : `Jawaban yang benar adalah opsi ${String.fromCharCode(65 + activeQuestion.mcqConfig.correctIndex)}.`;
    }

    setSubmittedState({ isCorrect, detailNote });
    setSessionResults((prev) => [
      ...prev,
      { question: activeQuestion, isCorrect, userAnswerSummary: userSummary },
    ]);
    onRecordAnswer(activeQuestion, isCorrect, userSummary);
  };

  const handleNextQuestion = () => {
    if (!sessionQueue) return;
    const nextIdx = currentIndex + 1;
    if (nextIdx >= sessionQueue.length) {
      setIsSummary(true);
    } else {
      setCurrentIndex(nextIdx);
      initQuestionState(sessionQueue[nextIdx]);
    }
  };

  // 1. Empty Bank Onboarding
  if (questions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-6">
        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-6 sm:p-10 text-center">
          <Terminal className="w-10 h-10 text-emerald-400 mx-auto" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-100">
            {isAdmin ? 'Bank Soal Masih Kosong' : 'Belum Ada Paket Soal Tersedia'}
          </h1>
          <p className="mt-2.5 text-sm text-slate-400 leading-relaxed max-w-lg mx-auto">
            {isAdmin
              ? 'Belum ada soal tersimpan di IndexedDB. Buat soal CLI/PowerShell, urutan prosedur, atau pilihan ganda baru untuk dipublikasikan ke Visitor.'
              : 'Admin belum mempublikasikan soal latihan pada perangkat ini. Silakan login sebagai Admin untuk menambahkan soal baru.'}
          </p>
          {isAdmin && (
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={onGoToBuilder}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 text-sm font-semibold text-slate-950 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Buat Soal Pertama
              </button>
              <button
                type="button"
                onClick={onLoadStarterSamples}
                className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#161f30] hover:bg-slate-800 px-5 text-sm font-medium text-slate-200 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Muat 3 Contoh Soal Awal
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Session Summary Screen
  if (isSummary && sessionQueue) {
    const total = sessionResults.length;
    const correctCount = sessionResults.filter((r) => r.isCorrect).length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const missedQuestions = sessionResults.filter((r) => !r.isCorrect).map((r) => r.question);

    const trackBreakdown = sessionResults.reduce<Record<string, { total: number; correct: number }>>(
      (acc, item) => {
        const key = item.question.track;
        if (!acc[key]) acc[key] = { total: 0, correct: 0 };
        acc[key].total += 1;
        if (item.isCorrect) acc[key].correct += 1;
        return acc;
      },
      {}
    );

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <p className="text-xs font-medium text-emerald-400">Sesi Latihan Selesai</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-100">Ringkasan Skor & Akurasi</h1>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-3xl font-bold font-mono text-slate-100">{accuracy}%</div>
              <div className="text-xs text-slate-400">
                {correctCount} benar dari {total} soal
              </div>
            </div>
          </div>

          {/* Per-category accuracy breakdown */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 pb-5 border-b border-slate-800">
            {Object.entries(trackBreakdown).map(([trackName, stat]) => {
              const pct = Math.round((stat.correct / stat.total) * 100);
              return (
                <div key={trackName} className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200 truncate">{trackName}</span>
                    <span className="font-mono text-emerald-400 tabular-nums shrink-0">
                      {stat.correct}/{stat.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 divide-y divide-slate-800/70">
            {sessionResults.map((res, idx) => (
              <div key={`${res.question.id}-${idx}`} className="py-3.5 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>{res.question.track}</span>
                    <span aria-hidden="true">·</span>
                    <span className={res.isCorrect ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
                      {res.isCorrect ? 'Benar' : 'Perlu Diulang'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-medium text-slate-100">{res.question.title}</p>
                  <p className="mt-1 text-xs font-mono text-slate-400 truncate">
                    Jawaban Anda: {res.userAnswerSummary}
                  </p>
                </div>
                {res.isCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-1" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-1" />
                )}
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {missedQuestions.length > 0 && (
              <button
                type="button"
                onClick={() => startSession(missedQuestions)}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-5 text-sm font-semibold text-slate-950 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Ulangi {missedQuestions.length} Soal Salah
              </button>
            )}
            <button
              type="button"
              onClick={() => startSession(sessionQueue)}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#161f30] hover:bg-slate-800 px-5 text-sm font-medium text-slate-100 transition-colors"
            >
              <RotateCcw className="w-4 h-4 text-emerald-400" />
              Ulangi Tes Ini
            </button>
            <button
              type="button"
              onClick={() => {
                setSessionQueue(null);
                setIsSummary(false);
              }}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 text-sm font-semibold text-slate-950 transition-colors"
            >
              Pilih Paket Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Active Question Arena
  if (activeQuestion && sessionQueue) {
    const canSubmit =
      activeQuestion.type === 'syntax'
        ? syntaxCommands.length > 0 || syntaxInput.trim().length > 0
        : activeQuestion.type === 'ordering'
        ? orderingItems.length > 0
        : selectedMcq !== null;

    return (
      <div className="max-w-3xl mx-auto space-y-5 pb-6">
        {/* Progress & Exit Bar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
            <span className="font-mono font-semibold text-slate-200">
              Soal {currentIndex + 1} / {sessionQueue.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400 font-medium">{activeQuestion.track}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeQuestion.type === 'syntax'
                ? 'Syntax / CLI Recall'
                : activeQuestion.type === 'ordering'
                ? 'Procedure Ordering'
                : 'Multiple Choice'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setSessionQueue(null);
              setIsSummary(false);
            }}
            className="min-h-[40px] px-3 rounded-lg border border-slate-800 text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            Akhiri Sesi
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-200"
            style={{ width: `${((currentIndex + (submittedState ? 1 : 0)) / sessionQueue.length) * 100}%` }}
          />
        </div>

        {/* Question & Scenario Block */}
        <article className="rounded-2xl border border-slate-800 bg-[#121824] p-5 sm:p-6 space-y-4">
          <h1 className="text-lg sm:text-xl font-bold text-slate-100 leading-snug text-balance">
            {activeQuestion.title}
          </h1>

          {activeQuestion.scenario && (
            <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed whitespace-pre-line">
              {activeQuestion.scenario}
            </p>
          )}

          {activeQuestion.questionImage && (
            <ResilientImagePreview
              image={activeQuestion.questionImage}
              onZoom={onZoomImage}
            />
          )}

          {activeQuestion.hint && (
            <div>
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200"
              >
                <HelpCircle className="w-4 h-4" />
                {showHint ? 'Sembunyikan Petunjuk' : 'Lihat Petunjuk'}
              </button>
              {showHint && (
                <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs sm:text-sm text-amber-100">
                  {activeQuestion.hint}
                </p>
              )}
            </div>
          )}
        </article>

        {/* Interactive Answer Input */}
        <form onSubmit={handleSubmitAnswer} className="space-y-4">
          {activeQuestion.type === 'syntax' && (
            <div className="rounded-2xl border border-slate-800 bg-[#0d121c] p-4 sm:p-5 space-y-3">
              {/* Mobile-friendly CLI/PowerShell Quick Keys */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs text-slate-400">Tombol Simbol Cepat (Quick-Keys)</span>
                  {syntaxCommands.length > 0 && !submittedState && (
                    <button
                      type="button"
                      onClick={() => {
                        setSyntaxCommands([]);
                        syntaxInputRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-300 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Bersihkan
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_KEYS.map((keyChar) => (
                    <button
                      key={keyChar}
                      type="button"
                      disabled={Boolean(submittedState)}
                      onClick={() => insertQuickKey(keyChar)}
                      className="min-h-[44px] min-w-[42px] px-2.5 rounded-lg border border-slate-700/90 bg-[#151d2c] hover:bg-slate-800 active:scale-95 font-mono text-sm font-semibold text-emerald-300 transition-transform disabled:opacity-40"
                    >
                      {keyChar}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={Boolean(submittedState) || !syntaxInput.trim()}
                    onClick={commitSyntaxLine}
                    className="min-h-[44px] px-3.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 font-mono text-xs font-semibold text-emerald-200 transition-transform disabled:opacity-40"
                    title="Masukkan perintah ke shell (baris baru)"
                  >
                    Enter ↵
                  </button>
                </div>
              </div>

              {/* Interactive Multi-Line Shell Buffer */}
              <div
                className="rounded-xl border border-slate-700 bg-[#080b11] p-3 sm:p-3.5 space-y-2 focus-within:border-emerald-500 transition-colors"
                onClick={() => {
                  if (!submittedState) syntaxInputRef.current?.focus();
                }}
              >
                {syntaxCommands.length > 0 && (
                  <div className="space-y-1.5 pb-1.5 border-b border-slate-800/80">
                    {syntaxCommands.map((cmd, idx) => (
                      <div
                        key={`${idx}-${cmd}`}
                        className="group flex items-start justify-between gap-2 font-mono text-sm"
                      >
                        <button
                          type="button"
                          disabled={Boolean(submittedState)}
                          onClick={(e) => {
                            e.stopPropagation();
                            editSyntaxLine(idx);
                          }}
                          title={submittedState ? undefined : 'Klik untuk mengedit baris ini'}
                          className="flex items-start gap-2.5 text-left min-w-0 flex-1 text-slate-200 hover:text-white disabled:hover:text-slate-200"
                        >
                          <span className="font-bold text-emerald-500/80 select-none shrink-0">
                            {activeQuestion.track.toLowerCase().includes('windows') ? 'PS>' : '$'}
                          </span>
                          <span className="break-all">{cmd}</span>
                        </button>
                        {!submittedState && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSyntaxLine(idx);
                            }}
                            className="text-slate-500 hover:text-rose-400 p-1 shrink-0"
                            aria-label="Hapus baris perintah"
                            title="Hapus baris ini"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {(!submittedState || syntaxInput.trim().length > 0 || syntaxCommands.length === 0) && (
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-emerald-400 select-none shrink-0">
                      {activeQuestion.track.toLowerCase().includes('windows') ? 'PS>' : '$'}
                    </span>
                    <input
                      ref={syntaxInputRef}
                      type="text"
                      value={syntaxInput}
                      onChange={(e) => setSyntaxInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (e.ctrlKey || e.metaKey) {
                            if (syntaxCommands.length > 0 || syntaxInput.trim().length > 0) {
                              handleSubmitAnswer();
                            }
                          } else {
                            commitSyntaxLine();
                          }
                        }
                      }}
                      disabled={Boolean(submittedState)}
                      autoCapitalize="none"
                      autoCorrect="off"
                      autoComplete="off"
                      spellCheck={false}
                      enterKeyHint="enter"
                      placeholder={
                        syntaxCommands.length > 0
                          ? 'Ketik perintah berikutnya lalu tekan Enter...'
                          : 'Ketik perintah lalu tekan Enter untuk baris baru...'
                      }
                      className="w-full min-h-[40px] bg-transparent font-mono text-sm sm:text-base text-slate-100 placeholder:text-slate-600 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {!submittedState && (
                <p className="text-xs text-slate-500">
                  Tekan <kbd className="font-mono text-slate-400">Enter</kbd> untuk memasukkan perintah ke shell tanpa mengirim jawaban. Klik <strong className="text-slate-400 font-medium">Periksa Jawaban</strong> (atau <kbd className="font-mono text-slate-400">Ctrl+Enter</kbd>) jika sudah selesai.
                </p>
              )}
            </div>
          )}

          {activeQuestion.type === 'ordering' && (
            <div className="rounded-2xl border border-slate-800 bg-[#121824] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-400">
                  Susun langkah dari atas ke bawah: ketuk dua langkah untuk menukar posisi, gunakan tombol panah, atau seret (drag).
                </p>
                {!submittedState && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeQuestion.orderingConfig) {
                        setOrderingItems(buildShuffledOrdering(activeQuestion.orderingConfig.steps));
                        setSelectedTapStep(null);
                      }
                    }}
                    className="text-xs font-medium text-slate-400 hover:text-slate-200 inline-flex items-center gap-1"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Acak Ulang
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {orderingItems.map((stepText, idx) => {
                  const isSelected = selectedTapStep === idx;
                  return (
                    <div
                      key={`${stepText}-${idx}`}
                      draggable={!submittedState}
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null && !submittedState) {
                          moveOrderingItem(dragIndex, idx);
                          setDragIndex(null);
                        }
                      }}
                      className={`flex items-center gap-2 rounded-xl border p-2.5 sm:p-3 transition-colors ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-slate-800 bg-[#0b0f17] hover:border-slate-700'
                      }`}
                    >
                      <span className="hidden sm:flex text-slate-600 cursor-grab px-1">
                        <GripVertical className="w-4 h-4" />
                      </span>

                      <button
                        type="button"
                        disabled={Boolean(submittedState)}
                        onClick={() => handleTapStep(idx)}
                        className="flex-1 min-h-[44px] text-left flex items-center gap-3 px-1.5"
                      >
                        <span className="w-7 h-7 rounded-lg bg-[#161f30] border border-slate-700 flex items-center justify-center font-mono text-xs font-semibold text-slate-300 tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-sm text-slate-100 leading-snug">{stepText}</span>
                      </button>

                      {!submittedState && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveOrderingItem(idx, idx - 1)}
                            disabled={idx === 0}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#121824] text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                            aria-label="Geser ke atas"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveOrderingItem(idx, idx + 1)}
                            disabled={idx === orderingItems.length - 1}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#121824] text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                            aria-label="Geser ke bawah"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeQuestion.type === 'mcq' && activeQuestion.mcqConfig && (
            <div className="space-y-2.5">
              {activeQuestion.mcqConfig.options.map((opt, idx) => {
                const isSelected = selectedMcq === idx;
                const isAnswer = submittedState && idx === activeQuestion.mcqConfig!.correctIndex;
                const isWrongSelected = submittedState && isSelected && !isAnswer;

                let stateClass =
                  'border-slate-800 bg-[#121824] text-slate-200 hover:border-slate-700';
                if (isAnswer) {
                  stateClass = 'border-emerald-500 bg-emerald-500/15 text-emerald-100';
                } else if (isWrongSelected) {
                  stateClass = 'border-rose-500 bg-rose-500/15 text-rose-100';
                } else if (isSelected) {
                  stateClass = 'border-emerald-500/70 bg-emerald-500/10 text-slate-100';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(submittedState)}
                    onClick={() => setSelectedMcq(idx)}
                    className={`w-full min-h-[52px] rounded-xl border px-4 py-3 text-left flex items-center gap-3.5 transition-colors ${stateClass}`}
                  >
                    <span className="w-8 h-8 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center font-mono text-xs font-bold shrink-0">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="text-sm sm:text-[15px] leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!submittedState && (
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-6 text-sm font-semibold text-slate-950 transition-colors"
            >
              Periksa Jawaban
            </button>
          )}
        </form>

        {/* Post-Answer Evaluation & Explanation */}
        {submittedState && (
          <section
            className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
              submittedState.isCorrect
                ? 'border-emerald-500/40 bg-emerald-500/5'
                : 'border-rose-500/40 bg-rose-500/5'
            }`}
          >
            <div className="flex items-start gap-3">
              {submittedState.isCorrect ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div>
                <h2
                  className={`text-base font-bold ${
                    submittedState.isCorrect ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {submittedState.isCorrect ? 'Jawaban Tepat' : 'Perlu Diperbaiki'}
                </h2>
                <p className="mt-1 text-sm text-slate-300">{submittedState.detailNote}</p>
              </div>
            </div>

            {/* Expected Answer Display */}
            <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-400">Kunci Jawaban</div>
              {activeQuestion.type === 'syntax' && activeQuestion.syntaxConfig && (
                <div className="space-y-1.5">
                  <pre className="font-mono text-sm text-emerald-300 whitespace-pre-wrap break-all">
                    {activeQuestion.syntaxConfig.primaryAnswer}
                  </pre>
                  {activeQuestion.syntaxConfig.acceptedAliases.length > 0 && (
                    <p className="text-xs text-slate-400 font-mono">
                      Alias valid: {activeQuestion.syntaxConfig.acceptedAliases.join(' | ')}
                    </p>
                  )}
                </div>
              )}
              {activeQuestion.type === 'ordering' && activeQuestion.orderingConfig && (
                <ol className="space-y-1.5 text-sm text-slate-200 list-decimal list-inside">
                  {activeQuestion.orderingConfig.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              )}
              {activeQuestion.type === 'mcq' && activeQuestion.mcqConfig && (
                <p className="text-sm font-medium text-emerald-300">
                  {String.fromCharCode(65 + activeQuestion.mcqConfig.correctIndex)}.{' '}
                  {activeQuestion.mcqConfig.options[activeQuestion.mcqConfig.correctIndex]}
                </p>
              )}
            </div>

            {/* Explanation Text & Image */}
            {(activeQuestion.explanation || activeQuestion.explanationImage) && (
              <div className="space-y-3 pt-1">
                {activeQuestion.explanation && (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-400">Pembahasan</div>
                    <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                      {activeQuestion.explanation}
                    </p>
                  </div>
                )}
                {activeQuestion.explanationImage && (
                  <ResilientImagePreview
                    image={activeQuestion.explanationImage}
                    onZoom={onZoomImage}
                  />
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleNextQuestion}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 text-sm font-semibold text-slate-950 transition-colors"
            >
              {currentIndex + 1 >= sessionQueue.length ? 'Lihat Ringkasan Sesi' : 'Soal Berikutnya'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        )}
      </div>
    );
  }

  // 4. Session Configuration View
  return (
    <div className="space-y-8 max-w-4xl">
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">
          Mulai Sesi Latihan
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Pilih fokus kategori, mode soal, atau ulangi antrean soal yang sebelumnya salah dijawab.
        </p>
      </div>

      {/* Quick Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Bank Soal</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-100">
            {questions.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Antrean Salah</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-300">
            {reviewQuestions.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Streak Harian</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-400">
            {progress.streakDays} hari
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-4">
          <div className="text-xs text-slate-400">Akurasi Total</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-100">
            {progress.totalAnswered > 0
              ? `${Math.round((progress.totalCorrect / progress.totalAnswered) * 100)}%`
              : '—'}
          </div>
        </div>
      </div>

      {/* Session Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#121824] p-5 sm:p-6 space-y-6">
        <div className="space-y-2.5">
          <label className="block text-sm font-semibold text-slate-200">Mode Antrean Soal</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'random' as SessionMode, label: 'Acak Soal', desc: 'Urutan acak dari bank soal' },
              { id: 'sequential' as SessionMode, label: 'Berurutan', desc: 'Sesuai urutan tersimpan' },
              {
                id: 'review' as SessionMode,
                label: `Review Queue (${reviewQuestions.length})`,
                desc: 'Fokus soal yang pernah salah',
              },
            ].map((m) => {
              const active = sessionMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSessionMode(m.id)}
                  className={`min-h-[48px] text-left rounded-xl border p-3.5 transition-colors ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-500/10 text-slate-100'
                      : 'border-slate-800 bg-[#0b0f17] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-semibold">{m.label}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{m.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="drill-track" className="block text-sm font-semibold text-slate-200 mb-2">
              Kategori (Track)
            </label>
            <select
              id="drill-track"
              value={filterTrack}
              onChange={(e) => setFilterTrack(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Semua Kategori ({questions.length})</option>
              {tracks.map((tr) => {
                const count = questions.filter((q) => q.track === tr).length;
                return (
                  <option key={tr} value={tr}>
                    {tr} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="drill-type" className="block text-sm font-semibold text-slate-200 mb-2">
              Tipe Soal
            </label>
            <select
              id="drill-type"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as QuestionType | 'ALL')}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="syntax">Syntax / CLI Recall</option>
              <option value="ordering">Procedure Ordering</option>
              <option value="mcq">Multiple Choice</option>
            </select>
          </div>

          <div>
            <label htmlFor="drill-limit" className="block text-sm font-semibold text-slate-200 mb-2">
              Jumlah Soal Maksimal
            </label>
            <select
              id="drill-limit"
              value={questionLimit}
              onChange={(e) => setQuestionLimit(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              <option value={5}>5 Soal</option>
              <option value={10}>10 Soal</option>
              <option value={20}>20 Soal</option>
              <option value={999}>Semua Soal Cocok</option>
            </select>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-slate-800/80">
          <div className="text-sm text-slate-300 tabular-nums">
            {matchingPool.length > 0 ? (
              <span>
                Tersedia <strong className="text-emerald-400 font-mono">{matchingPool.length}</strong> soal siap dilatih.
              </span>
            ) : (
              <span className="text-amber-300">
                {sessionMode === 'review'
                  ? 'Antrean review salah kosong. Semua soal sudah terjawab benar atau belum ada yang salah.'
                  : 'Tidak ada soal yang cocok dengan kombinasi filter ini.'}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={matchingPool.length === 0}
            onClick={() => startSession()}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-6 text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            Mulai Latihan
          </button>
        </div>
      </div>
    </div>
  );
};
