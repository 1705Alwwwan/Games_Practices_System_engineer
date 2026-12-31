import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  FolderPlus,
  ListOrdered,
  Plus,
  Save,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { ImageAttachment, Question, QuestionType } from '../types';
import { ImageAttachmentField } from './ImageAttachmentField';
import { ShellCommandInput } from './ShellCommandInput';

function parseCommandBuffer(raw: string): { commands: string[]; draft: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > 1) {
    return { commands: lines, draft: '' };
  }
  if (lines.length === 1) {
    return { commands: [], draft: lines[0] };
  }
  return { commands: [], draft: '' };
}

interface QuestionBuilderProps {
  tracks: string[];
  onAddTrack: (name: string) => void;
  editingQuestion: Question | null;
  onSaveQuestion: (question: Question, isEditing: boolean) => Promise<void> | void;
  onCancelEdit: () => void;
  onZoomImage: (img: ImageAttachment) => void;
}

const QUESTION_TYPES: Array<{ id: QuestionType; label: string; desc: string }> = [
  {
    id: 'syntax',
    label: 'Syntax / CLI Recall',
    desc: 'Ketik perintah CLI atau PowerShell sesuai skenario.',
  },
  {
    id: 'ordering',
    label: 'Procedure Ordering',
    desc: 'Susun langkah prosedur secara berurutan (diacak saat bermain).',
  },
  {
    id: 'mcq',
    label: 'Multiple Choice',
    desc: 'Pilihan ganda konsep atau troubleshooting infrastruktur.',
  },
];

