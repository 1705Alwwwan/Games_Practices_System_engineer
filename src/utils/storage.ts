import { createStore, get, set } from 'idb-keyval';
import {
  AppBackupPayload,
  DEFAULT_TRACKS,
  NoteEntry,
  Question,
  StorageUsageInfo,
  SyntaxConfig,
  UserProgress,
} from '../types';

const LEGACY_KEYS = {
  QUESTIONS: 'infradrill_questions_v1',
  TRACKS: 'infradrill_tracks_v1',
  PROGRESS: 'infradrill_progress_v1',
  INITIALIZED: 'infradrill_initialized_v1',
};

const IDB_KEYS = {
  QUESTIONS: 'questions_v1',
  TRACKS: 'tracks_v1',
  PROGRESS: 'progress_v1',
  NOTES: 'notes_v1',
  INITIALIZED: 'initialized_v1',
};

const infraStore = createStore('infradrill-db', 'keyval');

export const EMPTY_PROGRESS: UserProgress = {
  streakDays: 0,
  lastPracticeDate: null,
  bestSessionStreak: 0,
  totalAnswered: 0,
  totalCorrect: 0,
  trackStats: {},
  wrongQueueIds: [],
  history: [],
};

export function createStarterSampleQuestions(): Question[] {
  const now = Date.now();
  return [
    {
      id: `sample-${now}-1`,
      title: 'Aktifkan dan izinkan port HTTPS di UFW Ubuntu Server',
      scenario:
        'Server Nginx baru saja dipasang di Ubuntu 24.04 LTS dengan firewall UFW aktif. Anda perlu membuka port 443 TCP agar traffic HTTPS dari luar dapat masuk.',
      track: 'Ubuntu Server',
      tags: ['ufw', 'firewall', 'https'],
      type: 'syntax',
      hint: 'Gunakan perintah ufw allow diikuti nomor port/protokol.',
      explanation:
        'Perintah `sudo ufw allow 443/tcp` membuka port 443 khusus TCP tanpa mengizinkan UDP yang tidak diperlukan oleh HTTPS standar.',
      syntaxConfig: {
        primaryAnswer: 'sudo ufw allow 443/tcp',
        acceptedAliases: ['ufw allow 443/tcp', 'sudo ufw allow https', 'sudo ufw allow "Nginx HTTPS"'],
        requiredKeywords: ['ufw', 'allow'],
        caseSensitive: false,
      },
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `sample-${now}-2`,
      title: 'Urutan verifikasi konektivitas saat gateway tidak merespons',
      scenario:
        'Sebuah host Linux di VLAN 20 gagal mengakses server aplikasi di subnet berbeda. Susun langkah troubleshooting jaringan dari lapisan lokal hingga routing.',
      track: 'Networking',
      tags: ['troubleshooting', 'icmp', 'routing'],
      type: 'ordering',
      hint: 'Mulai dari interface lokal dan IP host, baru ke gateway dan jalur routing.',
      explanation:
        'Memeriksa status link dan alamat IP lokal terlebih dahulu mencegah pemborosan waktu saat kabel/interface sedang down sebelum menguji gateway atau DNS.',
      orderingConfig: {
        steps: [
          'Cek status interface dan IP lokal (ip addr show)',
          'Ping alamat IP loopback 127.0.0.1',
          'Ping default gateway pada subnet lokal',
          'Periksa tabel routing (ip route) dan uji traceroute ke tujuan',
        ],
      },
      createdAt: now + 1,
      updatedAt: now + 1,
    },
    {
      id: `sample-${now}-3`,
      title: 'Membuka firewall permanen untuk service HTTP di RHEL 9',
      scenario:
        'Anda mengonfigurasi Apache (httpd) di Red Hat Enterprise Linux 9. Agar aturan firewall tetap bertahan setelah reboot atau reload, flag apa yang wajib ditambahkan pada firewall-cmd?',
      track: 'Red Hat / RHEL',
      tags: ['firewalld', 'rhel9'],
      type: 'mcq',
      hint: 'Tanpa flag ini, aturan firewalld hanya berlaku di runtime sementara.',
      explanation:
        'firewall-cmd menerapkan perubahan di runtime secara default. Flag `--permanent` menyimpannya ke konfigurasi permanen, lalu perlu `firewall-cmd --reload` untuk mengaktifkannya.',
      mcqConfig: {
        options: ['--permanent', '--save-config', '--persist', '--enable-boot'],
        correctIndex: 0,
      },
      createdAt: now + 2,
      updatedAt: now + 2,
    },
  ];
}

