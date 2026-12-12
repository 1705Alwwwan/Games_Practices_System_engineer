import {
  AppBackupPayload,
  DEFAULT_TRACKS,
  Question,
  StorageUsageInfo,
  SyntaxConfig,
  UserProgress,
} from '../types';

const KEYS = {
  QUESTIONS: 'infradrill_questions_v1',
  TRACKS: 'infradrill_tracks_v1',
  PROGRESS: 'infradrill_progress_v1',
  INITIALIZED: 'infradrill_initialized_v1',
};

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

export class StorageQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    if (
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22)
    ) {
      throw new StorageQuotaError(
        'Penyimpanan lokal browser (localStorage) penuh. Ekspor backup JSON terlebih dahulu, lalu hapus gambar berukuran besar atau soal yang tidak terpakai.'
      );
    }
    throw err;
  }
}

export function isAppInitialized(): boolean {
  return localStorage.getItem(KEYS.INITIALIZED) === 'true';
}

export function markAppInitialized(): void {
  safeSetItem(KEYS.INITIALIZED, 'true');
}

export function loadTracks(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.TRACKS);
    if (!raw) return [...DEFAULT_TRACKS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const merged = Array.from(new Set([...DEFAULT_TRACKS, ...parsed.filter((t) => typeof t === 'string' && t.trim())]));
      return merged;
    }
  } catch {
    // Fallback to defaults
  }
  return [...DEFAULT_TRACKS];
}

export function saveTracks(tracks: string[]): void {
  const unique = Array.from(new Set(tracks.map((t) => t.trim()).filter(Boolean)));
  safeSetItem(KEYS.TRACKS, JSON.stringify(unique));
}

export function loadQuestions(): Question[] {
  try {
    const raw = localStorage.getItem(KEYS.QUESTIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuestions(questions: Question[]): void {
  safeSetItem(KEYS.QUESTIONS, JSON.stringify(questions));
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(KEYS.PROGRESS);
    if (!raw) return { ...EMPTY_PROGRESS };
    const parsed = JSON.parse(raw);
    return {
      ...EMPTY_PROGRESS,
      ...parsed,
      trackStats: parsed.trackStats && typeof parsed.trackStats === 'object' ? parsed.trackStats : {},
      wrongQueueIds: Array.isArray(parsed.wrongQueueIds) ? parsed.wrongQueueIds : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
    };
  } catch {
    return { ...EMPTY_PROGRESS };
  }
}

export function saveProgress(progress: UserProgress): void {
  const trimmed: UserProgress = {
    ...progress,
    history: progress.history.slice(0, 100),
  };
  safeSetItem(KEYS.PROGRESS, JSON.stringify(trimmed));
}

export function getStorageUsage(): StorageUsageInfo {
  let usedBytes = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('infradrill_')) {
      const val = localStorage.getItem(key) || '';
      usedBytes += (key.length + val.length) * 2; // UTF-16 chars ≈ 2 bytes
    }
  }
  const estimatedLimitBytes = 5 * 1024 * 1024; // ~5 MB standard browser quota
  const percentUsed = Math.min(100, Math.round((usedBytes / estimatedLimitBytes) * 100));
  return { usedBytes, estimatedLimitBytes, percentUsed };
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function updateStreakOnAnswer(progress: UserProgress): { streakDays: number; lastPracticeDate: string } {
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

  // Support either full AppBackupPayload or raw array of Question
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
      id: typeof q.id === 'string' && q.id.trim() ? q.id : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
