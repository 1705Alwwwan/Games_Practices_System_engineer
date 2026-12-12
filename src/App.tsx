import { useCallback, useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  Play,
  PlusSquare,
  Terminal,
  X,
} from 'lucide-react';
import { DrillArena, SessionMode } from './components/DrillArena';
import { ImageLightbox } from './components/ImageLightbox';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProgressView } from './components/ProgressView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuestionBank } from './components/QuestionBank';
import { QuestionBuilder } from './components/QuestionBuilder';
import { ImageAttachment, Question, UserProgress } from './types';
import {
  createStarterSampleQuestions,
  EMPTY_PROGRESS,
  getStorageUsage,
  loadProgress,
  loadQuestions,
  loadTracks,
  markAppInitialized,
  saveProgress,
  saveQuestions,
  saveTracks,
  StorageQuotaError,
  updateStreakOnAnswer,
} from './utils/storage';

type TabKey = 'drill' | 'bank' | 'builder' | 'progress';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('drill');
  const [questions, setQuestions] = useState<Question[]>(() => loadQuestions());
  const [tracks, setTracks] = useState<string[]>(() => loadTracks());
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());

  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [forcedSingleQuestion, setForcedSingleQuestion] = useState<Question | null>(null);
  const [preferredMode, setPreferredMode] = useState<SessionMode | null>(null);
  const [zoomedImage, setZoomedImage] = useState<ImageAttachment | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const storageUsage = useMemo(() => getStorageUsage(), [questions, tracks, progress]);

  const persistQuestions = useCallback((next: Question[]) => {
    try {
      saveQuestions(next);
      markAppInitialized();
      setQuestions(next);
      setStorageError(null);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      } else {
        setStorageError('Gagal menyimpan data ke penyimpanan lokal browser.');
      }
      throw err;
    }
  }, []);

  const persistTracks = useCallback((next: string[]) => {
    try {
      saveTracks(next);
      setTracks(next);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      }
    }
  }, []);

  const persistProgress = useCallback((next: UserProgress) => {
    try {
      saveProgress(next);
      setProgress(next);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      }
    }
  }, []);

  const handleAddTrack = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || tracks.includes(trimmed)) return;
    persistTracks([...tracks, trimmed]);
  };

  const handleSaveQuestion = (saved: Question, isEditing: boolean) => {
    const next = isEditing
      ? questions.map((q) => (q.id === saved.id ? saved : q))
      : [saved, ...questions];
    persistQuestions(next);
    if (!tracks.includes(saved.track)) {
      persistTracks([...tracks, saved.track]);
    }
    if (isEditing) {
      setEditingQuestion(null);
      setActiveTab('bank');
    }
  };

  const handleEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setActiveTab('builder');
  };

  const handleDuplicateQuestion = (q: Question) => {
    const now = Date.now();
    const copy: Question = {
      ...q,
      id: `q-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: `${q.title} (Salinan)`,
      createdAt: now,
      updatedAt: now,
    };
    persistQuestions([copy, ...questions]);
  };

  const handleDeleteQuestion = (id: string) => {
    const next = questions.filter((q) => q.id !== id);
    persistQuestions(next);
    if (progress.wrongQueueIds.includes(id)) {
      persistProgress({
        ...progress,
        wrongQueueIds: progress.wrongQueueIds.filter((qid) => qid !== id),
      });
    }
  };

  const handleImportQuestions = (
    imported: Question[],
    importedTracks: string[],
    mode: 'merge' | 'replace'
  ) => {
    const mergedTracks = Array.from(new Set([...tracks, ...importedTracks]));
    persistTracks(mergedTracks);

    if (mode === 'replace') {
      persistQuestions(imported);
    } else {
      const existingIds = new Set(questions.map((q) => q.id));
      const deduped = imported.map((q) =>
        existingIds.has(q.id)
          ? { ...q, id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }
          : q
      );
      persistQuestions([...deduped, ...questions]);
    }
  };

  const handleLoadStarterSamples = () => {
    const samples = createStarterSampleQuestions();
    persistQuestions(samples);
  };

  const handleClearAllQuestions = () => {
    persistQuestions([]);
    persistProgress({ ...progress, wrongQueueIds: [] });
  };

  const handleRecordAnswer = (question: Question, isCorrect: boolean, userSummary: string) => {
    const streak = updateStreakOnAnswer(progress);
    const prevTrackStat = progress.trackStats[question.track] || { answered: 0, correct: 0 };

    const nextWrongQueue = isCorrect
      ? progress.wrongQueueIds.filter((id) => id !== question.id)
      : progress.wrongQueueIds.includes(question.id)
      ? progress.wrongQueueIds
      : [question.id, ...progress.wrongQueueIds];

    const nextHistory = [
      {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        questionId: question.id,
        questionTitle: question.title,
        track: question.track,
        type: question.type,
        correct: isCorrect,
        timestamp: Date.now(),
        userAnswerSummary: userSummary,
      },
      ...progress.history,
    ].slice(0, 100);

    persistProgress({
      ...progress,
      streakDays: streak.streakDays,
      lastPracticeDate: streak.lastPracticeDate,
      totalAnswered: progress.totalAnswered + 1,
      totalCorrect: progress.totalCorrect + (isCorrect ? 1 : 0),
      trackStats: {
        ...progress.trackStats,
        [question.track]: {
          answered: prevTrackStat.answered + 1,
          correct: prevTrackStat.correct + (isCorrect ? 1 : 0),
        },
      },
      wrongQueueIds: nextWrongQueue,
      history: nextHistory,
    });
  };

  const handlePracticeSingle = (q: Question) => {
    setForcedSingleQuestion(q);
    setActiveTab('drill');
  };

  const navItems: Array<{ id: TabKey; label: string; icon: typeof Play; badge?: number }> = [
    { id: 'drill', label: 'Latihan', icon: Play },
    { id: 'bank', label: 'Bank Soal', icon: Database, badge: questions.length },
    { id: 'builder', label: editingQuestion ? 'Edit Soal' : 'Buat Soal', icon: PlusSquare },
    {
      id: 'progress',
      label: 'Progres',
      icon: BarChart3,
      badge: progress.wrongQueueIds.length > 0 ? progress.wrongQueueIds.length : undefined,
    },
  ];

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/80 bg-[#0d121c]">
        <div className="px-5 h-16 flex items-center gap-2.5 border-b border-slate-800/80">
          <Terminal className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap">
            InfraDrill
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'builder') setEditingQuestion(null);
                  setActiveTab(item.id);
                }}
                className={`w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <PWAInstallButton />
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {questions.length} soal · {progress.streakDays}h streak
          </div>
        </div>
      </aside>

      {/* Mobile Sticky Top Header (≤ 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#0d121c]/90 backdrop-blur-md border-b border-slate-800/80 px-4 flex items-center justify-between gap-4 pt-safe">
        <div className="flex items-center gap-2 shrink-0">
          <Terminal className="w-5 h-5 text-emerald-400" />
          <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
            InfraDrill
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          {activeTab !== 'builder' && (
            <button
              type="button"
              onClick={() => {
                setEditingQuestion(null);
                setActiveTab('builder');
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-semibold text-slate-950 whitespace-nowrap"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              Buat Soal
            </button>
          )}
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          {storageError && (
            <div
              className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              role="alert"
            >
              <span>{storageError}</span>
              <button
                type="button"
                onClick={() => setStorageError(null)}
                className="text-rose-300 hover:text-white p-1"
                aria-label="Tutup peringatan memori"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'drill' && (
            <DrillArena
              questions={questions}
              tracks={tracks}
              progress={progress}
              forcedSingleQuestion={forcedSingleQuestion}
              preferredMode={preferredMode}
              onClearForcedQuestion={() => setForcedSingleQuestion(null)}
              onClearPreferredMode={() => setPreferredMode(null)}
              onRecordAnswer={handleRecordAnswer}
              onGoToBuilder={() => {
                setEditingQuestion(null);
                setActiveTab('builder');
              }}
              onLoadStarterSamples={handleLoadStarterSamples}
              onZoomImage={setZoomedImage}
            />
          )}

          {activeTab === 'bank' && (
            <QuestionBank
              questions={questions}
              tracks={tracks}
              storageUsage={storageUsage}
              onCreateNew={() => {
                setEditingQuestion(null);
                setActiveTab('builder');
              }}
              onEdit={handleEditQuestion}
              onDuplicate={handleDuplicateQuestion}
              onDelete={handleDeleteQuestion}
              onPracticeSingle={handlePracticeSingle}
              onImportQuestions={handleImportQuestions}
              onLoadStarterSamples={handleLoadStarterSamples}
              onClearAll={handleClearAllQuestions}
            />
          )}

          {activeTab === 'builder' && (
            <QuestionBuilder
              tracks={tracks}
              onAddTrack={handleAddTrack}
              editingQuestion={editingQuestion}
              onSaveQuestion={handleSaveQuestion}
              onCancelEdit={() => {
                setEditingQuestion(null);
                setActiveTab('bank');
              }}
              onZoomImage={setZoomedImage}
            />
          )}

          {activeTab === 'progress' && (
            <ProgressView
              progress={progress}
              questions={questions}
              tracks={tracks}
              storageUsage={storageUsage}
              onStartReviewQueue={() => {
                setPreferredMode('review');
                setActiveTab('drill');
              }}
              onResetProgress={() => persistProgress({ ...EMPTY_PROGRESS })}
            />
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0d121c]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
        aria-label="Navigasi bawah mobile"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'builder') setEditingQuestion(null);
                  setActiveTab(item.id);
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <OfflineIndicator />
      <ImageLightbox image={zoomedImage} onClose={() => setZoomedImage(null)} />
    </div>
  );
}