export const QuestionBuilder: React.FC<QuestionBuilderProps> = ({
  tracks,
  onAddTrack,
  editingQuestion,
  onSaveQuestion,
  onCancelEdit,
  onZoomImage,
}) => {
  const [type, setType] = useState<QuestionType>('syntax');
  const [track, setTrack] = useState<string>(tracks[0] || 'Networking');
  const [customTrackInput, setCustomTrackInput] = useState('');
  const [showAddTrack, setShowAddTrack] = useState(false);

  const [title, setTitle] = useState('');
  const [scenario, setScenario] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [hint, setHint] = useState('');
  const [explanation, setExplanation] = useState('');
  const [questionImage, setQuestionImage] = useState<ImageAttachment | undefined>(undefined);
  const [explanationImage, setExplanationImage] = useState<ImageAttachment | undefined>(undefined);

  // Syntax config
  const [primaryCommands, setPrimaryCommands] = useState<string[]>([]);
  const [primaryDraft, setPrimaryDraft] = useState('');
  const [aliases, setAliases] = useState<string[]>([]);
  const [aliasCommands, setAliasCommands] = useState<string[]>([]);
  const [aliasDraft, setAliasDraft] = useState('');
  const [requiredKeywords, setRequiredKeywords] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  // Ordering config
  const [steps, setSteps] = useState<string[]>(['', '']);

  // MCQ config
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);

  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (editingQuestion) {
      setType(editingQuestion.type);
      setTrack(editingQuestion.track);
      setTitle(editingQuestion.title);
      setScenario(editingQuestion.scenario);
      setTagsText(editingQuestion.tags.join(', '));
      setHint(editingQuestion.hint || '');
      setExplanation(editingQuestion.explanation || '');
      setQuestionImage(editingQuestion.questionImage);
      setExplanationImage(editingQuestion.explanationImage);

      if (editingQuestion.syntaxConfig) {
        const parsedPrimary = parseCommandBuffer(editingQuestion.syntaxConfig.primaryAnswer);
        setPrimaryCommands(parsedPrimary.commands);
        setPrimaryDraft(parsedPrimary.draft);
        setAliases(editingQuestion.syntaxConfig.acceptedAliases || []);
        setAliasCommands([]);
        setAliasDraft('');
        setRequiredKeywords(editingQuestion.syntaxConfig.requiredKeywords || []);
        setCaseSensitive(editingQuestion.syntaxConfig.caseSensitive);
      } else {
        setPrimaryCommands([]);
        setPrimaryDraft('');
        setAliases([]);
        setAliasCommands([]);
        setAliasDraft('');
        setRequiredKeywords([]);
        setCaseSensitive(false);
      }

      if (editingQuestion.orderingConfig && editingQuestion.orderingConfig.steps.length >= 2) {
        setSteps([...editingQuestion.orderingConfig.steps]);
      } else {
        setSteps(['', '']);
      }

      if (editingQuestion.mcqConfig && editingQuestion.mcqConfig.options.length >= 2) {
        setOptions([...editingQuestion.mcqConfig.options]);
        setCorrectIndex(editingQuestion.mcqConfig.correctIndex);
      } else {
        setOptions(['', '', '', '']);
        setCorrectIndex(0);
      }
      setFormError(null);
      setSavedBanner(null);
    }
  }, [editingQuestion]);

  const resetForm = () => {
    setTitle('');
    setScenario('');
    setTagsText('');
    setHint('');
    setExplanation('');
    setQuestionImage(undefined);
    setExplanationImage(undefined);
    setPrimaryCommands([]);
    setPrimaryDraft('');
    setAliases([]);
    setAliasCommands([]);
    setAliasDraft('');
    setRequiredKeywords([]);
    setKeywordDraft('');
    setCaseSensitive(false);
    setSteps(['', '']);
    setOptions(['', '', '', '']);
    setCorrectIndex(0);
    setFormError(null);
  };

  const handleAddCustomTrack = () => {
    const trimmed = customTrackInput.trim();
    if (!trimmed) return;
    onAddTrack(trimmed);
    setTrack(trimmed);
    setCustomTrackInput('');
    setShowAddTrack(false);
  };

  const handleAddAlias = () => {
    const combined = [...aliasCommands, aliasDraft.trim()].filter(Boolean).join('\n');
    if (!combined) return;
    if (!aliases.includes(combined)) {
      setAliases([...aliases, combined]);
    }
    setAliasCommands([]);
    setAliasDraft('');
  };

  const handleAddKeyword = () => {
    const trimmed = keywordDraft.trim();
    if (!trimmed) return;
    if (!requiredKeywords.includes(trimmed)) {
      setRequiredKeywords([...requiredKeywords, trimmed]);
    }
    setKeywordDraft('');
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= steps.length) return;
    const copy = [...steps];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setSteps(copy);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedBanner(null);

    if (!title.trim()) {
      setFormError('Judul atau pertanyaan singkat wajib diisi.');
      return;
    }

    const cleanTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const now = Date.now();
    const isEditingExisting = Boolean(editingQuestion && editingQuestion.id);

    const base: Question = {
      id: isEditingExisting ? editingQuestion!.id : `q-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim(),
      scenario: scenario.trim(),
      track: track.trim() || 'Networking',
      tags: cleanTags,
      type,
      questionImage,
      hint: hint.trim() || undefined,
      explanation: explanation.trim() || undefined,
      explanationImage,
      createdAt: isEditingExisting ? editingQuestion!.createdAt : now,
      updatedAt: now,
    };

    if (type === 'syntax') {
      const combinedPrimary = [...primaryCommands, primaryDraft.trim()].filter(Boolean).join('\n');
      if (!combinedPrimary) {
        setFormError('Jawaban sintaks utama wajib diisi untuk mode Syntax / CLI Recall.');
        return;
      }
      base.syntaxConfig = {
        primaryAnswer: combinedPrimary,
        acceptedAliases: aliases,
        requiredKeywords,
        caseSensitive,
      };
    } else if (type === 'ordering') {
      const cleanSteps = steps.map((s) => s.trim()).filter(Boolean);
      if (cleanSteps.length < 2) {
        setFormError('Masukkan minimal 2 langkah prosedur untuk mode Procedure Ordering.');
        return;
      }
      base.orderingConfig = { steps: cleanSteps };
    } else if (type === 'mcq') {
      const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
      if (cleanOptions.length < 2) {
        setFormError('Masukkan minimal 2 opsi jawaban untuk mode Multiple Choice.');
        return;
      }
      if (correctIndex < 0 || correctIndex >= cleanOptions.length) {
        setFormError('Pilih salah satu opsi sebagai jawaban yang benar.');
        return;
      }
      base.mcqConfig = {
        options: cleanOptions,
        correctIndex,
      };
    }

    try {
      await onSaveQuestion(base, isEditingExisting);
      if (!isEditingExisting) {
        resetForm();
        setSavedBanner('Soal baru berhasil disimpan ke IndexedDB.');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan soal.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            {editingQuestion ? 'Edit Soal Infrastruktur' : 'Buat Soal & Skenario Baru'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Atur skenario sistem, lampiran gambar, tipe evaluasi, dan catatan pembahasan Anda sendiri.
          </p>
        </div>
        {editingQuestion && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              onCancelEdit();
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
            Batal Edit
          </button>
        )}
      </div>

      {savedBanner && (
        <div
          className="flex items-center gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
          role="status"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedBanner}</span>
        </div>
      )}

      {formError && (
        <div
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          role="alert"
        >
          {formError}
        </div>
      )}

      {/* 1. Tipe Soal & Track */}
      <section className="space-y-5">
        <div>
          <label className="block text-sm font-semibold text-slate-200 mb-2.5">
            Tipe Latihan
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {QUESTION_TYPES.map((item) => {
              const active = type === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setType(item.id)}
                  className={`min-h-[44px] text-left rounded-xl border p-4 transition-colors ${
                    active
                      ? 'border-emerald-500/70 bg-emerald-500/10 text-slate-100'
                      : 'border-slate-800 bg-[#121824] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{item.label}</span>
                    {active && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label htmlFor="track-select" className="text-sm font-semibold text-slate-200">
                Kategori (Track)
              </label>
              <button
                type="button"
                onClick={() => setShowAddTrack((v) => !v)}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                Kategori Kustom
              </button>
            </div>
            <select
              id="track-select"
              value={track}
              onChange={(e) => setTrack(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              {tracks.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            {showAddTrack && (
              <div className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  value={customTrackInput}
                  onChange={(e) => setCustomTrackInput(e.target.value)}
                  placeholder="Misal: Proxmox VE, Kubernetes, Mikrotik"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#151d2c] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTrack}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-sm font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap"
                >
                  Tambah
                </button>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="tags-input" className="block text-sm font-semibold text-slate-200 mb-2">
              Tag Kustom (opsional, pisahkan koma)
            </label>
            <input
              id="tags-input"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="systemd, firewall, dns, active-directory"
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>
      </section>

      {/* 2. Pertanyaan, Skenario & Gambar Soal */}
      <section className="space-y-4 border-t border-slate-800/80 pt-6">
        <div>
          <label htmlFor="question-title" className="block text-sm font-semibold text-slate-200 mb-2">
            Judul / Pertanyaan Singkat <span className="text-rose-400">*</span>
          </label>
          <input
            id="question-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Reload konfigurasi systemd tanpa memutus koneksi aktif"
            className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label htmlFor="question-scenario" className="block text-sm font-semibold text-slate-200 mb-2">
            Deskripsi Skenario Lengkap
          </label>
          <textarea
            id="question-scenario"
            rows={4}
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            placeholder="Tuliskan konteks server, topologi singkat, log error, atau kondisi sistem sebelum perintah dijalankan..."
            className="w-full rounded-xl border border-slate-700 bg-[#121824] p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 leading-relaxed"
          />
        </div>

        <ImageAttachmentField
          label="Gambar Pendukung Soal (Opsional)"
          helperText="Lampirkan diagram topologi, screenshot error, atau output konfigurasi."
          value={questionImage}
          onChange={setQuestionImage}
          onZoom={onZoomImage}
        />
      </section>

      {/* 3. Konfigurasi Jawaban Sesuai Tipe */}
      <section className="space-y-4 border-t border-slate-800/80 pt-6">
        <div className="flex items-center gap-2">
          {type === 'syntax' ? (
            <Terminal className="w-4 h-4 text-emerald-400" />
          ) : (
            <ListOrdered className="w-4 h-4 text-emerald-400" />
          )}
          <h2 className="text-base font-semibold text-slate-100">
            Kunci Jawaban & Aturan Penilaian
          </h2>
        </div>

        {type === 'syntax' && (
          <div className="space-y-5 rounded-xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
            <div>
              <label htmlFor="primary-cmd" className="block text-sm font-medium text-slate-200 mb-2">
                Sintaks / Perintah Utama <span className="text-rose-400">*</span>
              </label>
              <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-3.5 sm:p-4">
                <ShellCommandInput
                  inputId="primary-cmd"
                  commands={primaryCommands}
                  draft={primaryDraft}
                  onChangeCommands={setPrimaryCommands}
                  onChangeDraft={setPrimaryDraft}
                  promptSymbol={track.toLowerCase().includes('windows') ? 'PS>' : '$'}
                  clearAllOnClear
                  placeholderFirst="systemctl reload nginx"
                  placeholderNext="Ketik perintah berikutnya lalu tekan Enter..."
                  helperText={
                    <>
                      Tekan <kbd className="font-mono text-slate-400">Enter</kbd> untuk menambah baris perintah ke shell (sama seperti panel latihan user). Paste teks multi-baris juga otomatis dipecah per baris, dan semua baris ikut tersimpan saat menekan{' '}
                      <strong className="text-slate-400 font-medium">
                        {editingQuestion ? 'Simpan Perubahan' : 'Simpan ke Bank Soal'}
                      </strong>
                      .
                    </>
                  }
                />
              </div>
            </div>

            <div>
              <label htmlFor="alias-cmd" className="block text-sm font-medium text-slate-200 mb-1">
                Variasi / Alias Jawaban Valid (opsional)
              </label>
              <p className="text-xs text-slate-400 mb-2.5">
                Tambahkan sintaks alternatif (satu baris atau multi-baris) yang tetap dianggap benar.
              </p>
              <div className="rounded-xl border border-slate-800 bg-[#0d121c] p-3.5 sm:p-4 space-y-3">
                <ShellCommandInput
                  inputId="alias-cmd"
                  commands={aliasCommands}
                  draft={aliasDraft}
                  onChangeCommands={setAliasCommands}
                  onChangeDraft={setAliasDraft}
                  promptSymbol={track.toLowerCase().includes('windows') ? 'PS>' : '$'}
                  clearAllOnClear
                  showQuickKeys={false}
                  onCtrlEnter={handleAddAlias}
                  placeholderFirst="sudo systemctl reload nginx"
                  placeholderNext="Ketik baris alias berikutnya lalu tekan Enter..."
                  helperText={
                    <>
                      Tekan <kbd className="font-mono text-slate-400">Enter</kbd> untuk baris baru, atau{' '}
                      <kbd className="font-mono text-slate-400">Ctrl+Enter</kbd> / tombol{' '}
                      <strong className="text-slate-400 font-medium">Tambah Alias</strong> untuk menambahkan.
                    </>
                  }
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={aliasCommands.length === 0 && !aliasDraft.trim()}
                    onClick={handleAddAlias}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap"
                  >
                    Tambah Alias
                  </button>
                </div>
              </div>
              {aliases.length > 0 && (
                <ul className="mt-2.5 space-y-1.5">
                  {aliases.map((al, i) => (
                    <li
                      key={`${al}-${i}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2 font-mono text-xs text-slate-300"
                    >
                      <pre className="whitespace-pre-wrap break-all flex-1">{al}</pre>
                      <button
                        type="button"
                        onClick={() => setAliases(aliases.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-rose-400 p-1 shrink-0"
                        aria-label="Hapus alias"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1">
                Keyword / Flag Wajib (opsional)
              </label>
              <p className="text-xs text-slate-400 mb-2.5">
                Jika diisi, jawaban yang mengandung seluruh kata/flag ini tetap dinilai benar walau variasi penulisannya berbeda.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={keywordDraft}
                  onChange={(e) => setKeywordDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddKeyword();
                    }
                  }}
                  placeholder="Misal: --permanent"
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 font-mono text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddKeyword}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200 transition-colors whitespace-nowrap"
                >
                  Tambah Keyword
                </button>
              </div>
              {requiredKeywords.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {requiredKeywords.map((kw, i) => (
                    <div
                      key={`${kw}-${i}`}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-1.5 font-mono text-xs text-emerald-300"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => setRequiredKeywords(requiredKeywords.filter((_, idx) => idx !== i))}
                        className="text-slate-400 hover:text-rose-400"
                        aria-label="Hapus keyword"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="inline-flex items-center gap-3 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-[#0b0f17] accent-emerald-500"
              />
              <span className="text-sm text-slate-300">
                Peka huruf besar/kecil (Case-sensitive)
              </span>
            </label>
          </div>
        )}

        {type === 'ordering' && (
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
            <p className="text-xs text-slate-400">
              Masukkan langkah prosedur dalam urutan yang benar (Langkah 1 sampai akhir). Saat sesi latihan dimulai, urutan akan diacak otomatis.
            </p>
            <div className="space-y-2.5">
              {steps.map((step, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-7 text-center font-mono text-xs font-semibold text-slate-400 tabular-nums shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={step}
                    onChange={(e) => {
                      const next = [...steps];
                      next[idx] = e.target.value;
                      setSteps(next);
                    }}
                    placeholder={`Langkah prosedur ke-${idx + 1}`}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveStep(idx, -1)}
                      disabled={idx === 0}
                      className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                      aria-label="Geser langkah ke atas"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(idx, 1)}
                      disabled={idx === steps.length - 1}
                      className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] text-slate-300 hover:bg-slate-800 disabled:opacity-30"
                      aria-label="Geser langkah ke bawah"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (steps.length > 2) {
                          setSteps(steps.filter((_, i) => i !== idx));
                        }
                      }}
                      disabled={steps.length <= 2}
                      className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] text-slate-400 hover:text-rose-400 disabled:opacity-30"
                      aria-label="Hapus langkah"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSteps([...steps, ''])}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0b0f17] px-4 text-sm font-medium text-slate-200 hover:border-emerald-500/50 transition-colors"
            >
              <Plus className="w-4 h-4 text-emerald-400" />
              Tambah Langkah
            </button>
          </div>
        )}

        {type === 'mcq' && (
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#121824] p-4 sm:p-5">
            <p className="text-xs text-slate-400">
              Isi daftar opsi jawaban lalu pilih tombol radio di samping jawaban yang benar.
            </p>
            <div className="space-y-2.5">
              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCorrectIndex(idx)}
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border text-xs font-mono font-bold transition-colors shrink-0 ${
                      correctIndex === idx
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-700 bg-[#0b0f17] text-slate-400 hover:border-slate-600'
                    }`}
                    aria-label={`Tandai opsi ${String.fromCharCode(65 + idx)} sebagai jawaban benar`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </button>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...options];
                      next[idx] = e.target.value;
                      setOptions(next);
                    }}
                    placeholder={`Opsi ${String.fromCharCode(65 + idx)}`}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (options.length > 2) {
                        const next = options.filter((_, i) => i !== idx);
                        setOptions(next);
                        if (correctIndex >= next.length) setCorrectIndex(0);
                      }
                    }}
                    disabled={options.length <= 2}
                    className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] text-slate-400 hover:text-rose-400 disabled:opacity-30"
                    aria-label="Hapus opsi"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            {options.length < 6 && (
              <button
                type="button"
                onClick={() => setOptions([...options, ''])}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0b0f17] px-4 text-sm font-medium text-slate-200 hover:border-emerald-500/50 transition-colors"
              >
                <Plus className="w-4 h-4 text-emerald-400" />
                Tambah Opsi
              </button>
            )}
          </div>
        )}
      </section>

      {/* 4. Hint & Pembahasan */}
      <section className="space-y-4 border-t border-slate-800/80 pt-6">
        <div>
          <label htmlFor="hint-input" className="block text-sm font-semibold text-slate-200 mb-2">
            Petunjuk / Hint (opsional)
          </label>
          <input
            id="hint-input"
            type="text"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            placeholder="Petunjuk singkat yang bisa dibuka pengguna sebelum menjawab..."
            className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label htmlFor="explanation-input" className="block text-sm font-semibold text-slate-200 mb-2">
            Catatan Penjelasan / Pembahasan (opsional)
          </label>
          <textarea
            id="explanation-input"
            rows={3}
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Jelaskan mengapa perintah atau urutan ini digunakan agar mudah diingat saat latihan..."
            className="w-full rounded-xl border border-slate-700 bg-[#121824] p-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 leading-relaxed"
          />
        </div>

        <ImageAttachmentField
          label="Gambar Pembahasan (Opsional)"
          helperText="Muncul setelah pengguna mengirimkan jawaban."
          value={explanationImage}
          onChange={setExplanationImage}
          onZoom={onZoomImage}
        />
      </section>

      <div className="pt-2 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 text-sm font-semibold text-slate-950 transition-colors"
        >
          <Save className="w-4 h-4" />
          {editingQuestion ? 'Simpan Perubahan' : 'Simpan ke Bank Soal'}
        </button>
        {!editingQuestion && (
          <button
            type="button"
            onClick={resetForm}
            className="min-h-[48px] px-4 rounded-xl border border-slate-700 text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
          >
            Bersihkan Form
          </button>
        )}
      </div>
    </form>
  );
};
