import type {
  AutoplaySpeed,
  CollectionKey,
  MaskMode,
  StatusFilter,
  StudySettings,
  VocabStorageState,
  VocabWord,
  WordStatus,
} from '../types/vocab';

const STORAGE_KEY = 'vocab-studio:v1';
const STORAGE_VERSION = 1;

export const DEFAULT_SETTINGS: StudySettings = {
  maskMode: 'hide-meaning',
  autoPronounce: true,
  autoplaySpeed: 'normal',
  pronounceTwice: false,
  statusFilter: 'all',
};

export const DEFAULT_STATE: VocabStorageState = {
  version: STORAGE_VERSION,
  settings: DEFAULT_SETTINGS,
  wordStatus: {},
  bookmarks: [],
  customWords: [],
  dailyHistory: {},
  activeCollection: 'track:all',
  activeDayByTrack: {
    all: 1,
    csat: 1,
    toeic: 1,
    poly: 1,
  },
};

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getTodayKey(dt);
}

export function calculateStreak(dailyHistory: Record<string, string[]>): number {
  const today = getTodayKey();
  const hasToday = (dailyHistory[today]?.length ?? 0) > 0;
  let cursor = hasToday ? today : getPreviousDateKey(today);
  let streak = 0;

  while ((dailyHistory[cursor]?.length ?? 0) > 0) {
    streak += 1;
    cursor = getPreviousDateKey(cursor);
  }
  return streak;
}

const VALID_MASKS: MaskMode[] = ['hide-meaning', 'hide-word', 'show-all'];
const VALID_SPEEDS: AutoplaySpeed[] = ['fast', 'normal', 'relaxed'];
const VALID_FILTERS: StatusFilter[] = [
  'all',
  'unlearned',
  'not-mastered',
  'unknown',
  'unsure',
  'mastered',
];
const VALID_STATUS: WordStatus[] = ['unknown', 'unsure', 'mastered'];
const VALID_COLLECTIONS: CollectionKey[] = [
  'track:all',
  'track:csat',
  'track:toeic',
  'track:poly',
  'review:unknown',
  'review:unsure',
  'review:bookmarks',
  'review:mastered',
];

function sanitizeSettings(raw: unknown): StudySettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const s = raw as Partial<StudySettings>;
  return {
    maskMode: VALID_MASKS.includes(s.maskMode as MaskMode)
      ? (s.maskMode as MaskMode)
      : DEFAULT_SETTINGS.maskMode,
    autoPronounce:
      typeof s.autoPronounce === 'boolean' ? s.autoPronounce : DEFAULT_SETTINGS.autoPronounce,
    autoplaySpeed: VALID_SPEEDS.includes(s.autoplaySpeed as AutoplaySpeed)
      ? (s.autoplaySpeed as AutoplaySpeed)
      : DEFAULT_SETTINGS.autoplaySpeed,
    pronounceTwice:
      typeof s.pronounceTwice === 'boolean' ? s.pronounceTwice : DEFAULT_SETTINGS.pronounceTwice,
    statusFilter: VALID_FILTERS.includes(s.statusFilter as StatusFilter)
      ? (s.statusFilter as StatusFilter)
      : DEFAULT_SETTINGS.statusFilter,
  };
}

export function sanitizeStorageState(raw: unknown): VocabStorageState {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_STATE,
      settings: { ...DEFAULT_SETTINGS },
      activeDayByTrack: { ...DEFAULT_STATE.activeDayByTrack },
    };
  }
  const obj = raw as Record<string, unknown>;

  const wordStatus: Record<string, WordStatus> = {};
  if (obj.wordStatus && typeof obj.wordStatus === 'object') {
    for (const [k, v] of Object.entries(obj.wordStatus as Record<string, unknown>)) {
      if (VALID_STATUS.includes(v as WordStatus)) {
        wordStatus[k] = v as WordStatus;
      }
    }
  }

  const bookmarks = Array.isArray(obj.bookmarks)
    ? Array.from(new Set(obj.bookmarks.filter((x): x is string => typeof x === 'string')))
    : [];

  const customWords: VocabWord[] = Array.isArray(obj.customWords)
    ? obj.customWords
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .filter((item) => typeof item.w === 'string' && item.w.trim().length > 0)
        .map((item, i): VocabWord => ({
          id: typeof item.id === 'number' ? item.id : 900000 + i,
          w: String(item.w).trim(),
          ipa: typeof item.ipa === 'string' ? item.ipa : '',
          a: '',
          lv: '직접 추가',
          tr: ['all'],
          m: Array.isArray(item.m) ? (item.m as VocabWord['m']) : [{ pos: 'n.', defs: ['사용자 추가 단어'] }],
          ex: Array.isArray(item.ex) ? (item.ex as VocabWord['ex']) : [],
          col: Array.isArray(item.col) ? (item.col as VocabWord['col']) : undefined,
          isCustom: true,
        }))
    : [];

  const dailyHistory: Record<string, string[]> = {};
  if (obj.dailyHistory && typeof obj.dailyHistory === 'object') {
    for (const [k, v] of Object.entries(obj.dailyHistory as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v)) {
        dailyHistory[k] = Array.from(new Set(v.filter((x): x is string => typeof x === 'string')));
      }
    }
  }

  const activeDayByTrack: Record<string, number> = { ...DEFAULT_STATE.activeDayByTrack };
  if (obj.activeDayByTrack && typeof obj.activeDayByTrack === 'object') {
    for (const [k, v] of Object.entries(obj.activeDayByTrack as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
        activeDayByTrack[k] = Math.floor(v);
      }
    }
  }

  return {
    version: STORAGE_VERSION,
    settings: sanitizeSettings(obj.settings),
    wordStatus,
    bookmarks,
    customWords,
    dailyHistory,
    activeCollection: VALID_COLLECTIONS.includes(obj.activeCollection as CollectionKey)
      ? (obj.activeCollection as CollectionKey)
      : 'track:all',
    activeDayByTrack,
  };
}

export function loadStorageState(): VocabStorageState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return sanitizeStorageState(null);
    return sanitizeStorageState(JSON.parse(raw));
  } catch {
    return sanitizeStorageState(null);
  }
}

export function saveStorageState(state: VocabStorageState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportProgressJson(state: VocabStorageState): string {
  return JSON.stringify(
    {
      app: 'vocab-studio',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
}

export function parseAndValidateImportJson(rawText: string): VocabStorageState {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const candidate =
    parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
      ? parsed.data
      : parsed;

  if (!candidate || typeof candidate !== 'object') {
    throw new Error('올바른 학습 기록 JSON 파일이 아닙니다.');
  }

  const keys = ['wordStatus', 'bookmarks', 'dailyHistory', 'customWords', 'settings'];
  if (!keys.some((k) => k in (candidate as Record<string, unknown>))) {
    throw new Error('Vocab Studio 학습 기록 필드를 찾을 수 없습니다.');
  }

  return sanitizeStorageState(candidate);
}
