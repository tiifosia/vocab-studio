import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  List,
  Menu,
  PanelLeft,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { DayWordList } from './components/DayWordList';
import { FlashcardStage } from './components/FlashcardStage';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Sidebar } from './components/Sidebar';
import { VocabControlBar } from './components/VocabControlBar';
import { useVocabPlayer } from './hooks/useVocabPlayer';
import type {
  AutoplaySpeed,
  CollectionKey,
  MaskMode,
  StatusFilter,
  TrackId,
  VocabPayload,
  VocabStorageState,
  VocabTrackMeta,
  VocabWord,
  WordStatus,
} from './types/vocab';
import { assetUrl } from './utils/assetUrl';
import {
  calculateStreak,
  exportProgressJson,
  getTodayKey,
  loadStorageState,
  parseAndValidateImportJson,
  saveStorageState,
} from './utils/storage';

const MASK_CYCLE: MaskMode[] = ['hide-meaning', 'hide-word', 'show-all'];

const FILTER_PILLS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'not-mastered', label: '암기완료 제외' },
  { value: 'unlearned', label: '미학습' },
  { value: 'unknown', label: '몰라요' },
  { value: 'unsure', label: '애매함' },
];

export function App() {
  const [payload, setPayload] = useState<VocabPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [store, setStore] = useState<VocabStorageState>(() => loadStorageState());
  const [shuffleSeed, setShuffleSeed] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [focusedWordOverride, setFocusedWordOverride] = useState<VocabWord | null>(null);

  // MacBook 14" pane toggles
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2000);
  }, []);

  useEffect(() => {
    saveStorageState(store);
  }, [store]);

  useEffect(() => {
    let active = true;
    fetch(assetUrl('data/vocab.json'))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<VocabPayload>;
      })
      .then((data) => {
        if (!active) return;
        setPayload(data);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('단어장 데이터를 불러오지 못했습니다. 새로고침해 주세요.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allWords = useMemo(() => {
    const builtIn = payload?.words ?? [];
    return [...store.customWords, ...builtIn];
  }, [payload, store.customWords]);

  const wordByStr = useMemo(() => {
    const map = new Map<string, VocabWord>();
    for (const w of allWords) {
      map.set(w.w, w);
    }
    return map;
  }, [allWords]);

  const trackWordsMap = useMemo<Record<TrackId, VocabWord[]>>(() => {
    const builtIn = payload?.words ?? [];
    return {
      all: builtIn,
      csat: builtIn.filter((w) => w.tr.includes('csat')),
      toeic: builtIn.filter((w) => w.tr.includes('toeic')),
      poly: builtIn.filter((w) => w.tr.includes('poly')),
    };
  }, [payload]);

  const trackCounts = useMemo<Record<TrackId, number>>(
    () => ({
      all: trackWordsMap.all.length,
      csat: trackWordsMap.csat.length,
      toeic: trackWordsMap.toeic.length,
      poly: trackWordsMap.poly.length,
    }),
    [trackWordsMap]
  );

  const statusBuckets = useMemo(() => {
    let unknown = 0;
    let unsure = 0;
    let mastered = 0;
    for (const st of Object.values(store.wordStatus)) {
      if (st === 'unknown') unknown += 1;
      else if (st === 'unsure') unsure += 1;
      else if (st === 'mastered') mastered += 1;
    }
    return { unknown, unsure, mastered };
  }, [store.wordStatus]);

  const bookmarkSet = useMemo(() => new Set(store.bookmarks), [store.bookmarks]);

  const daySize = payload?.daySize ?? 50;
  const isTrackView = store.activeCollection.startsWith('track:');
  const activeTrackId: TrackId = isTrackView
    ? (store.activeCollection.replace('track:', '') as TrackId)
    : 'all';

  const totalDaysForTrack = useMemo(() => {
    if (!isTrackView) return 1;
    const total = trackWordsMap[activeTrackId]?.length ?? 0;
    return Math.max(1, Math.ceil(total / daySize));
  }, [isTrackView, trackWordsMap, activeTrackId, daySize]);

  const activeDay = useMemo(() => {
    const saved = store.activeDayByTrack[activeTrackId] ?? 1;
    return Math.max(1, Math.min(saved, totalDaysForTrack));
  }, [store.activeDayByTrack, activeTrackId, totalDaysForTrack]);

  const baseCollectionWords = useMemo<VocabWord[]>(() => {
    if (isTrackView) {
      const list = trackWordsMap[activeTrackId] ?? [];
      const start = (activeDay - 1) * daySize;
      return list.slice(start, start + daySize);
    }

    switch (store.activeCollection) {
      case 'review:unknown':
        return allWords.filter((w) => store.wordStatus[w.w] === 'unknown');
      case 'review:unsure':
        return allWords.filter((w) => store.wordStatus[w.w] === 'unsure');
      case 'review:mastered':
        return allWords.filter((w) => store.wordStatus[w.w] === 'mastered');
      case 'review:bookmarks': {
        const out: VocabWord[] = [];
        for (const wStr of store.bookmarks) {
          const hit = wordByStr.get(wStr);
          if (hit) out.push(hit);
        }
        for (const cw of store.customWords) {
          if (!bookmarkSet.has(cw.w)) out.push(cw);
        }
        return out;
      }
      default:
        return [];
    }
  }, [
    isTrackView,
    trackWordsMap,
    activeTrackId,
    activeDay,
    daySize,
    store.activeCollection,
    store.wordStatus,
    store.bookmarks,
    store.customWords,
    allWords,
    wordByStr,
    bookmarkSet,
  ]);

  const dayMasteredCount = useMemo(
    () => baseCollectionWords.filter((w) => store.wordStatus[w.w] === 'mastered').length,
    [baseCollectionWords, store.wordStatus]
  );

  const activeDeckWords = useMemo<VocabWord[]>(() => {
    if (focusedWordOverride) {
      return [focusedWordOverride];
    }

    let filtered = baseCollectionWords;
    if (isTrackView && store.settings.statusFilter !== 'all') {
      const f = store.settings.statusFilter;
      filtered = baseCollectionWords.filter((w) => {
        const st = store.wordStatus[w.w];
        if (f === 'unlearned') return !st;
        if (f === 'not-mastered') return st !== 'mastered';
        return st === f;
      });
    }

    if (shuffleSeed === null) return filtered;

    const arr = [...filtered];
    let s = shuffleSeed;
    for (let i = arr.length - 1; i > 0; i -= 1) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = s % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [
    focusedWordOverride,
    baseCollectionWords,
    isTrackView,
    store.settings.statusFilter,
    store.wordStatus,
    shuffleSeed,
  ]);

  const searchResults = useMemo<VocabWord[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const exactOrPrefix: VocabWord[] = [];
    const substringOrKo: VocabWord[] = [];

    for (const item of allWords) {
      const wl = item.w.toLowerCase();
      if (wl === q || wl.startsWith(q)) {
        exactOrPrefix.push(item);
        if (exactOrPrefix.length >= 14) break;
      } else if (
        substringOrKo.length < 14 &&
        (wl.includes(q) ||
          item.m.some((g) => g.defs.some((d) => d.toLowerCase().includes(q))) ||
          item.col?.some((c) => c.phrase.toLowerCase().includes(q)))
      ) {
        substringOrKo.push(item);
      }
    }
    return [...exactOrPrefix, ...substringOrKo].slice(0, 14);
  }, [allWords, searchQuery]);

  const todayKey = getTodayKey();
  const todayStudiedSet = useMemo(
    () => new Set(store.dailyHistory[todayKey] ?? []),
    [store.dailyHistory, todayKey]
  );
  const streak = useMemo(() => calculateStreak(store.dailyHistory), [store.dailyHistory]);

  const recordWordStudied = useCallback((wordStr: string) => {
    const key = getTodayKey();
    setStore((prev) => {
      const list = prev.dailyHistory[key] ?? [];
      if (list.includes(wordStr)) return prev;
      return {
        ...prev,
        dailyHistory: {
          ...prev.dailyHistory,
          [key]: [...list, wordStr],
        },
      };
    });
  }, []);

  const deckKey = focusedWordOverride
    ? `search:${focusedWordOverride.w}`
    : `${store.activeCollection}:day${activeDay}:f-${store.settings.statusFilter}:sh-${shuffleSeed ?? 0}`;

  const player = useVocabPlayer({
    deckKey,
    words: activeDeckWords,
    maskMode: store.settings.maskMode,
    autoPronounce: store.settings.autoPronounce,
    autoplaySpeed: store.settings.autoplaySpeed,
    pronounceTwice: store.settings.pronounceTwice,
    onWordStudied: recordWordStudied,
    onAutoplayFinished: () => showToast('현재 덱 오토플레이를 완주했습니다!'),
  });

  const currentWord = activeDeckWords[player.currentIndex];

  const updateSettings = useCallback(
    (patch: Partial<VocabStorageState['settings']>) => {
      setStore((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    []
  );

  const handleSelectCollection = useCallback((col: CollectionKey) => {
    setFocusedWordOverride(null);
    setShuffleSeed(null);
    setStore((prev) => ({
      ...prev,
      activeCollection: col,
    }));
  }, []);

  const handleSelectDay = useCallback(
    (day: number) => {
      const clamped = Math.max(1, Math.min(day, totalDaysForTrack));
      setFocusedWordOverride(null);
      setShuffleSeed(null);
      setStore((prev) => ({
        ...prev,
        activeDayByTrack: {
          ...prev.activeDayByTrack,
          [activeTrackId]: clamped,
        },
      }));
    },
    [activeTrackId, totalDaysForTrack]
  );

  const handleSetWordStatus = useCallback(
    (wordStr: string, status: WordStatus) => {
      recordWordStudied(wordStr);
      const willRemoveFromFiltered =
        !focusedWordOverride &&
        ((isTrackView &&
          ((store.settings.statusFilter === 'not-mastered' && status === 'mastered') ||
            store.settings.statusFilter === 'unlearned' ||
            (store.settings.statusFilter !== 'all' &&
              store.settings.statusFilter !== status))) ||
          (!isTrackView &&
            store.activeCollection !== 'review:bookmarks' &&
            store.activeCollection !== `review:${status}`));

      setStore((prev) => ({
        ...prev,
        wordStatus: {
          ...prev.wordStatus,
          [wordStr]: status,
        },
      }));

      const label = status === 'unknown' ? '몰라요' : status === 'unsure' ? '애매함' : '암기완료';
      showToast(`${wordStr} → ${label}`);

      if (!player.isAutoplaying && !willRemoveFromFiltered) {
        if (player.currentIndex + 1 < activeDeckWords.length) {
          player.goNext();
        }
      }
    },
    [
      activeDeckWords.length,
      focusedWordOverride,
      isTrackView,
      player,
      recordWordStudied,
      showToast,
      store.activeCollection,
      store.settings.statusFilter,
    ]
  );

  const handleToggleBookmark = useCallback(
    (wordStr: string) => {
      setStore((prev) => {
        const exists = prev.bookmarks.includes(wordStr);
        const next = exists
          ? prev.bookmarks.filter((x) => x !== wordStr)
          : [wordStr, ...prev.bookmarks];
        showToast(exists ? '내 단어장에서 제거했습니다' : '내 단어장에 저장했습니다');
        return { ...prev, bookmarks: next };
      });
    },
    [showToast]
  );

  const handleAddCustomWord = useCallback(
    (w: string, meaning: string, colloc: string, exEn: string, exKo: string) => {
      const defs = meaning
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const colList = colloc
        ? [
            {
              phrase: colloc.split('-')[0]?.trim() || colloc,
              meaning: colloc.split('-')[1]?.trim() || '결합 표현',
            },
          ]
        : undefined;
      const newWord: VocabWord = {
        id: Date.now(),
        w,
        ipa: '',
        a: '',
        lv: '직접 추가',
        tr: ['all'],
        m: [{ pos: '어휘', defs: defs.length ? defs : [meaning] }],
        ex: exEn ? [{ en: exEn, ko: exKo }] : [],
        col: colList,
        isCustom: true,
      };
      setStore((prev) => ({
        ...prev,
        customWords: [newWord, ...prev.customWords.filter((item) => item.w !== w)],
        bookmarks: prev.bookmarks.includes(w) ? prev.bookmarks : [w, ...prev.bookmarks],
      }));
      showToast(`'${w}' 단어를 내 단어장에 추가했습니다`);
    },
    [showToast]
  );

  const handleDeleteCustomWord = useCallback(
    (wordStr: string) => {
      setStore((prev) => ({
        ...prev,
        customWords: prev.customWords.filter((cw) => cw.w !== wordStr),
        bookmarks: prev.bookmarks.filter((b) => b !== wordStr),
      }));
      showToast(`'${wordStr}' 단어를 삭제했습니다`);
    },
    [showToast]
  );

  const handleExportJson = useCallback(() => {
    const json = exportProgressJson(store);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vocab-studio-backup-${getTodayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('학습 기록 JSON 파일을 내보냈습니다');
  }, [store, showToast]);

  const handleImportJson = useCallback(
    (file: File) => {
      file
        .text()
        .then((txt) => {
          const imported = parseAndValidateImportJson(txt);
          setStore(imported);
          showToast('학습 기록을 성공적으로 불러왔습니다');
        })
        .catch((err: unknown) => {
          showToast(err instanceof Error ? err.message : 'JSON 파일 형식을 확인해 주세요.');
        });
    },
    [showToast]
  );

  // MacBook Pro Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // macOS Spotlight-style Cmd+K (or Ctrl+K) search shortcut
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // macOS Cmd+\ sidebar toggle
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setLeftCollapsed((p) => !p);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inInput =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;

      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setDrawerOpen(false);
        setSearchFocused(false);
        if (inInput) (target as HTMLElement).blur();
        return;
      }

      if (inInput) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === '[') {
        e.preventDefault();
        setLeftCollapsed((p) => !p);
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((p) => !p);
        return;
      }

      if (shortcutsOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        player.toggleReveal();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (store.settings.maskMode !== 'show-all' && !player.isRevealed) {
          player.toggleReveal();
        } else {
          player.goNext();
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        player.goNext();
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        player.goPrev();
        return;
      }

      if (e.key === '1' && currentWord) {
        e.preventDefault();
        handleSetWordStatus(currentWord.w, 'unknown');
        return;
      }
      if (e.key === '2' && currentWord) {
        e.preventDefault();
        handleSetWordStatus(currentWord.w, 'unsure');
        return;
      }
      if (e.key === '3' && currentWord) {
        e.preventDefault();
        handleSetWordStatus(currentWord.w, 'mastered');
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'v') {
        e.preventDefault();
        player.pronounceCurrent();
        return;
      }

      if (lower === 'a') {
        e.preventDefault();
        player.toggleAutoplay();
        return;
      }

      if (lower === 'l') {
        e.preventDefault();
        setRightCollapsed((p) => !p);
        return;
      }

      if (lower === 'b') {
        e.preventDefault();
        setStore((prev) => {
          const idx = MASK_CYCLE.indexOf(prev.settings.maskMode);
          const next = MASK_CYCLE[(idx + 1) % MASK_CYCLE.length];
          const lbl =
            next === 'hide-meaning' ? '뜻 가리기' : next === 'hide-word' ? '단어 가리기' : '전체 보기';
          showToast(`가림 모드: ${lbl}`);
          return {
            ...prev,
            settings: { ...prev.settings, maskMode: next },
          };
        });
        return;
      }

      if (lower === 's' && currentWord) {
        e.preventDefault();
        handleToggleBookmark(currentWord.w);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentWord,
    handleSetWordStatus,
    handleToggleBookmark,
    player,
    shortcutsOpen,
    showToast,
    store.settings.maskMode,
  ]);

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <span>5,400+ 수능·토익 영단어장 불러오는 중…</span>
      </div>
    );
  }

  if (loadError || !payload) {
    return (
      <div className="loading-screen">
        <p style={{ color: '#F5F5F5', margin: 0 }}>{loadError ?? '오류가 발생했습니다.'}</p>
      </div>
    );
  }

  const activeTrackMeta: VocabTrackMeta | undefined = payload.tracks.find(
    (t) => t.id === activeTrackId
  );

  const deckTitle = (() => {
    if (focusedWordOverride) return `검색 단어 · ${focusedWordOverride.w}`;
    if (isTrackView && activeTrackMeta) return activeTrackMeta.title;
    switch (store.activeCollection) {
      case 'review:unknown':
        return '몰라요 집중 복습';
      case 'review:unsure':
        return '애매함 다시 보기';
      case 'review:bookmarks':
        return '내 단어장';
      case 'review:mastered':
        return '암기완료 보관함';
      default:
        return 'Vocab Studio';
    }
  })();

  return (
    <div className="studio-shell">
      <header className="mobile-header">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setDrawerOpen(true)}
          aria-label="단어장 메뉴 열기"
        >
          <Menu size={18} />
        </button>
        <div className="mobile-brand">VOCAB STUDIO</div>
        <div className="mobile-streak-pill">
          <Flame size={12} />
          <span>
            {todayStudiedSet.size} · {streak}일
          </span>
        </div>
      </header>

      <Sidebar
        tracks={payload.tracks}
        trackCounts={trackCounts}
        activeCollection={store.activeCollection}
        unknownCount={statusBuckets.unknown}
        unsureCount={statusBuckets.unsure}
        masteredCount={statusBuckets.mastered}
        bookmarkCount={store.bookmarks.length}
        totalWords={payload.totalWords}
        todayCount={todayStudiedSet.size}
        streak={streak}
        isOpen={drawerOpen}
        desktopCollapsed={leftCollapsed}
        onClose={() => setDrawerOpen(false)}
        onSelectCollection={handleSelectCollection}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenShortcuts={() => {
          setDrawerOpen(false);
          setShortcutsOpen(true);
        }}
      />

      <main className="main-area">
        <div className="workspace-inner">
          {/* Unified MacBook Pro Slim Top Bar */}
          <div className="cockpit-topbar">
            <div className="topbar-left">
              <button
                type="button"
                className={`pane-toggle-btn pane-toggle-desktop-only ${
                  !leftCollapsed ? 'active' : ''
                }`}
                onClick={() => setLeftCollapsed((p) => !p)}
                aria-label="좌측 사이드바 토글"
                title="사이드바 접기/펴기 (⌘\ 또는 [)"
              >
                <PanelLeft size={15} />
              </button>

              <h1 className="deck-title-compact">{deckTitle}</h1>

              {!focusedWordOverride && isTrackView && (
                <>
                  <div className="inline-day-stepper">
                    <button
                      type="button"
                      className="day-step-btn"
                      disabled={activeDay <= 1}
                      onClick={() => handleSelectDay(activeDay - 1)}
                      aria-label="이전 Day"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    <select
                      className="day-select"
                      aria-label="Day 선택"
                      value={activeDay}
                      onChange={(e) => handleSelectDay(Number(e.target.value))}
                    >
                      {Array.from({ length: totalDaysForTrack }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          Day {String(d).padStart(2, '0')} / {totalDaysForTrack}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="day-step-btn"
                      disabled={activeDay >= totalDaysForTrack}
                      onClick={() => handleSelectDay(activeDay + 1)}
                      aria-label="다음 Day"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>

                  <span className="day-progress-pill">
                    암기 {dayMasteredCount}/{baseCollectionWords.length}
                  </span>
                </>
              )}

              {focusedWordOverride && (
                <button
                  type="button"
                  className="mini-pill-btn active"
                  onClick={() => setFocusedWordOverride(null)}
                >
                  덱으로 복귀
                </button>
              )}
            </div>

            <div className="topbar-right">
              <div className="search-box-wrap">
                <div className="search-input-row">
                  <Search size={14} color="#8d8d8d" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    className="search-input"
                    placeholder="단어 · 뜻 · 결합 어휘 검색…"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => setSearchQuery('')}
                      aria-label="검색어 지우기"
                    >
                      <X size={13} />
                    </button>
                  ) : (
                    <span className="search-kbd-hint">⌘K</span>
                  )}
                </div>

                {searchFocused && searchResults.length > 0 && (
                  <div className="search-dropdown" role="listbox" aria-label="검색 결과">
                    {searchResults.map((item) => (
                      <button
                        key={item.w}
                        type="button"
                        className="search-result-item"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setFocusedWordOverride(item);
                          setSearchQuery('');
                          setSearchFocused(false);
                          player.pronounceSpecific(item);
                        }}
                      >
                        <span className="search-result-word">
                          <span>{item.w}</span>
                          {item.ipa && <span className="search-result-ipa">{item.ipa}</span>}
                        </span>
                        <span className="search-result-meaning">
                          {item.m[0]?.pos} {item.m[0]?.defs.slice(0, 2).join(', ')}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                className={`pane-toggle-btn pane-toggle-desktop-only ${
                  !rightCollapsed ? 'active' : ''
                }`}
                onClick={() => setRightCollapsed((p) => !p)}
                aria-label="우측 단어 리스트 패널 토글"
                title="단어 리스트 열기/접기 (L)"
              >
                <List size={15} />
              </button>
            </div>
          </div>

          {/* Slim Filter & Shortcut Strip */}
          {!focusedWordOverride && (
            <div className="sub-filter-bar">
              <div className="deck-filter-group">
                {isTrackView &&
                  FILTER_PILLS.map((fp) => (
                    <button
                      key={fp.value}
                      type="button"
                      className={`mini-pill-btn ${
                        store.settings.statusFilter === fp.value ? 'active' : ''
                      }`}
                      onClick={() => updateSettings({ statusFilter: fp.value })}
                    >
                      {fp.label}
                    </button>
                  ))}
                <button
                  type="button"
                  className={`mini-pill-btn ${shuffleSeed !== null ? 'active' : ''}`}
                  onClick={() =>
                    setShuffleSeed((prev) => (prev === null ? Date.now() % 100000 : null))
                  }
                  title="카드 순서 섞기"
                >
                  <Shuffle size={11} />
                  <span>셔플</span>
                </button>
              </div>

              <div className="shortcut-strip" aria-hidden="true">
                <span className="shortcut-strip-item"><kbd>Space</kbd> 뒤집기</span>
                <span className="shortcut-strip-item"><kbd>V</kbd> 발음</span>
                <span className="shortcut-strip-item"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 분류</span>
                <span className="shortcut-strip-item"><kbd>A</kbd> 오토</span>
                <span className="shortcut-strip-item"><kbd>L</kbd> 목록</span>
              </div>
            </div>
          )}

          {/* Centerpiece Flashcard */}
          <FlashcardStage
            word={currentWord}
            currentIndex={player.currentIndex}
            totalCount={activeDeckWords.length}
            maskMode={store.settings.maskMode}
            isRevealed={player.isRevealed}
            isAutoplaying={player.isAutoplaying}
            autoplayPhase={player.autoplayPhase}
            progress={player.progress}
            remainingSec={player.remainingSec}
            isSpeaking={player.isSpeaking}
            audioSource={player.audioSource}
            status={currentWord ? store.wordStatus[currentWord.w] : undefined}
            isBookmarked={Boolean(currentWord && bookmarkSet.has(currentWord.w))}
            onToggleReveal={player.toggleReveal}
            onPronounce={player.pronounceCurrent}
            onToggleBookmark={handleToggleBookmark}
            onSetStatus={handleSetWordStatus}
          />

          {/* Pinned Single-Row Control Dock */}
          <VocabControlBar
            disabled={activeDeckWords.length === 0}
            isAutoplaying={player.isAutoplaying}
            maskMode={store.settings.maskMode}
            autoPronounce={store.settings.autoPronounce}
            pronounceTwice={store.settings.pronounceTwice}
            autoplaySpeed={store.settings.autoplaySpeed}
            onPrev={player.goPrev}
            onNext={player.goNext}
            onToggleReveal={player.toggleReveal}
            onToggleAutoplay={player.toggleAutoplay}
            onPronounce={player.pronounceCurrent}
            onChangeMaskMode={(maskMode: MaskMode) => updateSettings({ maskMode })}
            onToggleAutoPronounce={() =>
              updateSettings({ autoPronounce: !store.settings.autoPronounce })
            }
            onTogglePronounceTwice={() =>
              updateSettings({ pronounceTwice: !store.settings.pronounceTwice })
            }
            onChangeSpeed={(autoplaySpeed: AutoplaySpeed) => updateSettings({ autoplaySpeed })}
          />
        </div>
      </main>

      {/* Right Live Deck Inspector Panel */}
      <DayWordList
        title={
          store.activeCollection === 'review:bookmarks'
            ? '내 단어장'
            : isTrackView
              ? `Day ${String(activeDay).padStart(2, '0')} 목록`
              : '복습 단어 목록'
        }
        words={activeDeckWords}
        activeWordStr={currentWord?.w}
        maskMode={store.settings.maskMode}
        wordStatus={store.wordStatus}
        bookmarks={bookmarkSet}
        isBookmarksView={store.activeCollection === 'review:bookmarks'}
        collapsed={rightCollapsed}
        onClosePanel={() => setRightCollapsed(true)}
        onSelectIndex={(idx) => player.jumpToIndex(idx, true)}
        onPronounceWord={player.pronounceSpecific}
        onToggleBookmark={handleToggleBookmark}
        onAddCustomWord={handleAddCustomWord}
        onDeleteCustomWord={handleDeleteCustomWord}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
