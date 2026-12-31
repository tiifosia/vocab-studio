import { useRef } from 'react';
import {
  AlertCircle,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Download,
  Flame,
  GraduationCap,
  HelpCircle,
  Keyboard,
  Layers,
  Star,
  Upload,
  X,
} from 'lucide-react';
import {
  DAILY_WORD_GOAL,
  type CollectionKey,
  type TrackId,
  type VocabTrackMeta,
} from '../types/vocab';

interface SidebarProps {
  tracks: VocabTrackMeta[];
  trackCounts: Record<TrackId, number>;
  activeCollection: CollectionKey;
  unknownCount: number;
  unsureCount: number;
  masteredCount: number;
  bookmarkCount: number;
  totalWords: number;
  todayCount: number;
  streak: number;
  isOpen: boolean;
  desktopCollapsed: boolean;
  onClose: () => void;
  onSelectCollection: (col: CollectionKey) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenShortcuts: () => void;
}

const TRACK_ICONS: Record<TrackId, typeof BookOpen> = {
  all: BookOpen,
  csat: GraduationCap,
  toeic: Briefcase,
  poly: Layers,
};

export function Sidebar({
  tracks,
  trackCounts,
  activeCollection,
  unknownCount,
  unsureCount,
  masteredCount,
  bookmarkCount,
  totalWords,
  todayCount,
  streak,
  isOpen,
  desktopCollapsed,
  onClose,
  onSelectCollection,
  onExportJson,
  onImportJson,
  onOpenShortcuts,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const goalPct = Math.min(100, Math.round((todayCount / DAILY_WORD_GOAL) * 100));

  const choose = (col: CollectionKey) => {
    onSelectCollection(col);
    onClose();
  };

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`sidebar ${isOpen ? 'open' : ''} ${
          desktopCollapsed ? 'desktop-collapsed' : ''
        }`}
        aria-label="단어장 탐색"
      >
        <div className="sidebar-header">
          <div className="brand-mark">
            <div className="brand-icon" aria-hidden="true">V</div>
            <div>
              <div className="brand-title">VOCAB STUDIO</div>
              <div className="brand-sub">수능 고난도 · 토익 850+</div>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="메뉴 닫기"
          >
            <X size={15} />
          </button>
        </div>

        <div className="stats-card">
          <div className="stats-row">
            <div>
              <div className="stats-label">오늘 학습한 영단어</div>
              <div className="stats-value-row">
                <span className="stats-value">{todayCount}</span>
                <span className="stats-goal">/ {DAILY_WORD_GOAL} 목표</span>
              </div>
            </div>
            <div className="streak-badge">
              <Flame size={12} />
              <span>{streak}일 연속</span>
            </div>
          </div>
          <div className="stats-bar-track" aria-hidden="true">
            <div className="stats-bar-fill" style={{ width: `${goalPct}%` }} />
          </div>
          <div className="mastery-summary-row">
            <span>누적 암기완료</span>
            <span>
              <strong>{masteredCount.toLocaleString()}</strong> / {totalWords.toLocaleString()}
            </span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <div>
            <div className="nav-section-title">시험별 어휘 트랙</div>
            <div className="nav-list">
              {tracks.map((tr) => {
                const colKey = `track:${tr.id}` as CollectionKey;
                const Icon = TRACK_ICONS[tr.id] ?? BookOpen;
                const isActive = activeCollection === colKey;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => choose(colKey)}
                  >
                    <span className="nav-item-main">
                      <span className="nav-item-icon">
                        <Icon size={14} />
                      </span>
                      <span className="nav-item-title">{tr.title}</span>
                    </span>
                    <span className="nav-item-count">
                      {(trackCounts[tr.id] ?? 0).toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="nav-section-title">분류별 집중 복습</div>
            <div className="nav-list">
              <button
                type="button"
                className={`nav-item ${activeCollection === 'review:unknown' ? 'active' : ''}`}
                onClick={() => choose('review:unknown')}
              >
                <span className="nav-item-main">
                  <span className="nav-item-icon">
                    <AlertCircle size={14} />
                  </span>
                  <span className="nav-item-title">몰라요 집중 복습</span>
                </span>
                <span className="nav-item-count">{unknownCount}</span>
              </button>

              <button
                type="button"
                className={`nav-item ${activeCollection === 'review:unsure' ? 'active' : ''}`}
                onClick={() => choose('review:unsure')}
              >
                <span className="nav-item-main">
                  <span className="nav-item-icon">
                    <HelpCircle size={14} />
                  </span>
                  <span className="nav-item-title">애매함 다시 보기</span>
                </span>
                <span className="nav-item-count">{unsureCount}</span>
              </button>

              <button
                type="button"
                className={`nav-item ${activeCollection === 'review:bookmarks' ? 'active' : ''}`}
                onClick={() => choose('review:bookmarks')}
              >
                <span className="nav-item-main">
                  <span className="nav-item-icon">
                    <Star
                      size={14}
                      fill={activeCollection === 'review:bookmarks' ? 'currentColor' : 'none'}
                    />
                  </span>
                  <span className="nav-item-title">내 단어장</span>
                </span>
                <span className="nav-item-count">{bookmarkCount}</span>
              </button>

              <button
                type="button"
                className={`nav-item ${activeCollection === 'review:mastered' ? 'active' : ''}`}
                onClick={() => choose('review:mastered')}
              >
                <span className="nav-item-main">
                  <span className="nav-item-icon">
                    <CheckCircle2 size={14} />
                  </span>
                  <span className="nav-item-title">암기완료 보관함</span>
                </span>
                <span className="nav-item-count">{masteredCount}</span>
              </button>
            </div>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="footer-btn-row">
            <button type="button" className="footer-btn" onClick={onExportJson}>
              <Download size={12} />
              <span>내보내기</span>
            </button>
            <button
              type="button"
              className="footer-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={12} />
              <span>불러오기</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJson(file);
              e.target.value = '';
            }}
          />
          <button type="button" className="footer-btn full" onClick={onOpenShortcuts}>
            <Keyboard size={12} />
            <span>단축키 안내 (?)</span>
          </button>
        </div>
      </aside>
    </>
  );
}
