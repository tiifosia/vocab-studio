import { useState, type FormEvent } from 'react';
import { Plus, Star, Trash2, Volume2 } from 'lucide-react';
import type { MaskMode, VocabWord, WordStatus } from '../types/vocab';

interface DayWordListProps {
  title: string;
  words: VocabWord[];
  activeWordStr: string | undefined;
  maskMode: MaskMode;
  wordStatus: Record<string, WordStatus>;
  bookmarks: Set<string>;
  isBookmarksView: boolean;
  onSelectIndex: (idx: number) => void;
  onPronounceWord: (word: VocabWord) => void;
  onToggleBookmark: (wordStr: string) => void;
  onAddCustomWord: (w: string, meaning: string, colloc: string, exEn: string, exKo: string) => void;
  onDeleteCustomWord: (wordStr: string) => void;
}

const STATUS_LABEL: Record<WordStatus, string> = {
  unknown: '몰라요',
  unsure: '애매함',
  mastered: '암기완료',
};

export function DayWordList({
  title,
  words,
  activeWordStr,
  maskMode,
  wordStatus,
  bookmarks,
  isBookmarksView,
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
    <section className="wordlist-section" aria-label="현재 덱 단어 목록">
      <div className="wordlist-header">
        <h3 className="wordlist-title">
          <span>{title}</span>
          <span className="wordlist-count">{words.length}단어</span>
        </h3>

        {isBookmarksView && (
          <button
            type="button"
            className="mini-pill-btn active"
            onClick={() => setShowAdd((p) => !p)}
          >
            <Plus size={13} />
            <span>단어 직접 추가</span>
          </button>
        )}
      </div>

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
              placeholder="한국어 뜻 (쉼표로 다의어 구분 가능)"
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              required
            />
          </div>
          <input
            type="text"
            className="form-input"
            placeholder="자주 결합하는 어휘 (선택, 예: ubiquitous computing - 유비쿼터스 컴퓨팅)"
            value={colloc}
            onChange={(e) => setColloc(e.target.value)}
          />
          <div className="custom-form-grid">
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
            <span style={{ fontSize: 11.5, color: '#8d8d8d' }}>
              추가한 단어의 발음은 브라우저 미국식(en-US) 음성으로 재생됩니다.
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setShowAdd(false)}>
                취소
              </button>
              <button type="submit" className="btn-primary">
                저장하기
              </button>
            </div>
          </div>
        </form>
      )}

      {words.length > 0 && (
        <div className="word-rows">
          {words.slice(0, 120).map((item, idx) => {
            const isActive = item.w === activeWordStr;
            const st = wordStatus[item.w];
            const isStarred = bookmarks.has(item.w);
            const summaryDefs = item.m
              .map((g) => `${g.pos} ${g.defs.slice(0, 2).join(', ')}`)
              .join(' · ');

            return (
              <div key={item.w} className={`word-row ${isActive ? 'active' : ''}`}>
                <button
                  type="button"
                  className="row-speak-btn"
                  onClick={() => onPronounceWord(item)}
                  aria-label={`${item.w} 발음 듣기`}
                  title="미국식 발음 듣기"
                >
                  <Volume2 size={14} />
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
                    {item.ipa && maskMode !== 'hide-word' && (
                      <span className="row-ipa">{item.ipa}</span>
                    )}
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
                    <span className={`status-mini-chip ${st === 'mastered' ? 'mastered' : ''}`}>
                      {STATUS_LABEL[st]}
                    </span>
                  )}
                  <button
                    type="button"
                    className={`icon-action-btn ${isStarred ? 'active' : ''}`}
                    onClick={() => onToggleBookmark(item.w)}
                    aria-label={isStarred ? '북마크 해제' : '북마크 저장'}
                  >
                    <Star size={14} fill={isStarred ? 'currentColor' : 'none'} />
                  </button>
                  {item.isCustom && (
                    <button
                      type="button"
                      className="icon-action-btn"
                      onClick={() => onDeleteCustomWord(item.w)}
                      aria-label="직접 추가한 단어 삭제"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
