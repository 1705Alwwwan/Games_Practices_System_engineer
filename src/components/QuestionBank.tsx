import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Question, QuestionType, StorageUsageInfo } from '../types';
import { formatBytes } from '../utils/imageUtils';
import { createBackupPayload, parseBackupPayload } from '../utils/storage';

interface QuestionBankProps {
  questions: Question[];
  tracks: string[];
  storageUsage: StorageUsageInfo;
  onCreateNew: () => void;
  onEdit: (q: Question) => void;
  onDuplicate: (q: Question) => void;
  onDelete: (id: string) => void;
  onPracticeSingle: (q: Question) => void;
  onImportQuestions: (questions: Question[], tracks: string[], mode: 'merge' | 'replace') => void;
  onLoadStarterSamples: () => void;
  onClearAll: () => void;
}

const TYPE_LABELS: Record<QuestionType, string> = {
  syntax: 'Syntax Recall',
  ordering: 'Procedure Ordering',
  mcq: 'Multiple Choice',
};

export const QuestionBank: React.FC<QuestionBankProps> = ({
  questions,
  tracks,
  storageUsage,
  onCreateNew,
  onEdit,
  onDuplicate,
  onDelete,
  onPracticeSingle,
  onImportQuestions,
  onLoadStarterSamples,
  onClearAll,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTrack, setSelectedTrack] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<QuestionType | 'ALL'>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingImport, setPendingImport] = useState<{ questions: Question[]; tracks: string[] } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return questions.filter((item) => {
      if (selectedTrack !== 'ALL' && item.track !== selectedTrack) return false;
      if (selectedType !== 'ALL' && item.type !== selectedType) return false;
      if (!qLower) return true;

      const haystack = [
        item.title,
        item.scenario,
        item.track,
        ...item.tags,
        item.syntaxConfig?.primaryAnswer || '',
        ...(item.syntaxConfig?.acceptedAliases || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(qLower);
    });
  }, [questions, searchQuery, selectedTrack, selectedType]);

  const handleExportJson = () => {
    setImportError(null);
    const payload = createBackupPayload(questions, tracks);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `infradrill-bank-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage(`Berhasil mengekspor ${questions.length} soal ke file JSON.`);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setStatusMessage(null);

    try {
      const text = await file.text();
      const parsed = parseBackupPayload(text);
      if (parsed.questions.length === 0) {
        setImportError('Tidak ada soal valid yang ditemukan di dalam file JSON tersebut.');
        return;
      }
      if (questions.length === 0) {
        onImportQuestions(parsed.questions, parsed.tracks, 'replace');
        setStatusMessage(`Berhasil mengimpor ${parsed.questions.length} soal.`);
      } else {
        setPendingImport(parsed);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal membaca file JSON.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Admin Studio — Bank Soal
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Kelola seluruh soal, skenario, gambar pendukung, dan backup JSON yang tersimpan di IndexedDB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-sm font-medium text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-slate-400" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={questions.length === 0}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-sm font-medium text-slate-200 hover:border-slate-600 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-slate-400" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Buat Soal
          </button>
        </div>
      </div>

      {/* Status & Error Alerts */}
      {statusMessage && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {statusMessage}
        </div>
      )}
      {importError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200" role="alert">
          {importError}
        </div>
      )}

      {/* Import Merge vs Replace Prompt */}
      {pendingImport && (
        <div className="rounded-xl border border-slate-700 bg-[#121824] p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <FileJson className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Ditemukan {pendingImport.questions.length} soal dalam file backup
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Pilih apakah Anda ingin menggabungkan ke bank soal saat ini atau mengganti seluruh bank soal yang ada.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                onImportQuestions(pendingImport.questions, pendingImport.tracks, 'merge');
                setStatusMessage(`Berhasil menggabungkan ${pendingImport.questions.length} soal.`);
                setPendingImport(null);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-sm font-semibold hover:bg-emerald-400 transition-colors"
            >
              Gabungkan (Merge)
            </button>
            <button
              type="button"
              onClick={() => {
                onImportQuestions(pendingImport.questions, pendingImport.tracks, 'replace');
                setStatusMessage(`Bank soal diganti dengan ${pendingImport.questions.length} soal dari backup.`);
                setPendingImport(null);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-sm font-medium hover:bg-amber-500/20 transition-colors"
            >
              Ganti Semua (Replace)
            </button>
            <button
              type="button"
              onClick={() => setPendingImport(null)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-700 text-slate-300 text-sm font-medium hover:bg-slate-800 transition-colors"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      {questions.length > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, skenario, perintah CLI, atau tag..."
                className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#121824] pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={selectedTrack}
                onChange={(e) => setSelectedTrack(e.target.value)}
                aria-label="Filter kategori"
                className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#121824] px-3.5 text-sm text-slate-200 focus:outline-none focus:border-emerald-500"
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

            <div className="md:col-span-3">
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as QuestionType | 'ALL')}
                aria-label="Filter tipe soal"
                className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-[#121824] px-3.5 text-sm text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">Semua Tipe Soal</option>
                <option value="syntax">Syntax / CLI Recall</option>
                <option value="ordering">Procedure Ordering</option>
                <option value="mcq">Multiple Choice</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span className="tabular-nums">
              Menampilkan {filteredQuestions.length} dari {questions.length} soal
            </span>
            <span className="font-mono tabular-nums">
              IndexedDB: {formatBytes(storageUsage.usedBytes)} terpakai (kuota ~{formatBytes(storageUsage.estimatedLimitBytes)})
            </span>
          </div>
        </div>
      )}

      {/* Empty State vs Question List */}
      {questions.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-[#121824] p-6 sm:p-10 text-center max-w-2xl mx-auto">
          <FolderOpen className="w-10 h-10 text-slate-500 mx-auto" />
          <h2 className="mt-4 text-lg font-semibold text-slate-100">
            Bank Soal Masih Kosong
          </h2>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            Seluruh materi latihan di aplikasi ini Anda tentukan sendiri. Buat soal dari nol sesuai catatan lab atau sertifikasi Anda, atau muat 3 contoh ringkas untuk melihat formatnya.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onCreateNew}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 text-sm font-semibold text-slate-950 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Mulai Buat Soal dari Nol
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
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#121824] p-8 text-center">
          <p className="text-sm text-slate-300">Tidak ada soal yang cocok dengan filter atau pencarian Anda.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedTrack('ALL');
              setSelectedType('ALL');
            }}
            className="mt-3 min-h-[40px] px-4 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 rounded-2xl border border-slate-800 bg-[#121824] overflow-hidden">
          {filteredQuestions.map((item) => (
            <div key={item.id} className="p-4 sm:p-5 hover:bg-[#151d2c]/60 transition-colors">
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                <div className="space-y-1.5 min-w-0 flex-1">
                  {/* Unboxed zero-pill metadata line */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-medium text-emerald-400">{item.track}</span>
                    <span aria-hidden="true">·</span>
                    <span>{TYPE_LABELS[item.type]}</span>
                    {(item.questionImage || item.explanationImage) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-300">
                          <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                          Lampiran Gambar
                        </span>
                      </>
                    )}
                    {item.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-400">{item.tags.join(', ')}</span>
                      </>
                    )}
                  </div>

                  <h3 className="text-base font-semibold text-slate-100 leading-snug">
                    {item.title}
                  </h3>

                  {item.scenario && (
                    <p className="text-sm text-slate-400 line-clamp-2 leading-relaxed">
                      {item.scenario}
                    </p>
                  )}

                  {item.type === 'syntax' && item.syntaxConfig && (
                    <p className="pt-1 font-mono text-xs text-slate-300 truncate">
                      $ {item.syntaxConfig.primaryAnswer.replace(/\r?\n/g, ' ↵ ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPracticeSingle(item)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 px-3.5 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Latih
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                    aria-label="Edit soal"
                    title="Edit soal"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(item)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                    aria-label="Duplikat soal"
                    title="Duplikat soal"
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 transition-colors"
                      >
                        Hapus
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[44px] px-3 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700/80 text-slate-400 hover:border-rose-500/40 hover:text-rose-400 transition-colors"
                      aria-label="Hapus soal"
                      title="Hapus soal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bank Reset / Empty Option */}
      {questions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <p className="text-xs text-slate-500">
            Ingin memulai dari bank soal bersih? Ekspor JSON dulu agar data tidak hilang.
          </p>
          {confirmClearAll ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-300">Hapus semua {questions.length} soal?</span>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClearAll(false);
                }}
                className="min-h-[40px] px-3.5 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400"
              >
                Ya, Kosongkan
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="min-h-[40px] px-3 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-800 text-xs font-medium text-slate-400 hover:text-rose-300 hover:border-rose-500/30 transition-colors"
            >
              Kosongkan Bank Soal
            </button>
          )}
        </div>
      )}
    </div>
  );
};
