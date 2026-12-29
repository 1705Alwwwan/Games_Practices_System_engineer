import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerLeftUp,
  Download,
  Edit3,
  FilePlus,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  HardDrive,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { NoteEntry, NoteEntryType, StorageUsageInfo } from '../types';
import { formatBytes } from '../utils/imageUtils';

interface NotesStorageProps {
  notes: NoteEntry[];
  storageUsage: StorageUsageInfo;
  onSaveNotes: (next: NoteEntry[]) => Promise<void>;
}

function getEntryPath(entryId: string | null, map: Map<string, NoteEntry>): string {
  if (!entryId) return '/';
  const parts: string[] = [];
  let cursor = map.get(entryId);
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    parts.unshift(cursor.name);
    cursor = cursor.parentId ? map.get(cursor.parentId) : undefined;
  }
  return `/${parts.join('/')}`;
}

function collectDescendantIds(rootId: string, notes: NoteEntry[]): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const item of notes) {
      if (item.parentId && result.has(item.parentId) && !result.has(item.id)) {
        result.add(item.id);
        added = true;
      }
    }
  }
  return result;
}

function sanitizeName(raw: string): string {
  return raw.trim().replace(/[\\/]/g, '-');
}

function replaceExtension(filename: string, targetExt: '.md' | '.txt'): string {
  const cleaned = sanitizeName(filename) || 'catatan';
  const base = cleaned.replace(/\.(md|markdown|txt)$/i, '');
  return `${base || 'catatan'}${targetExt}`;
}

