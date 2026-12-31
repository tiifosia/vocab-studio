export type TrackId = 'all' | 'csat' | 'toeic' | 'poly';

export type WordStatus = 'unknown' | 'unsure' | 'mastered';

export type MaskMode = 'hide-meaning' | 'hide-word' | 'show-all';

export type AutoplaySpeed = 'fast' | 'normal' | 'relaxed';

export type StatusFilter =
  | 'all'
  | 'unlearned'
  | 'not-mastered'
  | 'unknown'
  | 'unsure'
  | 'mastered';

export interface VocabMeaning {
  pos: string;
  defs: string[];
}

export interface VocabExample {
  en: string;
  ko: string;
}

export interface VocabCollocation {
  phrase: string;
  meaning: string;
}

export interface VocabWord {
  id: number;
  w: string;
  ipa: string;
  a: string;
  lv: string;
  tr: string[];
  m: VocabMeaning[];
  ex: VocabExample[];
  col?: VocabCollocation[];
  isCustom?: boolean;
}

export interface VocabTrackMeta {
  id: TrackId;
  title: string;
  subtitle: string;
}

export interface VocabPayload {
  version: string;
  totalWords: number;
  daySize: number;
  tracks: VocabTrackMeta[];
  words: VocabWord[];
}

export type CollectionKey =
  | 'track:all'
  | 'track:csat'
  | 'track:toeic'
  | 'track:poly'
  | 'review:unknown'
  | 'review:unsure'
  | 'review:bookmarks'
  | 'review:mastered';

export interface StudySettings {
  maskMode: MaskMode;
  autoPronounce: boolean;
  autoplaySpeed: AutoplaySpeed;
  pronounceTwice: boolean;
  statusFilter: StatusFilter;
}

export interface VocabStorageState {
  version: number;
  settings: StudySettings;
  wordStatus: Record<string, WordStatus>;
  bookmarks: string[];
  customWords: VocabWord[];
  dailyHistory: Record<string, string[]>;
  activeCollection: CollectionKey;
  activeDayByTrack: Record<string, number>;
}

export const DAILY_WORD_GOAL = 50;
