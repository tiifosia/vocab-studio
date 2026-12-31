import { X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { key: 'Space', desc: '뜻 · 예문 뒤집기 / 오토플레이 중 정지' },
  { key: 'Enter', desc: '뜻 펼치기 → 이미 펼쳐져 있으면 다음 단어' },
  { key: '← / →', desc: '이전 / 다음 단어' },
  { key: 'V', desc: '현재 영단어 미국식 발음 듣기' },
  { key: '1 / 2 / 3', desc: '몰라요(1) · 애매함(2) · 암기완료(3) 분류 후 다음' },
  { key: 'A', desc: '오토플레이 (자동 발음·뜻 공개·자동 넘김) 시작/정지' },
  { key: 'B', desc: '가림 모드 전환 (뜻 가리기 → 단어 가리기 → 전체 보기)' },
  { key: 'S', desc: '내 단어장 북마크(★) 토글' },
  { key: '⌘K 또는 /', desc: '5,400+ 전체 영단어·한국어 뜻 즉시 검색' },
  { key: '[ 또는 ⌘\\', desc: '좌측 트랙 사이드바 접기 / 펴기 (집중 모드)' },
  { key: 'L', desc: '우측 현재 덱 단어 리스트 패널 열기 / 접기' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="키보드 단축키 안내"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">MacBook Pro 키보드 단축키</h3>
          <button
            type="button"
            className="icon-action-btn"
            onClick={onClose}
            aria-label="닫기"
          >
            <X size={16} />
          </button>
        </div>

        <div className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <div key={item.key} className="shortcut-row">
              <span className="shortcut-desc">{item.desc}</span>
              <kbd>{item.key}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
