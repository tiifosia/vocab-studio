import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Gauge,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';
import type { AutoplaySpeed, MaskMode } from '../types/vocab';

interface VocabControlBarProps {
  disabled: boolean;
  isAutoplaying: boolean;
  maskMode: MaskMode;
  autoPronounce: boolean;
  pronounceTwice: boolean;
  autoplaySpeed: AutoplaySpeed;
  onPrev: () => void;
  onNext: () => void;
  onToggleReveal: () => void;
  onToggleAutoplay: () => void;
  onPronounce: () => void;
  onChangeMaskMode: (mode: MaskMode) => void;
  onToggleAutoPronounce: () => void;
  onTogglePronounceTwice: () => void;
  onChangeSpeed: (speed: AutoplaySpeed) => void;
}

const MASK_OPTIONS: { value: MaskMode; label: string }[] = [
  { value: 'hide-meaning', label: '뜻 가리기' },
  { value: 'hide-word', label: '단어 가리기' },
  { value: 'show-all', label: '전체 보기' },
];

const SPEED_OPTIONS: { value: AutoplaySpeed; label: string }[] = [
  { value: 'fast', label: '빠름' },
  { value: 'normal', label: '보통' },
  { value: 'relaxed', label: '여유' },
];

export function VocabControlBar({
  disabled,
  isAutoplaying,
  maskMode,
  autoPronounce,
  pronounceTwice,
  autoplaySpeed,
  onPrev,
  onNext,
  onToggleReveal,
  onToggleAutoplay,
  onPronounce,
  onChangeMaskMode,
  onToggleAutoPronounce,
  onTogglePronounceTwice,
  onChangeSpeed,
}: VocabControlBarProps) {
  return (
    <section className="control-dock" aria-label="단어 학습 컨트롤">
      <div className="transport-row">
        <button
          type="button"
          className="transport-btn"
          onClick={onPrev}
          disabled={disabled}
          aria-label="이전 단어"
          title="이전 단어 (←)"
        >
          <ChevronLeft size={20} />
        </button>

        <button
          type="button"
          className="transport-btn"
          onClick={onToggleReveal}
          disabled={disabled}
          aria-label="뜻 뒤집기 / 펼치기"
          title="뜻 뒤집기 / 펼치기 (Space)"
        >
          <Eye size={18} />
        </button>

        <button
          type="button"
          className="autoplay-main-btn"
          onClick={onToggleAutoplay}
          disabled={disabled}
          aria-label={isAutoplaying ? '오토플레이 정지' : '오토플레이 시작'}
          title="오토플레이 자동 넘김 (A)"
        >
          {isAutoplaying ? (
            <>
              <Pause size={17} fill="currentColor" />
              <span>오토플레이 정지</span>
            </>
          ) : (
            <>
              <Play size={17} fill="currentColor" />
              <span>오토플레이 시작</span>
            </>
          )}
        </button>

        <button
          type="button"
          className="transport-btn"
          onClick={onPronounce}
          disabled={disabled}
          aria-label="미국식 발음 듣기"
          title="발음 듣기 (V)"
        >
          <Volume2 size={18} />
        </button>

        <button
          type="button"
          className="transport-btn"
          onClick={onNext}
          disabled={disabled}
          aria-label="다음 단어"
          title="다음 단어 (→)"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="params-grid">
        <div className="param-group">
          <div className="param-label">
            <EyeOff size={12} />
            <span>플래시카드 가림 모드 (B)</span>
          </div>
          <div className="pill-row" role="group" aria-label="가림 모드">
            {MASK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`param-pill ${maskMode === opt.value ? 'active' : ''}`}
                onClick={() => onChangeMaskMode(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="param-group">
          <div className="param-label">
            <Volume2 size={12} />
            <span>미국식 단어 발음 설정</span>
          </div>
          <div className="pill-row">
            <button
              type="button"
              className={`param-pill ${autoPronounce ? 'active' : ''}`}
              onClick={onToggleAutoPronounce}
            >
              자동발음 {autoPronounce ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`param-pill ${pronounceTwice ? 'active' : ''}`}
              onClick={onTogglePronounceTwice}
            >
              {pronounceTwice ? '2회 연속' : '1회 재생'}
            </button>
          </div>
        </div>

        <div className="param-group">
          <div className="param-label">
            <Gauge size={12} />
            <span>오토플레이 속도</span>
          </div>
          <div className="pill-row" role="group" aria-label="오토플레이 속도">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`param-pill ${autoplaySpeed === opt.value ? 'active' : ''}`}
                onClick={() => onChangeSpeed(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
