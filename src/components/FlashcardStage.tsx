import { BookOpen, Eye, Link2, Sparkles, Star, Volume2 } from 'lucide-react';
import type { AutoplayPhase } from '../hooks/useVocabPlayer';
import type { MaskMode, VocabWord, WordStatus } from '../types/vocab';
import type { PronounceSource } from '../utils/audioEngine';

interface FlashcardStageProps {
  word: VocabWord | undefined;
  currentIndex: number;
  totalCount: number;
  maskMode: MaskMode;
  isRevealed: boolean;
  isAutoplaying: boolean;
  autoplayPhase: AutoplayPhase;
  progress: number;
  remainingSec: number;
  isSpeaking: boolean;
  audioSource: PronounceSource;
  status: WordStatus | undefined;
  isBookmarked: boolean;
  onToggleReveal: () => void;
  onPronounce: () => void;
  onToggleBookmark: (wordStr: string) => void;
  onSetStatus: (wordStr: string, status: WordStatus) => void;
}

function highlightTargetWord(sentence: string, headword: string) {
  const stem = headword.length >= 5 ? headword.slice(0, -1) : headword;
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(\\b${escaped}[a-zA-Z]*\\b)`, 'gi');
  const parts = sentence.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={idx} className="example-highlight">
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function FlashcardStage({
  word,
  currentIndex,
  totalCount,
  maskMode,
  isRevealed,
  isAutoplaying,
  autoplayPhase,
  progress,
  remainingSec,
  isSpeaking,
  audioSource,
  status,
  isBookmarked,
  onToggleReveal,
  onPronounce,
  onToggleBookmark,
  onSetStatus,
}: FlashcardStageProps) {
  if (!word) {
    return (
      <div className="empty-stage">
        <Sparkles size={24} color="#8d8d8d" />
        <p className="empty-title">현재 조건에 해당하는 단어가 없습니다</p>
        <p className="empty-desc">
          필터를 ‘전체’로 바꾸거나 다른 Day·트랙을 선택해 학습을 이어가 보세요.
        </p>
      </div>
    );
  }

  const effectiveRevealed =
    maskMode === 'show-all' ? (isAutoplaying ? isRevealed : true) : isRevealed;
  const showWord = maskMode !== 'hide-word' || effectiveRevealed;
  const showMeaning = maskMode === 'hide-word' || effectiveRevealed;
  const showExamplesAndCollocs = effectiveRevealed;

  const trackLabels: string[] = [];
  if (word.tr.includes('csat') && !word.lv.includes('수능')) trackLabels.push('수능·평가원');
  if (word.tr.includes('toeic') && !word.lv.includes('TOEIC')) trackLabels.push('토익 850+');
  if (word.tr.includes('poly') && !word.lv.includes('다의어')) trackLabels.push('다의어');

  const deckPct = totalCount > 0 ? ((currentIndex + 1) / totalCount) * 100 : 0;
  const hasExamples = showExamplesAndCollocs && word.ex.length > 0;

  return (
    <section
      className={`flashcard ${isAutoplaying ? 'autoplaying' : ''}`}
      aria-label="영단어 플래시카드"
    >
      <div className="card-deck-progress-line" aria-hidden="true">
        <div className="card-deck-progress-fill" style={{ width: `${deckPct}%` }} />
      </div>

      <div className="card-top-bar">
        <div className="card-badges">
          <span className="badge-pill accent">{word.lv}</span>
          {trackLabels.map((lbl) => (
            <span key={lbl} className="badge-pill">
              {lbl}
            </span>
          ))}
          <span className="badge-pill">US {audioSource === 'tts' ? 'TTS' : 'MP3'}</span>
          <span className="card-counter">
            {currentIndex + 1} / {totalCount}
          </span>
        </div>

        <button
          type="button"
          className={`star-btn ${isBookmarked ? 'active' : ''}`}
          onClick={() => onToggleBookmark(word.w)}
          aria-label={isBookmarked ? '내 단어장에서 제거' : '내 단어장에 저장'}
          title={isBookmarked ? '북마크 해제 (S)' : '내 단어장에 저장 (S)'}
        >
          <Star size={15} fill={isBookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="headword-block">
        {showWord ? (
          <>
            <div className="headword-main">
              <h2 className="headword-text">{word.w}</h2>
              {word.ipa && <span className="ipa-text">{word.ipa}</span>}
            </div>
            <button
              type="button"
              className={`pronounce-btn ${isSpeaking ? 'speaking' : ''}`}
              onClick={onPronounce}
              aria-label={`${word.w} 미국식 발음 듣기`}
              title="미국식 발음 듣기 (V)"
            >
              <Volume2 size={16} />
              <span>발음 듣기</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            className="hidden-word-prompt"
            onClick={onToggleReveal}
          >
            <span>뜻을 보고 영단어를 떠올려 보세요</span>
            <span style={{ fontSize: 11.5, color: '#8d8d8d' }}>Space · 정답 & 발음 확인</span>
          </button>
        )}
      </div>

      <div className="card-body-region">
        {!showMeaning ? (
          <button
            type="button"
            className="reveal-mask-box"
            onClick={onToggleReveal}
          >
            <Eye size={20} />
            <span className="reveal-mask-title">
              클릭하거나 Space 키를 눌러 다의어 뜻 · 결합 어휘 · 예문 보기
            </span>
            <span className="reveal-mask-sub">
              품사별 뜻 {word.m.reduce((n, g) => n + g.defs.length, 0)}개
              {word.col?.length ? ` · 결합 어휘 ${word.col.length}개` : ''}
              {word.ex.length ? ` · 예문 ${word.ex.length}개` : ''}
            </span>
          </button>
        ) : (
          <div className={`card-details-grid ${hasExamples ? '' : 'single-col'}`}>
            <div className="card-col-left">
              <div className="meanings-list">
                {word.m.map((group) => (
                  <div key={group.pos} className="meaning-pos-group">
                    <span className="pos-tag">{group.pos}</span>
                    <ol className="defs-ol">
                      {group.defs.map((def, idx) => (
                        <li key={idx} className="def-item">
                          {group.defs.length > 1 && <span className="def-num">{idx + 1}.</span>}
                          <span>{def}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>

              {!showExamplesAndCollocs ? (
                <button
                  type="button"
                  className="hidden-word-prompt"
                  onClick={onToggleReveal}
                  style={{ justifyContent: 'center' }}
                >
                  <span>클릭 또는 Space로 영단어 · 결합 어휘 · 예문 공개</span>
                </button>
              ) : (
                word.col &&
                word.col.length > 0 && (
                  <div className="colloc-section">
                    <div className="section-micro-title">
                      <Link2 size={11} />
                      <span>자주 결합하는 어휘 (COLLOCATIONS)</span>
                    </div>
                    <div className="colloc-chips">
                      {word.col.map((c, i) => (
                        <div key={i} className="colloc-chip">
                          <span className="colloc-phrase">{c.phrase}</span>
                          <span className="colloc-meaning">{c.meaning}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>

            {hasExamples && (
              <div className="card-col-right">
                <div className="section-micro-title">
                  <BookOpen size={11} />
                  <span>실전 예문 (EXAMPLES)</span>
                </div>
                <div className="examples-section">
                  {word.ex.map((ex, i) => (
                    <div key={i} className="example-card">
                      <p className="example-en">{highlightTargetWord(ex.en, word.w)}</p>
                      <p className="example-ko">{ex.ko}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {isAutoplaying && (
        <div className="autoplay-progress-wrap">
          <div className="autoplay-progress-meta">
            <span>
              {autoplayPhase === 'recall'
                ? '오토플레이 · 단어 듣고 뜻 떠올리기'
                : '오토플레이 · 다의어 뜻 · 결합 어휘 · 예문 확인'}
            </span>
            <span>{remainingSec.toFixed(1)}s</span>
          </div>
          <div className="progress-track" aria-hidden="true">
            <div
              className="progress-fill"
              style={{ width: `${Math.round(progress * 1000) / 10}%` }}
            />
          </div>
        </div>
      )}

      <div className="grade-row" role="group" aria-label="단어 암기 상태 분류">
        <button
          type="button"
          className={`grade-btn ${status === 'unknown' ? 'active' : ''}`}
          onClick={() => onSetStatus(word.w, 'unknown')}
        >
          <span>몰라요</span>
          <span className="grade-key">1</span>
        </button>
        <button
          type="button"
          className={`grade-btn ${status === 'unsure' ? 'active' : ''}`}
          onClick={() => onSetStatus(word.w, 'unsure')}
        >
          <span>애매함</span>
          <span className="grade-key">2</span>
        </button>
        <button
          type="button"
          className={`grade-btn ${status === 'mastered' ? 'active' : ''}`}
          onClick={() => onSetStatus(word.w, 'mastered')}
        >
          <span>암기완료</span>
          <span className="grade-key">3</span>
        </button>
      </div>
    </section>
  );
}