export function createStarterNotes(): NoteEntry[] {
  const now = Date.now();
  const linuxDirId = `dir-linux-${now}`;
  const networkDirId = `dir-net-${now}`;
  return [
    {
      id: linuxDirId,
      name: 'linux',
      type: 'directory',
      parentId: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: networkDirId,
      name: 'networking',
      type: 'directory',
      parentId: null,
      createdAt: now + 1,
      updatedAt: now + 1,
    },
    {
      id: `file-readme-${now}`,
      name: 'README.md',
      type: 'file',
      parentId: null,
      content: `# Catatan Infrastruktur\n\nGunakan folder dan file ini untuk menyimpan catatan perintah CLI, konfigurasi server, atau rangkuman troubleshooting.\n\n- Tekan "Folder Baru" untuk membuat direktori.\n- Tekan "File Baru" untuk membuat catatan baru.\n- Semua data tersimpan lokal di IndexedDB browser.`,
      createdAt: now + 2,
      updatedAt: now + 2,
    },
    {
      id: `file-systemd-${now}`,
      name: 'systemd-cheatsheet.md',
      type: 'file',
      parentId: linuxDirId,
      content: `# Perintah Dasar systemd\n\nsystemctl status <service>\nsystemctl reload <service>\nsystemctl restart <service>\nsystemctl enable --now <service>\njournalctl -u <service> -f -n 50`,
      createdAt: now + 3,
      updatedAt: now + 3,
    },
  ];
}

export class StorageQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

export interface HydratedAppData {
  questions: Question[];
  tracks: string[];
  progress: UserProgress;
  notes: NoteEntry[];
}

function parseLegacyJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Loads questions, custom tracks, and progress from IndexedDB.
 * Migrates any existing localStorage data on first run, and seeds 3 starter
 * sample questions on fresh install so Visitors can test immediately.
 */
