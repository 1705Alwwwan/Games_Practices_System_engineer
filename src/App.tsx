import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Database,
  FolderOpen,
  Lock,
  LogOut,
  Play,
  PlusSquare,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { AdminLoginModal } from './components/AdminLoginModal';
import { DrillArena, SessionMode } from './components/DrillArena';
import { ImageLightbox } from './components/ImageLightbox';
import { NotesStorage } from './components/NotesStorage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProgressView } from './components/ProgressView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QuestionBank } from './components/QuestionBank';
import { QuestionBuilder } from './components/QuestionBuilder';
import { ImageAttachment, NoteEntry, Question, StorageUsageInfo, UserProgress } from './types';
import { isAdminSessionActive, setAdminSessionActive } from './utils/auth';
import {
  createStarterSampleQuestions,
  EMPTY_PROGRESS,
  getStorageUsage,
  hydrateAppData,
  saveNotes,
  saveProgress,
  saveQuestions,
  saveTracks,
  StorageQuotaError,
  updateStreakOnAnswer,
} from './utils/storage';

type TabKey = 'drill' | 'notes' | 'progress' | 'bank' | 'builder';

export default function App() {
  const [isHydrated, setIsHydrated] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => isAdminSessionActive());
  const [showLoginModal, setShowLoginModal] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    isAdminSessionActive() ? 'bank' : 'drill'
  );

  const [questions, setQuestions] = useState<Question[]>([]);
  const [tracks, setTracks] = useState<string[]>([]);
  const [progress, setProgress] = useState<UserProgress>(EMPTY_PROGRESS);
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [storageUsage, setStorageUsage] = useState<StorageUsageInfo>({
    usedBytes: 0,
    estimatedLimitBytes: 250 * 1024 * 1024,
    percentUsed: 0,
  });

  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [forcedSingleQuestion, setForcedSingleQuestion] = useState<Question | null>(null);
  const [preferredMode, setPreferredMode] = useState<SessionMode | null>(null);
  const [homeResetSignal, setHomeResetSignal] = useState(0);
  const [zoomedImage, setZoomedImage] = useState<ImageAttachment | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  const handleGoHome = useCallback(() => {
    setEditingQuestion(null);
    setActiveTab('drill');
    setHomeResetSignal((n) => n + 1);
  }, []);

  useEffect(() => {
    let active = true;
    hydrateAppData().then((data) => {
      if (!active) return;
      setQuestions(data.questions);
      setTracks(data.tracks);
      setProgress(data.progress);
      setNotes(data.notes);
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    let active = true;
    getStorageUsage(questions, tracks, progress, notes).then((usage) => {
      if (active) setStorageUsage(usage);
    });
    return () => {
      active = false;
    };
  }, [isHydrated, questions, tracks, progress, notes]);

  // Route protection: force non-admin users out of Admin-only tabs
  useEffect(() => {
    if (!isAdmin && (activeTab === 'bank' || activeTab === 'builder')) {
      setActiveTab('drill');
      setEditingQuestion(null);
    }
  }, [isAdmin, activeTab]);

  const persistQuestions = useCallback(async (next: Question[]) => {
    try {
      await saveQuestions(next);
      setQuestions(next);
      setStorageError(null);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      } else {
        setStorageError('Gagal menyimpan data ke penyimpanan IndexedDB.');
      }
      throw err;
    }
  }, []);

  const persistTracks = useCallback(async (next: string[]) => {
    try {
      await saveTracks(next);
      setTracks(next);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      }
    }
  }, []);

  const persistProgress = useCallback(async (next: UserProgress) => {
    try {
      await saveProgress(next);
      setProgress(next);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      }
    }
  }, []);

  const persistNotes = useCallback(async (next: NoteEntry[]) => {
    try {
      await saveNotes(next);
      setNotes(next);
      setStorageError(null);
    } catch (err) {
      if (err instanceof StorageQuotaError) {
        setStorageError(err.message);
      } else {
        setStorageError('Gagal menyimpan catatan ke IndexedDB.');
      }
      throw err;
    }
  }, []);

  const handleLoginSuccess = () => {
    setAdminSessionActive(true);
    setIsAdmin(true);
    setShowLoginModal(false);
    setActiveTab('bank');
  };

  const handleLogout = () => {
    setAdminSessionActive(false);
    setIsAdmin(false);
    setEditingQuestion(null);
    if (activeTab === 'bank' || activeTab === 'builder') {
      setActiveTab('drill');
    }
  };

  const handleAddTrack = (name: string) => {
    if (!isAdmin) return;
    const trimmed = name.trim();
    if (!trimmed || tracks.includes(trimmed)) return;
    void persistTracks([...tracks, trimmed]);
  };

  const handleSaveQuestion = async (saved: Question, isEditing: boolean) => {
    if (!isAdmin) return;
    const next = isEditing
      ? questions.map((q) => (q.id === saved.id ? saved : q))
      : [saved, ...questions];
    await persistQuestions(next);
    if (!tracks.includes(saved.track)) {
      await persistTracks([...tracks, saved.track]);
    }
    if (isEditing) {
      setEditingQuestion(null);
      setActiveTab('bank');
    }
  };

  const handleEditQuestion = (q: Question) => {
    if (!isAdmin) return;
    setEditingQuestion(q);
    setActiveTab('builder');
  };

  const handleDuplicateQuestion = (q: Question) => {
    if (!isAdmin) return;
    const now = Date.now();
    const copy: Question = {
      ...q,
      id: `q-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: `${q.title} (Salinan)`,
      createdAt: now,
      updatedAt: now,
    };
    void persistQuestions([copy, ...questions]);
  };

  const handleDeleteQuestion = (id: string) => {
    if (!isAdmin) return;
    const next = questions.filter((q) => q.id !== id);
    void persistQuestions(next);
    if (progress.wrongQueueIds.includes(id)) {
      void persistProgress({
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
    if (!isAdmin) return;
    const mergedTracks = Array.from(new Set([...tracks, ...importedTracks]));
    void persistTracks(mergedTracks);

    if (mode === 'replace') {
      void persistQuestions(imported);
    } else {
      const existingIds = new Set(questions.map((q) => q.id));
      const deduped = imported.map((q) =>
        existingIds.has(q.id)
          ? { ...q, id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }
          : q
      );
      void persistQuestions([...deduped, ...questions]);
    }
  };

  const handleLoadStarterSamples = () => {
    if (!isAdmin) return;
    const samples = createStarterSampleQuestions();
    void persistQuestions(samples);
  };

  const handleClearAllQuestions = () => {
    if (!isAdmin) return;
    void persistQuestions([]);
    void persistProgress({ ...progress, wrongQueueIds: [] });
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

    void persistProgress({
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

  const noteFileCount = notes.filter((n) => n.type === 'file').length;

  const visitorNav: Array<{ id: TabKey; label: string; mobileLabel?: string; icon: typeof Play; badge?: number }> = [
    { id: 'drill', label: 'Latihan', icon: Play, badge: questions.length > 0 ? questions.length : undefined },
    { id: 'notes', label: 'Catatan', icon: FolderOpen, badge: noteFileCount > 0 ? noteFileCount : undefined },
    {
      id: 'progress',
      label: 'Progres',
      icon: BarChart3,
      badge: progress.wrongQueueIds.length > 0 ? progress.wrongQueueIds.length : undefined,
    },
  ];

  const adminNav: Array<{ id: TabKey; label: string; mobileLabel?: string; icon: typeof Play; badge?: number }> = [
    { id: 'bank', label: 'Admin Studio', mobileLabel: 'Studio', icon: Database, badge: questions.length },
    { id: 'builder', label: editingQuestion ? 'Edit Soal' : 'Buat Soal', mobileLabel: 'Buat', icon: PlusSquare },
    { id: 'drill', label: 'Simulasi Tes', mobileLabel: 'Tes', icon: Play },
    { id: 'notes', label: 'Catatan', icon: FolderOpen, badge: noteFileCount > 0 ? noteFileCount : undefined },
    {
      id: 'progress',
      label: 'Progres',
      icon: BarChart3,
      badge: progress.wrongQueueIds.length > 0 ? progress.wrongQueueIds.length : undefined,
    },
  ];

  const navItems = isAdmin ? adminNav : visitorNav;
  const effectiveTab: TabKey =
    !isAdmin && (activeTab === 'bank' || activeTab === 'builder') ? 'drill' : activeTab;

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/80 bg-[#0d121c]">
        <div className="px-5 h-16 flex items-center justify-between gap-2 border-b border-slate-800/80">
          <button
            type="button"
            onClick={handleGoHome}
            className="flex items-center gap-2.5 text-left rounded-lg py-1 pr-2 hover:opacity-85 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            title="Kembali ke halaman utama Latihan"
          >
            <Terminal className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap">
              InfraDrill
            </span>
          </button>
          {isAdmin && (
            <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </span>
          )}
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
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
          {isAdmin ? (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#121824] hover:border-rose-500/40 hover:text-rose-300 px-3.5 text-xs font-semibold text-slate-200 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Logout Admin
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLoginModal(true)}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#121824] hover:border-slate-700 px-3.5 text-xs font-medium text-slate-300 hover:text-white transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Admin Login
            </button>
          )}
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {isAdmin ? 'Mode Admin' : 'Mode Visitor'} · {questions.length} soal
          </div>
        </div>
      </aside>

      {/* Mobile Sticky Top Header (≤ 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-[#0d121c]/90 backdrop-blur-md border-b border-slate-800/80 px-4 flex items-center justify-between gap-4 pt-safe">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleGoHome}
            className="min-h-[40px] flex items-center gap-2 text-left rounded-lg pr-1 hover:opacity-85 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            title="Kembali ke halaman utama Latihan"
          >
            <Terminal className="w-5 h-5 text-emerald-400" />
            <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
              InfraDrill
            </span>
          </button>
          {isAdmin && (
            <span className="text-[11px] font-medium text-emerald-400">· Admin</span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          {isAdmin ? (
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#121824] px-3 text-xs font-semibold text-slate-200 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              Logout
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowLoginModal(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#121824] px-3 text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              Admin Login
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

          {!isHydrated ? (
            <div className="space-y-4 max-w-4xl animate-pulse">
              <div className="h-8 w-56 rounded-lg bg-slate-800/70" />
              <div className="h-40 rounded-2xl bg-slate-800/50 border border-slate-800" />
            </div>
          ) : (
            <>
              {effectiveTab === 'drill' && (
                <DrillArena
                  isAdmin={isAdmin}
                  questions={questions}
                  tracks={tracks}
                  progress={progress}
                  forcedSingleQuestion={forcedSingleQuestion}
                  preferredMode={preferredMode}
                  homeResetSignal={homeResetSignal}
                  onClearForcedQuestion={() => setForcedSingleQuestion(null)}
                  onClearPreferredMode={() => setPreferredMode(null)}
                  onRecordAnswer={handleRecordAnswer}
                  onGoToBuilder={() => {
                    if (!isAdmin) return;
                    setEditingQuestion(null);
                    setActiveTab('builder');
                  }}
                  onLoadStarterSamples={handleLoadStarterSamples}
                  onZoomImage={setZoomedImage}
                />
              )}

              {effectiveTab === 'bank' && isAdmin && (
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

              {effectiveTab === 'builder' && isAdmin && (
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

              {effectiveTab === 'notes' && (
                <NotesStorage
                  notes={notes}
                  storageUsage={storageUsage}
                  onSaveNotes={persistNotes}
                />
              )}

              {effectiveTab === 'progress' && (
                <ProgressView
                  progress={progress}
                  questions={questions}
                  tracks={tracks}
                  storageUsage={storageUsage}
                  onStartReviewQueue={() => {
                    setPreferredMode('review');
                    setActiveTab('drill');
                  }}
                  onResetProgress={() => void persistProgress({ ...EMPTY_PROGRESS })}
                />
              )}
            </>
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Thumb Zone) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0d121c]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
        aria-label="Navigasi bawah mobile"
      >
        <div
          className={`grid h-16 items-center ${
            navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-5'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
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
                  {item.mobileLabel || item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AdminLoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={handleLoginSuccess}
      />
      <OfflineIndicator />
      <ImageLightbox image={zoomedImage} onClose={() => setZoomedImage(null)} />
    </div>
  );
}
