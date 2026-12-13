import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Flame, HardDrive, RotateCcw } from 'lucide-react';
import { Question, StorageUsageInfo, UserProgress } from '../types';
import { formatBytes } from '../utils/imageUtils';

interface ProgressViewProps {
  progress: UserProgress;
  questions: Question[];
  tracks: string[];
  storageUsage: StorageUsageInfo;
  onStartReviewQueue: () => void;
  onResetProgress: () => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  progress,
  questions,
  tracks,
  storageUsage,
  onStartReviewQueue,
  onResetProgress,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const accuracy =
    progress.totalAnswered > 0
      ? Math.round((progress.totalCorrect / progress.totalAnswered) * 100)
      : 0;

  const reviewQuestions = questions.filter((q) => progress.wrongQueueIds.includes(q.id));

  return (
    <div className="space-y-8 max-w-4xl">
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">Progres & Statistik</h1>
        <p className="mt-1 text-sm text-slate-400">
          Pantau konsistensi latihan harian, akurasi tiap kategori, dan antrean soal yang perlu diulang.
        </p>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Streak Latihan</span>
            <Flame className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-100">
            {progress.streakDays} hari
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Akurasi Keseluruhan</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-400">
            {progress.totalAnswered > 0 ? `${accuracy}%` : '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Total Terjawab</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-100">
            {progress.totalAnswered}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
          <div className="text-xs text-slate-400">Perlu Diulang</div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-300">
            {reviewQuestions.length}
          </div>
        </div>
      </div>

      {/* Review Queue Section */}
      <section className="rounded-2xl border border-slate-800 bg-[#121824] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Antrean Review (Soal Salah)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Soal yang dijawab keliru otomatis masuk ke sini sampai Anda menjawabnya dengan tepat.
            </p>
          </div>
          {reviewQuestions.length > 0 && (
            <button
              type="button"
              onClick={onStartReviewQueue}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Latih {reviewQuestions.length} Soal Ini
            </button>
          )}
        </div>

        {reviewQuestions.length === 0 ? (
          <p className="text-sm text-slate-400 py-2">
            Antrean review bersih. Belum ada soal salah yang menunggu pengulangan.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/70">
            {reviewQuestions.map((q) => (
              <li key={q.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs text-emerald-400 font-medium">{q.track}</span>
                  <p className="text-sm font-medium text-slate-200 truncate">{q.title}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Per-Track Accuracy */}
      <section className="rounded-2xl border border-slate-800 bg-[#121824] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-100">Akurasi per Kategori</h2>
        <div className="space-y-3.5">
          {tracks.map((tr) => {
            const stat = progress.trackStats[tr];
            const answered = stat?.answered || 0;
            const correct = stat?.correct || 0;
            const pct = answered > 0 ? Math.round((correct / answered) * 100) : 0;

            return (
              <div key={tr} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-200">{tr}</span>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {answered > 0 ? `${correct}/${answered} benar (${pct}%)` : 'Belum ada sesi'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#0b0f17] overflow-hidden border border-slate-800/70">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent History */}
      <section className="rounded-2xl border border-slate-800 bg-[#121824] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-100">Riwayat Jawaban Terbaru</h2>
        {progress.history.length === 0 ? (
          <p className="text-sm text-slate-400">Belum ada riwayat latihan tercatat.</p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {progress.history.slice(0, 12).map((item) => (
              <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{item.track}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {new Date(item.timestamp).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-200 mt-0.5 truncate">
                    {item.questionTitle}
                  </p>
                  <p className="text-xs font-mono text-slate-400 truncate mt-0.5">
                    {item.userAnswerSummary}
                  </p>
                </div>
                {item.correct ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-1" />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Storage & Reset */}
      <section className="rounded-2xl border border-slate-800 bg-[#121824] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <HardDrive className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-200">Penyimpanan IndexedDB Browser</h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
              Data tersimpan {formatBytes(storageUsage.usedBytes)} dari estimasi kuota ~{formatBytes(storageUsage.estimatedLimitBytes)}
            </p>
          </div>
        </div>

        {confirmReset ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetProgress();
                setConfirmReset(false);
              }}
              className="min-h-[40px] px-3.5 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400"
            >
              Reset Progres
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[40px] px-3 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
            >
              Batal
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-xs font-medium text-slate-300 hover:text-rose-300 hover:border-rose-500/40 transition-colors whitespace-nowrap"
          >
            Reset Statistik Latihan
          </button>
        )}
      </section>
    </div>
  );
};