export async function hydrateAppData(): Promise<HydratedAppData> {
  try {
    const [initialized, idbQuestions, idbTracks, idbProgress, idbNotes] = await Promise.all([
      get<boolean>(IDB_KEYS.INITIALIZED, infraStore),
      get<Question[]>(IDB_KEYS.QUESTIONS, infraStore),
      get<string[]>(IDB_KEYS.TRACKS, infraStore),
      get<UserProgress>(IDB_KEYS.PROGRESS, infraStore),
      get<NoteEntry[]>(IDB_KEYS.NOTES, infraStore),
    ]);

    const resolvedNotes = Array.isArray(idbNotes) ? idbNotes : createStarterNotes();
    if (!Array.isArray(idbNotes)) {
      await set(IDB_KEYS.NOTES, resolvedNotes, infraStore);
    }

    if (initialized) {
      const tracks =
        Array.isArray(idbTracks) && idbTracks.length > 0
          ? Array.from(new Set([...DEFAULT_TRACKS, ...idbTracks]))
          : [...DEFAULT_TRACKS];

      const progress: UserProgress = {
        ...EMPTY_PROGRESS,
        ...(idbProgress || {}),
        trackStats:
          idbProgress?.trackStats && typeof idbProgress.trackStats === 'object'
            ? idbProgress.trackStats
            : {},
        wrongQueueIds: Array.isArray(idbProgress?.wrongQueueIds)
          ? idbProgress.wrongQueueIds
          : [],
        history: Array.isArray(idbProgress?.history) ? idbProgress.history : [],
      };

      return {
        questions: Array.isArray(idbQuestions) ? idbQuestions : [],
        tracks,
        progress,
        notes: resolvedNotes,
      };
    }

    // Check if legacy localStorage data exists and migrate it cleanly
    const legacyInitialized = localStorage.getItem(LEGACY_KEYS.INITIALIZED) === 'true';
    const legacyQuestions = parseLegacyJson<Question[]>(LEGACY_KEYS.QUESTIONS);
    const legacyTracks = parseLegacyJson<string[]>(LEGACY_KEYS.TRACKS);
    const legacyProgress = parseLegacyJson<UserProgress>(LEGACY_KEYS.PROGRESS);

    const initialQuestions =
      legacyInitialized && Array.isArray(legacyQuestions)
        ? legacyQuestions
        : createStarterSampleQuestions();

    const initialTracks =
      Array.isArray(legacyTracks) && legacyTracks.length > 0
        ? Array.from(new Set([...DEFAULT_TRACKS, ...legacyTracks]))
        : [...DEFAULT_TRACKS];

    const initialProgress: UserProgress = legacyProgress
      ? {
          ...EMPTY_PROGRESS,
          ...legacyProgress,
          trackStats: legacyProgress.trackStats || {},
          wrongQueueIds: Array.isArray(legacyProgress.wrongQueueIds)
            ? legacyProgress.wrongQueueIds
            : [],
          history: Array.isArray(legacyProgress.history) ? legacyProgress.history : [],
        }
      : { ...EMPTY_PROGRESS };

    await Promise.all([
      set(IDB_KEYS.QUESTIONS, initialQuestions, infraStore),
      set(IDB_KEYS.TRACKS, initialTracks, infraStore),
      set(IDB_KEYS.PROGRESS, initialProgress, infraStore),
      set(IDB_KEYS.NOTES, resolvedNotes, infraStore),
      set(IDB_KEYS.INITIALIZED, true, infraStore),
    ]);

    return {
      questions: initialQuestions,
      tracks: initialTracks,
      progress: initialProgress,
      notes: resolvedNotes,
    };
  } catch {
    // Fallback if IndexedDB is blocked (e.g., strict private mode)
    return {
      questions: createStarterSampleQuestions(),
      tracks: [...DEFAULT_TRACKS],
      progress: { ...EMPTY_PROGRESS },
      notes: createStarterNotes(),
    };
  }
}

export async function saveQuestions(questions: Question[]): Promise<void> {
  try {
    await set(IDB_KEYS.QUESTIONS, questions, infraStore);
    await set(IDB_KEYS.INITIALIZED, true, infraStore);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      throw new StorageQuotaError(
        'Kapasitas IndexedDB browser penuh. Ekspor backup JSON terlebih dahulu, lalu hapus soal atau gambar yang tidak terpakai.'
      );
    }
    throw err;
  }
}

export async function saveTracks(tracks: string[]): Promise<void> {
  const unique = Array.from(new Set(tracks.map((t) => t.trim()).filter(Boolean)));
  await set(IDB_KEYS.TRACKS, unique, infraStore);
}

export async function saveProgress(progress: UserProgress): Promise<void> {
  const trimmed: UserProgress = {
    ...progress,
    history: progress.history.slice(0, 100),
  };
  await set(IDB_KEYS.PROGRESS, trimmed, infraStore);
}

export async function saveNotes(notes: NoteEntry[]): Promise<void> {
  try {
    await set(IDB_KEYS.NOTES, notes, infraStore);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      throw new StorageQuotaError(
        'Kapasitas IndexedDB browser penuh. Ekspor backup catatan terlebih dahulu, lalu hapus file yang tidak terpakai.'
      );
    }
    throw err;
  }
}

