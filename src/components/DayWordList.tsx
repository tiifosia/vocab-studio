import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Star, Trash2, Volume2, X } from 'lucide-react';
import type { MaskMode, VocabWord, WordStatus } from '../types/vocab';

interface DayWordListProps {
  title: string;
  words: VocabWord[];
  activeWordStr: string | undefined;
  maskMode: MaskMode;
  wordStatus: Record<string, WordStatus>;
  bookmarks: Set<string>;
  isBookmarksView: boolean;
  collapsed: boolean;
  onClosePanel: () => void;
  onSelectIndex: (idx: number) => void;
  onPronounceWord: (word: VocabWord) => void;
  onToggleBookmark: (wordStr: string) => void;
  onAddCustomWord: (w: string, meaning: string, colloc: string, exEn: string, exKo: string) => void;
  onDeleteCustomWord: (wordStr: string) => void;
}

const STATUS_LABEL: Record<WordStatus, string> = {
  unknown: '몰라',
  unsure: '애매',
  mastered: '완료',
};

export function DayWordList({
  title,
  words,
  activeWordStr,
  maskMode,
  wordStatus,
  bookmarks,
  isBookmarksView,
  collapsed,
  onClosePanel,
  onSelectIndex,
  onPronounceWord,
  onToggleBookmark,
  onAddCustomWord,
  onDeleteCustomWord,
}: DayWordListProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [w, setW] = useState('');
  const [meaning, setMeaning] = useState('');
  const [colloc, setColloc] = useState('');
  const [exEn, setExEn] = useState('');
  const [exKo, setExKo] = useState('');

  const activeRowRef = useRef<HTMLDivElement | null>(null);

  // Smoothly keep active word visible inside the right panel scroll container
  useEffect(() => {
    if (!collapsed && activeRowRef.current) {
      activeRowRef.current.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [activeWordStr, collapsed]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!w.trim() || !meaning.trim()) return;
    onAddCustomWord(w.trim(), meaning.trim(), colloc.trim(), exEn.trim(), exKo.trim());
    setW('');
    setMeaning('');
    setColloc('');
    setExEn('');
    setExKo('');
    setShowAdd(false);
  };

  return (
    <aside
      className={`right-panel ${collapsed ? 'collapsed' : ''}`}
      aria-label="현재 덱 단어 리스트"
    >
      <div className="right-panel-header">
        <h3 className="wordlist-title">
          <span>{title}</span>
          <span className="wordlist-count">{words.length}</span>
        </h3>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isBookmarksView && (
            <button
              type="button"
              className="mini-pill-btn active"
              onClick={() => setShowAdd((p) => !p)}
            >
              <Plus size={12} />
              <span>추가</span>
            </button>
          )}
          <button
            type="button"
            className="icon-action-btn right-close-desktop"
            onClick={onClosePanel}
            aria-label="단어 리스트 접기"
            title="단어 리스트 접기 (L)"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="right-panel-scroll">
        {isBookmarksView && showAdd && (
          <form className="custom-form" onSubmit={handleSubmit}>
            <div className="custom-form-grid">
              <input
                type="text"
                className="form-input"
                placeholder="영단어 (예: ubiquitous)"
                value={w}
                onChange={(e) => setW(e.target.value)}
                required
              />
              <input
                type="text"
                className="form-input"
                placeholder="한국어 뜻 (쉼표로 다의어 구분)"
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                required
              />
              <input
                type="text"
                className="form-input"
                placeholder="결합 어휘 (선택, 예: ubiquitous computing - 뜻)"
                value={colloc}
                onChange={(e) => setColloc(e.target.value)}
              />
              <input
                type="text"
                className="form-input"
                placeholder="영어 예문 (선택)"
                value={exEn}
                onChange={(e) => setExEn(e.target.value)}
              />
              <input
                type="text"
                className="form-input"
                placeholder="예문 해석 (선택)"
                value={exKo}
                onChange={(e) => setExKo(e.target.value)}
              />
            </div>
            <div className="custom-form-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowAdd(false)}>
                취소
              </button>
              <button type="submit" className="btn-primary">
                저장
              </button>
            </div>
          </form>
        )}

        {words.length > 0 && (
          <div className="word-rows">
            {words.slice(0, 150).map((item, idx) => {
              const isActive = item.w === activeWordStr;
              const st = wordStatus[item.w];
              const isStarred = bookmarks.has(item.w);
              const summaryDefs = item.m
                .map((g) => `${g.pos} ${g.defs.slice(0, 2).join(', ')}`)
                .join(' · ');

              return (
                <div
                  key={item.w}
                  ref={isActive ? activeRowRef : null}
                  className={`word-row ${isActive ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className="row-speak-btn"
                    onClick={() => onPronounceWord(item)}
                    aria-label={`${item.w} 발음 듣기`}
                    title="미국식 발음 듣기"
                  >
                    <Volume2 size={13} />
                  </button>

                  <button
                    type="button"
                    className="row-main-btn"
                    onClick={() => onSelectIndex(idx)}
                  >
                    <div className="row-word-col">
                      <span
                        className={`row-headword ${
                          maskMode === 'hide-word' && !isActive ? 'blurred' : ''
                        }`}
                      >
                        {item.w}
                      </span>
                    </div>

                    <span
                      className={`row-defs ${
                        maskMode === 'hide-meaning' && !isActive ? 'blurred' : ''
                      }`}
                    >
                      {summaryDefs}
                    </span>
                  </button>

                  <div className="row-actions">
                    {st && (
                      <span className={`status-dot ${st === 'mastered' ? 'mastered' : ''}`}>
                        {STATUS_LABEL[st]}
                      </span>
                    )}
                    <button
                      type="button"
                      className={`icon-action-btn ${isStarred ? 'active' : ''}`}
                      onClick={() => onToggleBookmark(item.w)}
                      aria-label={isStarred ? '북마크 해제' : '북마크 저장'}
                    >
                      <Star size={13} fill={isStarred ? 'currentColor' : 'none'} />
                    </button>
                    {item.isCustom && (
                      <button
                        type="button"
                        className="icon-action-btn"
                        onClick={() => onDeleteCustomWord(item.w)}
                        aria-label="직접 추가한 단어 삭제"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