function ensureUniqueFileName(desired: string, existingLowerNames: Set<string>): string {
  if (!existingLowerNames.has(desired.toLowerCase())) {
    return desired;
  }
  const match = desired.match(/^(.*?)(\.[^.]+)$/);
  const stem = match ? match[1] : desired;
  const ext = match ? match[2] : '';
  let counter = 1;
  while (counter < 1000) {
    const candidate = `${stem} (${counter})${ext}`;
    if (!existingLowerNames.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
  return `${stem}-${Date.now()}${ext}`;
}

function downloadBlobFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function buildCombinedExport(
  files: NoteEntry[],
  format: 'md' | 'txt',
  noteMap: Map<string, NoteEntry>
): string {
  const sorted = [...files].sort((a, b) =>
    getEntryPath(a.id, noteMap).localeCompare(getEntryPath(b.id, noteMap))
  );
  if (format === 'md') {
    return sorted
      .map((file) => {
        const fullPath = getEntryPath(file.id, noteMap);
        const body = (file.content || '').trimEnd();
        return `<!-- file: ${fullPath} -->\n# ${fullPath}\n\n${body}`;
      })
      .join('\n\n---\n\n');
  }
  return sorted
    .map((file) => {
      const fullPath = getEntryPath(file.id, noteMap);
      const body = (file.content || '').trimEnd();
      return `=== ${fullPath} ===\n\n${body}`;
    })
    .join('\n\n----------------------------------------\n\n');
}

export const NotesStorage: React.FC<NotesStorageProps> = ({
  notes,
  storageUsage,
  onSaveNotes,
}) => {
  const [currentDirId, setCurrentDirId] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [editorDraft, setEditorDraft] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [monoMode, setMonoMode] = useState(true);
  const [copied, setCopied] = useState(false);
  const [mobileShowEditor, setMobileShowEditor] = useState(false);

  // Create modal / inline form state
  const [createType, setCreateType] = useState<NoteEntryType | null>(null);
  const [createName, setCreateName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Rename state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Move state
  const [movingId, setMovingId] = useState<string | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string>('__ROOT__');

  // Delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Feedback banner, dropdowns & import ref
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showHeaderExportMenu, setShowHeaderExportMenu] = useState(false);
  const [showEditorExportMenu, setShowEditorExportMenu] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const headerExportRef = useRef<HTMLDivElement>(null);
  const editorExportRef = useRef<HTMLDivElement>(null);

  // Close export dropdowns on outside click or Escape
  useEffect(() => {
    if (!showHeaderExportMenu && !showEditorExportMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        showHeaderExportMenu &&
        headerExportRef.current &&
        !headerExportRef.current.contains(e.target as Node)
      ) {
        setShowHeaderExportMenu(false);
      }
      if (
        showEditorExportMenu &&
        editorExportRef.current &&
        !editorExportRef.current.contains(e.target as Node)
      ) {
        setShowEditorExportMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowHeaderExportMenu(false);
        setShowEditorExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showHeaderExportMenu, showEditorExportMenu]);

  const noteMap = useMemo(() => {
    const m = new Map<string, NoteEntry>();
    for (const n of notes) m.set(n.id, n);
    return m;
  }, [notes]);

  const currentDir = currentDirId ? noteMap.get(currentDirId) || null : null;
  const selectedFile = useMemo(() => {
    if (!selectedFileId) return null;
    const found = noteMap.get(selectedFileId);
    return found && found.type === 'file' ? found : null;
  }, [noteMap, selectedFileId]);

  // Reset directory if it was deleted externally
  useEffect(() => {
    if (currentDirId && !noteMap.has(currentDirId)) {
      setCurrentDirId(null);
    }
    if (selectedFileId && !noteMap.has(selectedFileId)) {
      setSelectedFileId(null);
      setMobileShowEditor(false);
      setEditorDraft('');
      setIsDirty(false);
    }
  }, [currentDirId, selectedFileId, noteMap]);

  // Sync editor draft when switching active file
  useEffect(() => {
    if (selectedFile) {
      setEditorDraft(selectedFile.content || '');
      setIsDirty(false);
      setSaveState('idle');
    } else {
      setEditorDraft('');
      setIsDirty(false);
      setSaveState('idle');
    }
  }, [selectedFile?.id]);

  // Auto-save debounced draft
  useEffect(() => {
    if (!selectedFile || !isDirty) return;
    setSaveState('saving');
    const timer = window.setTimeout(async () => {
      try {
        const next = notes.map((item) =>
          item.id === selectedFile.id
            ? { ...item, content: editorDraft, updatedAt: Date.now() }
            : item
        );
        await onSaveNotes(next);
        setIsDirty(false);
        setSaveState('saved');
      } catch (err) {
        setSaveState('idle');
        setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [editorDraft, isDirty, selectedFile, notes, onSaveNotes]);

  const breadcrumbs = useMemo(() => {
    const chain: Array<{ id: string | null; name: string }> = [{ id: null, name: 'root' }];
    const stack: NoteEntry[] = [];
    let cursor = currentDirId ? noteMap.get(currentDirId) : undefined;
    const visited = new Set<string>();
    while (cursor && !visited.has(cursor.id)) {
      visited.add(cursor.id);
      stack.unshift(cursor);
      cursor = cursor.parentId ? noteMap.get(cursor.parentId) : undefined;
    }
    for (const d of stack) chain.push({ id: d.id, name: d.name });
    return chain;
  }, [currentDirId, noteMap]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? notes.filter((item) => {
          const inName = item.name.toLowerCase().includes(q);
          const inContent = item.type === 'file' && (item.content || '').toLowerCase().includes(q);
          return inName || inContent;
        })
      : notes.filter((item) => item.parentId === currentDirId);

    return [...list].sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
    });
  }, [notes, currentDirId, searchQuery]);

  const allDirectories = useMemo(() => {
    return notes
      .filter((n) => n.type === 'directory')
      .sort((a, b) => getEntryPath(a.id, noteMap).localeCompare(getEntryPath(b.id, noteMap)));
  }, [notes, noteMap]);

  const folderCount = useMemo(() => notes.filter((n) => n.type === 'directory').length, [notes]);
  const fileCount = useMemo(() => notes.filter((n) => n.type === 'file').length, [notes]);

  const handleOpenCreate = (type: NoteEntryType) => {
    setCreateType(type);
    setCreateName('');
    setFormError(null);
    setRenamingId(null);
    setMovingId(null);
    setConfirmDeleteId(null);
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createType) return;
    setFormError(null);
    setErrorMsg(null);

    const cleanName = sanitizeName(createName);
    if (!cleanName) {
      setFormError(`Nama ${createType === 'directory' ? 'folder' : 'file'} wajib diisi.`);
      return;
    }

    const exists = notes.some(
      (n) =>
        n.parentId === currentDirId &&
        n.type === createType &&
        n.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (exists) {
      setFormError(
        `${createType === 'directory' ? 'Folder' : 'File'} "${cleanName}" sudah ada di direktori ini.`
      );
      return;
    }

    const now = Date.now();
    const newEntry: NoteEntry = {
      id: `${createType === 'directory' ? 'dir' : 'file'}-${now}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      type: createType,
      parentId: currentDirId,
      content: createType === 'file' ? '' : undefined,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await onSaveNotes([...notes, newEntry]);
      setCreateType(null);
      setCreateName('');
      if (newEntry.type === 'file') {
        setSelectedFileId(newEntry.id);
        setEditorDraft('');
        setIsDirty(false);
        setMobileShowEditor(true);
        setStatusMsg(`File "${newEntry.name}" dibuat.`);
      } else {
        setStatusMsg(`Folder "${newEntry.name}" dibuat.`);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat item baru.');
    }
  };

  const handleManualSave = async () => {
    if (!selectedFile) return;
    setSaveState('saving');
    setErrorMsg(null);
    try {
      const next = notes.map((item) =>
        item.id === selectedFile.id
          ? { ...item, content: editorDraft, updatedAt: Date.now() }
          : item
      );
      await onSaveNotes(next);
      setIsDirty(false);
      setSaveState('saved');
    } catch (err) {
      setSaveState('idle');
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    }
  };

  const handleRenameSubmit = async (entry: NoteEntry) => {
    const cleanName = sanitizeName(renameDraft);
    if (!cleanName) {
      setErrorMsg('Nama baru tidak boleh kosong.');
      return;
    }
    const duplicate = notes.some(
      (n) =>
        n.id !== entry.id &&
        n.parentId === entry.parentId &&
        n.type === entry.type &&
        n.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setErrorMsg(`Nama "${cleanName}" sudah digunakan di direktori ini.`);
      return;
    }
    try {
      const next = notes.map((item) =>
        item.id === entry.id ? { ...item, name: cleanName, updatedAt: Date.now() } : item
      );
      await onSaveNotes(next);
      setRenamingId(null);
      setRenameDraft('');
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah nama.');
    }
  };

  const handleMoveSubmit = async (entry: NoteEntry) => {
    const targetParent = moveTargetId === '__ROOT__' ? null : moveTargetId;
    if (targetParent === entry.parentId) {
      setMovingId(null);
      return;
    }

    if (entry.type === 'directory' && targetParent) {
      const descendants = collectDescendantIds(entry.id, notes);
      if (descendants.has(targetParent)) {
        setErrorMsg('Tidak dapat memindahkan folder ke dalam dirinya sendiri.');
        return;
      }
    }

    const duplicate = notes.some(
      (n) =>
        n.id !== entry.id &&
        n.parentId === targetParent &&
        n.type === entry.type &&
        n.name.toLowerCase() === entry.name.toLowerCase()
    );
    if (duplicate) {
      setErrorMsg(`"${entry.name}" sudah ada di folder tujuan.`);
      return;
    }

    try {
      const next = notes.map((item) =>
        item.id === entry.id ? { ...item, parentId: targetParent, updatedAt: Date.now() } : item
      );
      await onSaveNotes(next);
      setMovingId(null);
      setErrorMsg(null);
      setStatusMsg(`"${entry.name}" dipindahkan.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memindahkan item.');
    }
  };

  const handleDeleteEntry = async (entry: NoteEntry) => {
    const idsToRemove =
      entry.type === 'directory' ? collectDescendantIds(entry.id, notes) : new Set([entry.id]);

    const next = notes.filter((n) => !idsToRemove.has(n.id));
    try {
      await onSaveNotes(next);
      if (selectedFileId && idsToRemove.has(selectedFileId)) {
        setSelectedFileId(null);
        setMobileShowEditor(false);
      }
      if (currentDirId && idsToRemove.has(currentDirId)) {
        setCurrentDirId(entry.parentId);
      }
      setConfirmDeleteId(null);
      setStatusMsg(
        entry.type === 'directory'
          ? `Folder "${entry.name}" beserta isinya dihapus.`
          : `File "${entry.name}" dihapus.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus item.');
    }
  };

  const handleDownloadActiveFileAs = (format: '.md' | '.txt' | 'original') => {
    if (!selectedFile) return;
    const targetName =
      format === 'original' ? selectedFile.name : replaceExtension(selectedFile.name, format);
    const mimeType =
      targetName.toLowerCase().endsWith('.md') || targetName.toLowerCase().endsWith('.markdown')
        ? 'text/markdown;charset=utf-8'
        : 'text/plain;charset=utf-8';
    downloadBlobFile(targetName, editorDraft, mimeType);
    setShowEditorExportMenu(false);
    setShowHeaderExportMenu(false);
    setStatusMsg(`File "${targetName}" berhasil diunduh.`);
  };

  const handleDownloadEntryDirect = (entry: NoteEntry) => {
    if (entry.type !== 'file') return;
    const mimeType =
      entry.name.toLowerCase().endsWith('.md') || entry.name.toLowerCase().endsWith('.markdown')
        ? 'text/markdown;charset=utf-8'
        : 'text/plain;charset=utf-8';
    downloadBlobFile(entry.name, entry.content || '', mimeType);
    setStatusMsg(`File "${entry.name}" berhasil diunduh.`);
  };

  const handleExportAllAsText = (format: 'md' | 'txt') => {
    const allFiles = notes.filter((n) => n.type === 'file');
    if (allFiles.length === 0) {
      setErrorMsg('Belum ada file catatan untuk diekspor.');
      setShowHeaderExportMenu(false);
      return;
    }
    const content = buildCombinedExport(allFiles, format, noteMap);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `infradrill-catatan-${dateStr}.${format}`;
    const mimeType = format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    downloadBlobFile(filename, content, mimeType);
    setShowHeaderExportMenu(false);
    setStatusMsg(`${allFiles.length} catatan diekspor ke "${filename}".`);
  };

  const handleCopyContent = async () => {
    try {
      await navigator.clipboard.writeText(editorDraft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Browser tidak mengizinkan salin otomatis ke clipboard.');
    }
  };

  const handleExportNotesBackup = () => {
    const payload = {
      schemaVersion: 1,
      app: 'InfraDrill-Notes',
      exportedAt: new Date().toISOString(),
      notes,
    };
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadBlobFile(
      `infradrill-notes-${dateStr}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    setShowHeaderExportMenu(false);
    setStatusMsg(`Backup ${fileCount} file & ${folderCount} folder berhasil diunduh (.json).`);
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      let nextNotes = [...notes];
      const existingNamesInCurrentDir = new Set(
        nextNotes
          .filter((n) => n.parentId === currentDirId && n.type === 'file')
          .map((n) => n.name.toLowerCase())
      );

      let importedTextCount = 0;
      let importedJsonCount = 0;
      let lastImportedFile: NoteEntry | null = null;
      const now = Date.now();

      for (let i = 0; i < fileList.length; i++) {
        const file = fileList[i];
        const lowerName = file.name.toLowerCase();
        const textContent = await file.text();

        if (lowerName.endsWith('.json')) {
          const parsed = JSON.parse(textContent);
          const rawList = Array.isArray(parsed) ? parsed : parsed?.notes;
          if (!Array.isArray(rawList)) {
            throw new Error(`Format file JSON "${file.name}" tidak valid.`);
          }
          const valid: NoteEntry[] = rawList
            .filter(
              (item): item is NoteEntry =>
                item &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                typeof item.name === 'string' &&
                (item.type === 'directory' || item.type === 'file')
            )
            .map((item) => ({
              id: item.id,
              name: sanitizeName(item.name) || 'untitled',
              type: item.type,
              parentId: typeof item.parentId === 'string' ? item.parentId : null,
              content:
                item.type === 'file'
                  ? typeof item.content === 'string'
                    ? item.content
                    : ''
                  : undefined,
              createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
              updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
            }));

          const existingIds = new Set(nextNotes.map((n) => n.id));
          const newOnes = valid.filter((n) => !existingIds.has(n.id));
          nextNotes = [...nextNotes, ...newOnes];
          importedJsonCount += newOnes.length;
        } else if (
          lowerName.endsWith('.md') ||
          lowerName.endsWith('.markdown') ||
          lowerName.endsWith('.txt') ||
          file.type === 'text/plain' ||
          file.type === 'text/markdown'
        ) {
          const cleanOriginal = sanitizeName(file.name) || `catatan-${i + 1}.txt`;
          const uniqueName = ensureUniqueFileName(cleanOriginal, existingNamesInCurrentDir);
          existingNamesInCurrentDir.add(uniqueName.toLowerCase());

          const newEntry: NoteEntry = {
            id: `file-${now + i}-${Math.random().toString(36).slice(2, 6)}`,
            name: uniqueName,
            type: 'file',
            parentId: currentDirId,
            content: textContent,
            createdAt: now + i,
            updatedAt: now + i,
          };
          nextNotes.push(newEntry);
          importedTextCount += 1;
          lastImportedFile = newEntry;
        } else {
          throw new Error(
            `Format "${file.name}" tidak didukung. Gunakan file .md, .txt, atau .json.`
          );
        }
      }

      await onSaveNotes(nextNotes);

      if (lastImportedFile) {
        setSelectedFileId(lastImportedFile.id);
        setEditorDraft(lastImportedFile.content || '');
        setIsDirty(false);
        setMobileShowEditor(true);
      }

      const parts: string[] = [];
      if (importedTextCount > 0) {
        parts.push(
          `${importedTextCount} file catatan diimpor ke ${getEntryPath(currentDirId, noteMap)}`
        );
      }
      if (importedJsonCount > 0) {
        parts.push(`${importedJsonCount} item backup JSON ditambahkan`);
      }
      setStatusMsg(parts.length > 0 ? `Berhasil: ${parts.join(' · ')}.` : 'Tidak ada item baru yang diimpor.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file yang dipilih.');
    } finally {
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const lineCount = editorDraft ? editorDraft.split('\n').length : 0;
  const moveTargets = movingId
    ? allDirectories.filter((d) => {
        const entry = noteMap.get(movingId);
        if (!entry) return false;
        if (entry.type === 'directory') {
          return !collectDescendantIds(entry.id, notes).has(d.id);
        }
        return true;
      })
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            Catatan & Penyimpanan File
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Buat struktur folder dan file untuk menyimpan catatan konfigurasi, perintah CLI, dan dokumentasi lab Anda.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 shrink-0">
          <input
            ref={importInputRef}
            type="file"
            multiple
            accept=".md,.markdown,.txt,.json,text/markdown,text/plain,application/json"
            onChange={handleImportFiles}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            title="Impor file .md, .txt, atau backup .json"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-xs font-medium text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-slate-400" />
            Import
          </button>

          <div ref={headerExportRef} className="relative">
            <button
              type="button"
              onClick={() => setShowHeaderExportMenu((v) => !v)}
              disabled={notes.length === 0}
              aria-haspopup="menu"
              aria-expanded={showHeaderExportMenu}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#121824] px-3.5 text-xs font-medium text-slate-200 hover:border-slate-600 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-slate-400" />
              Export
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {showHeaderExportMenu && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 z-30 rounded-xl border border-slate-700 bg-[#121824] p-1.5 shadow-xl shadow-black/40"
              >
                {selectedFile && (
                  <>
                    <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-slate-500">
                      File Aktif
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleDownloadActiveFileAs('.md')}
                      className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 transition-colors"
                    >
                      <span>Export file sebagai Markdown</span>
                      <span className="font-mono text-emerald-400">.md</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleDownloadActiveFileAs('.txt')}
                      className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 transition-colors"
                    >
                      <span>Export file sebagai Teks</span>
                      <span className="font-mono text-emerald-400">.txt</span>
                    </button>
                    <div className="my-1 border-t border-slate-800" />
                  </>
                )}

                <div className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-slate-500">
                  Semua Catatan ({fileCount} file)
                </div>
                <button
                  type="button"
                  role="menuitem"
                  disabled={fileCount === 0}
                  onClick={() => handleExportAllAsText('md')}
                  className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 transition-colors"
                >
                  <span>Gabungkan semua catatan</span>
                  <span className="font-mono text-emerald-400">.md</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={fileCount === 0}
                  onClick={() => handleExportAllAsText('txt')}
                  className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-40 transition-colors"
                >
                  <span>Gabungkan semua catatan</span>
                  <span className="font-mono text-emerald-400">.txt</span>
                </button>
                <div className="my-1 border-t border-slate-800" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleExportNotesBackup}
                  className="w-full min-h-[40px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 transition-colors"
                >
                  <span>Backup struktur folder</span>
                  <span className="font-mono text-slate-400">.json</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleOpenCreate('directory')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#151d2c] hover:border-emerald-500/50 px-3.5 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-emerald-400" />
            Folder Baru
          </button>
          <button
            type="button"
            onClick={() => handleOpenCreate('file')}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            <FilePlus className="w-4 h-4" />
            File Baru
          </button>
        </div>
      </div>

      {/* Inline Metadata Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span>{folderCount} folder</span>
          <span aria-hidden="true">·</span>
          <span>{fileCount} file catatan</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{getEntryPath(currentDirId, noteMap)}</span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
          <HardDrive className="w-3.5 h-3.5 text-slate-500" />
          IndexedDB: {formatBytes(storageUsage.usedBytes)}
        </span>
      </div>

      {/* Alerts */}
      {statusMsg && (
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs sm:text-sm text-emerald-200"
          role="status"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            className="text-emerald-300 hover:text-white p-1"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm text-rose-200"
          role="alert"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white p-1"
            aria-label="Tutup pesan error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Inline Create Directory / File Form */}
      {createType && (
        <form
          onSubmit={handleSubmitCreate}
          className="rounded-2xl border border-emerald-500/40 bg-[#121824] p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              {createType === 'directory' ? (
                <FolderPlus className="w-4 h-4 text-emerald-400" />
              ) : (
                <FilePlus className="w-4 h-4 text-emerald-400" />
              )}
              <span>
                Buat {createType === 'directory' ? 'Folder' : 'File Catatan'} di{' '}
                <code className="font-mono text-emerald-300">{getEntryPath(currentDirId, noteMap)}</code>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreateType(null);
                setFormError(null);
              }}
              className="text-slate-400 hover:text-white p-1"
              aria-label="Tutup form buat baru"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              autoFocus
              placeholder={
                createType === 'directory'
                  ? 'Contoh: rhel-firewall, docker, aktif-directory'
                  : 'Contoh: ufw-rules.md, troubleshooting-dns.txt'
              }
              className="flex-1 min-h-[44px] rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap"
            >
              Buat {createType === 'directory' ? 'Folder' : 'File'}
            </button>
          </div>
          {formError && (
            <p className="text-xs text-rose-400" role="alert">
              {formError}
            </p>
          )}
        </form>
      )}

      {/* Split Workspace: Explorer (left) + Editor (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Directory & File Explorer */}
        <section
          className={`lg:col-span-5 rounded-2xl border border-slate-800 bg-[#121824] overflow-hidden ${
            mobileShowEditor ? 'hidden lg:block' : 'block'
          }`}
          aria-label="Daftar folder dan file catatan"
        >
          {/* Breadcrumb Bar */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-800 bg-[#0e1420]">
            <div className="flex items-center gap-1 overflow-x-auto min-w-0 font-mono text-xs">
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.id ?? 'root'}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-600 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentDirId(bc.id);
                      setSearchQuery('');
                    }}
                    className={`min-h-[32px] px-1.5 rounded-md whitespace-nowrap transition-colors ${
                      idx === breadcrumbs.length - 1
                        ? 'text-emerald-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                    }`}
                  >
                    {bc.id === null ? '/' : bc.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {currentDirId && !searchQuery && (
              <button
                type="button"
                onClick={() => setCurrentDirId(currentDir?.parentId ?? null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#121824] text-slate-300 hover:bg-slate-800 transition-colors shrink-0"
                title="Naik satu direktori"
                aria-label="Naik satu direktori"
              >
                <CornerLeftUp className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search */}
          <div className="p-3 border-b border-slate-800/80">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari folder atau catatan..."
                className="w-full min-h-[40px] rounded-xl border border-slate-800 bg-[#0b0f17] pl-9 pr-3 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Entry List */}
          {visibleEntries.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <Folder className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-400">
                {searchQuery
                  ? 'Tidak ditemukan folder atau file yang cocok.'
                  : 'Direktori ini masih kosong.'}
              </p>
              {!searchQuery && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenCreate('directory')}
                    className="min-h-[40px] px-3 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    + Folder
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenCreate('file')}
                    className="min-h-[40px] px-3 rounded-lg bg-emerald-500 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    + File
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/70 max-h-[540px] overflow-y-auto">
              {visibleEntries.map((entry) => {
                const isSelected = selectedFileId === entry.id;
                const isRenaming = renamingId === entry.id;
                const isMoving = movingId === entry.id;
                const isDeleting = confirmDeleteId === entry.id;
                const childCount =
                  entry.type === 'directory'
                    ? notes.filter((n) => n.parentId === entry.id).length
                    : 0;

                return (
                  <li
                    key={entry.id}
                    className={`px-3.5 py-2.5 transition-colors ${
                      isSelected ? 'bg-emerald-500/10' : 'hover:bg-[#161f30]/60'
                    }`}
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(entry);
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          autoFocus
                          className="flex-1 min-h-[40px] rounded-lg border border-emerald-500/60 bg-[#0b0f17] px-3 font-mono text-xs text-slate-100 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="min-h-[40px] px-3 rounded-lg bg-emerald-500 text-xs font-semibold text-slate-950"
                        >
                          Simpan
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="min-h-[40px] px-2 rounded-lg text-slate-400 hover:text-white"
                          aria-label="Batal ubah nama"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (entry.type === 'directory') {
                                setCurrentDirId(entry.id);
                                setSearchQuery('');
                              } else {
                                setSelectedFileId(entry.id);
                                setMobileShowEditor(true);
                              }
                            }}
                            className="flex-1 min-h-[44px] flex items-center gap-3 text-left min-w-0"
                          >
                            {entry.type === 'directory' ? (
                              <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                            ) : (
                              <FileText
                                className={`w-4 h-4 shrink-0 ${
                                  isSelected ? 'text-emerald-400' : 'text-slate-400'
                                }`}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-medium text-slate-100 truncate">
                                {entry.name}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {searchQuery ? (
                                  <span className="font-mono">{getEntryPath(entry.parentId, noteMap)}</span>
                                ) : entry.type === 'directory' ? (
                                  <span className="tabular-nums">{childCount} item</span>
                                ) : (
                                  <span className="tabular-nums">
                                    {formatBytes(new Blob([entry.content || '']).size)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {entry.type === 'file' && (
                              <button
                                type="button"
                                onClick={() => handleDownloadEntryDirect(entry)}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                                title={`Unduh ${entry.name}`}
                                aria-label={`Unduh ${entry.name}`}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(entry.id);
                                setRenameDraft(entry.name);
                                setMovingId(null);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                              title="Ubah nama"
                              aria-label={`Ubah nama ${entry.name}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMovingId(isMoving ? null : entry.id);
                                setMoveTargetId(entry.parentId ?? '__ROOT__');
                                setRenamingId(null);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                              title="Pindahkan ke folder"
                              aria-label={`Pindahkan ${entry.name}`}
                            >
                              <FolderInput className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(isDeleting ? null : entry.id);
                                setRenamingId(null);
                                setMovingId(null);
                              }}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                              title="Hapus"
                              aria-label={`Hapus ${entry.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isMoving && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 pl-7">
                            <select
                              value={moveTargetId}
                              onChange={(e) => setMoveTargetId(e.target.value)}
                              aria-label="Folder tujuan"
                              className="flex-1 min-w-[140px] min-h-[38px] rounded-lg border border-slate-700 bg-[#0b0f17] px-2.5 font-mono text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                            >
                              <option value="__ROOT__">/ (root)</option>
                              {moveTargets.map((dir) => (
                                <option key={dir.id} value={dir.id}>
                                  {getEntryPath(dir.id, noteMap)}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => void handleMoveSubmit(entry)}
                              className="min-h-[38px] px-3 rounded-lg bg-emerald-500 text-xs font-semibold text-slate-950"
                            >
                              Pindahkan
                            </button>
                            <button
                              type="button"
                              onClick={() => setMovingId(null)}
                              className="min-h-[38px] px-2.5 rounded-lg border border-slate-700 text-xs text-slate-300"
                            >
                              Batal
                            </button>
                          </div>
                        )}

                        {isDeleting && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pl-7">
                            <span className="text-xs text-rose-300">
                              {entry.type === 'directory' && childCount > 0
                                ? `Hapus folder & ${childCount} isinya?`
                                : 'Hapus permanen?'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDeleteEntry(entry)}
                                className="min-h-[36px] px-3 rounded-lg bg-rose-500 text-xs font-semibold text-white hover:bg-rose-400"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-700 text-xs text-slate-300"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Note File Editor */}
        <section
          className={`lg:col-span-7 rounded-2xl border border-slate-800 bg-[#121824] overflow-hidden flex flex-col min-h-[460px] ${
            mobileShowEditor ? 'block' : 'hidden lg:flex'
          }`}
          aria-label="Editor isi catatan"
        >
          {selectedFile ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-800 bg-[#0e1420]">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowEditor(false)}
                    className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800"
                    aria-label="Kembali ke daftar file"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold text-slate-100 truncate">
                      {selectedFile.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">
                      {getEntryPath(selectedFile.id, noteMap)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMonoMode((v) => !v)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-700 bg-[#121824] text-[11px] font-mono text-slate-300 hover:text-white"
                    title="Ganti jenis font editor"
                  >
                    {monoMode ? 'Mono' : 'Sans'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyContent()}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-700 bg-[#121824] text-slate-300 hover:text-white"
                    title="Salin isi catatan"
                    aria-label="Salin isi catatan"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <div ref={editorExportRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setShowEditorExportMenu((v) => !v)}
                      aria-haspopup="menu"
                      aria-expanded={showEditorExportMenu}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#121824] px-2.5 text-xs font-medium text-slate-200 hover:text-white transition-colors"
                      title="Export file catatan"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span className="hidden sm:inline">Export</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </button>

                    {showEditorExportMenu && (
                      <div
                        role="menu"
                        className="absolute right-0 mt-1.5 w-48 z-30 rounded-xl border border-slate-700 bg-[#121824] p-1.5 shadow-xl shadow-black/40"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleDownloadActiveFileAs('.md')}
                          className="w-full min-h-[38px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 transition-colors"
                        >
                          <span>Unduh Markdown</span>
                          <span className="font-mono text-emerald-400">.md</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleDownloadActiveFileAs('.txt')}
                          className="w-full min-h-[38px] flex items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs text-slate-200 hover:bg-slate-800 transition-colors"
                        >
                          <span>Unduh Teks</span>
                          <span className="font-mono text-emerald-400">.txt</span>
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleManualSave()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 text-xs font-semibold text-slate-950 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Simpan
                  </button>
                </div>
              </div>

              <textarea
                value={editorDraft}
                onChange={(e) => {
                  setEditorDraft(e.target.value);
                  setIsDirty(true);
                  setSaveState('idle');
                }}
                placeholder="Tulis catatan konfigurasi, perintah CLI, atau hasil troubleshooting di sini..."
                spellCheck={false}
                className={`flex-1 w-full min-h-[360px] bg-[#0b0f17] p-4 sm:p-5 text-sm leading-relaxed text-slate-100 placeholder:text-slate-600 focus:outline-none resize-y ${
                  monoMode ? 'font-mono' : 'font-sans'
                }`}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t border-slate-800 bg-[#0e1420] text-[11px] text-slate-400 tabular-nums">
                <div className="flex items-center gap-2">
                  <span>{lineCount} baris</span>
                  <span aria-hidden="true">·</span>
                  <span>{editorDraft.length} karakter</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(new Blob([editorDraft]).size)}</span>
                </div>
                <span className={isDirty || saveState === 'saving' ? 'text-amber-300' : 'text-emerald-400'}>
                  {saveState === 'saving'
                    ? 'Menyimpan...'
                    : isDirty
                    ? 'Belum tersimpan'
                    : 'Tersimpan di IndexedDB'}
                </span>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <FileText className="w-10 h-10 text-slate-600" />
              <h2 className="mt-3 text-base font-semibold text-slate-200">
                Pilih atau Buat File Catatan
              </h2>
              <p className="mt-1.5 text-sm text-slate-400 max-w-sm">
                Pilih file di panel sebelah kiri untuk membaca dan mengedit, atau buat direktori dan file baru untuk merapikan catatan Anda.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOpenCreate('directory')}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#151d2c] px-4 text-xs font-semibold text-slate-200 hover:border-emerald-500/50"
                >
                  <FolderPlus className="w-4 h-4 text-emerald-400" />
                  Folder Baru
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCreate('file')}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <FilePlus className="w-4 h-4" />
                  File Baru
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