export async function getStorageUsage(
  questions: Question[],
  tracks: string[],
  progress: UserProgress,
  notes: NoteEntry[] = []
): Promise<StorageUsageInfo> {
  const approxDataBytes =
    new Blob([JSON.stringify({ questions, tracks, progress, notes })]).size;

  let estimatedLimitBytes = 250 * 1024 * 1024;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (est.quota && est.quota > 0) {
        estimatedLimitBytes = est.quota;
      }
    } catch {
      // Ignore estimate errors
    }
  }

  const percentUsed =
    estimatedLimitBytes > 0
      ? Math.min(100, Math.round((approxDataBytes / estimatedLimitBytes) * 1000) / 10)
      : 0;

  return {
    usedBytes: approxDataBytes,
    estimatedLimitBytes,
    percentUsed,
  };
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function updateStreakOnAnswer(
  progress: UserProgress
): { streakDays: number; lastPracticeDate: string } {
  const today = getLocalDateString();
  if (progress.lastPracticeDate === today) {
    return { streakDays: Math.max(1, progress.streakDays), lastPracticeDate: today };
  }

  if (progress.lastPracticeDate) {
    const prev = new Date(`${progress.lastPracticeDate}T00:00:00`);
    const curr = new Date(`${today}T00:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) {
      return { streakDays: progress.streakDays + 1, lastPracticeDate: today };
    }
  }

  return { streakDays: 1, lastPracticeDate: today };
}

function normalizeCmd(cmd: string, caseSensitive: boolean): string {
  const collapsed = cmd.trim().replace(/\s+/g, ' ');
  return caseSensitive ? collapsed : collapsed.toLowerCase();
}

export function evaluateSyntaxAnswer(
  userInput: string,
  config: SyntaxConfig
): { isCorrect: boolean; matchedVia: 'primary' | 'alias' | 'keywords' | 'none'; missingKeywords: string[] } {
  const normalizedUser = normalizeCmd(userInput, config.caseSensitive);
  if (!normalizedUser) {
    return { isCorrect: false, matchedVia: 'none', missingKeywords: config.requiredKeywords };
  }

  const normalizedPrimary = normalizeCmd(config.primaryAnswer, config.caseSensitive);
  if (normalizedUser === normalizedPrimary) {
    return { isCorrect: true, matchedVia: 'primary', missingKeywords: [] };
  }

  for (const alias of config.acceptedAliases) {
    if (alias.trim() && normalizedUser === normalizeCmd(alias, config.caseSensitive)) {
      return { isCorrect: true, matchedVia: 'alias', missingKeywords: [] };
    }
  }

  const keywords = config.requiredKeywords.map((k) => k.trim()).filter(Boolean);
  if (keywords.length > 0) {
    const missing = keywords.filter((kw) => {
      const targetKw = config.caseSensitive ? kw : kw.toLowerCase();
      return !normalizedUser.includes(targetKw);
    });
    if (missing.length === 0) {
      return { isCorrect: true, matchedVia: 'keywords', missingKeywords: [] };
    }
    return { isCorrect: false, matchedVia: 'none', missingKeywords: missing };
  }

  return { isCorrect: false, matchedVia: 'none', missingKeywords: [] };
}

export function createBackupPayload(questions: Question[], tracks: string[]): AppBackupPayload {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'InfraDrill',
    tracks,
    questions,
  };
}

export function parseBackupPayload(rawJson: string): { questions: Question[]; tracks: string[] } {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file JSON tidak valid.');
  }

  const rawQuestions = Array.isArray(parsed) ? parsed : parsed.questions;
  if (!Array.isArray(rawQuestions)) {
    throw new Error('File JSON tidak memiliki daftar soal yang valid.');
  }

  const validQuestions: Question[] = rawQuestions
    .filter((q): q is Question => {
      return (
        q &&
        typeof q === 'object' &&
        typeof q.title === 'string' &&
        typeof q.track === 'string' &&
        (q.type === 'syntax' || q.type === 'ordering' || q.type === 'mcq')
      );
    })
    .map((q) => ({
      ...q,
      id:
        typeof q.id === 'string' && q.id.trim()
          ? q.id
          : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      scenario: typeof q.scenario === 'string' ? q.scenario : '',
      tags: Array.isArray(q.tags) ? q.tags.filter((t) => typeof t === 'string') : [],
      createdAt: typeof q.createdAt === 'number' ? q.createdAt : Date.now(),
      updatedAt: typeof q.updatedAt === 'number' ? q.updatedAt : Date.now(),
    }));

  const importedTracks: string[] = Array.isArray(parsed.tracks)
    ? parsed.tracks.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];

  const questionTracks = validQuestions.map((q) => q.track);
  const tracks = Array.from(new Set([...DEFAULT_TRACKS, ...importedTracks, ...questionTracks]));

  return { questions: validQuestions, tracks };
}
