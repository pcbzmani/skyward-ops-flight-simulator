import React from 'react';
import { BookOpen, X, Lightbulb } from 'lucide-react';
import { AVIATION_GUIDE } from '../data/encyclopedia';
import type { StageId } from '../types/flight';

interface GuideModalProps {
  currentStage: StageId;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ currentStage, onClose }) => {
  // Sort so current stage's chapter appears first!
  const sorted = [...AVIATION_GUIDE].sort((a, b) => {
    if (a.stage === currentStage) return -1;
    if (b.stage === currentStage) return 1;
    return 0;
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ marginBottom: 14 }}>
          <h2 className="panel-title" style={{ fontSize: '1.15rem' }}>
            <BookOpen size={20} color="var(--cyan)" />
            Aviation Academy — How Real Flights Work
          </h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close guide">
            <X size={16} /> Close
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sorted.map((topic) => {
            const isCurrent = topic.stage === currentStage;
            return (
              <div
                key={topic.id}
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: isCurrent ? 'rgba(56, 189, 248, 0.1)' : 'var(--bg-card)',
                  border: `1px solid ${isCurrent ? 'var(--cyan)' : 'var(--border-subtle)'}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                  <span className={`badge ${isCurrent ? 'badge-cyan' : 'badge-emerald'}`}>{topic.badge}</span>
                  {isCurrent && <span className="badge badge-amber">CURRENT PHASE</span>}
                  <strong className="display" style={{ fontSize: '1rem' }}>{topic.title}</strong>
                </div>
                <p style={{ margin: '0 0 8px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>{topic.summary}</p>
                <ul style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {topic.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'rgba(251, 191, 36, 0.1)',
                    border: '1px solid rgba(251, 191, 36, 0.3)',
                    fontSize: '0.8rem',
                    color: '#fde68a',
                  }}
                >
                  <Lightbulb size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span><strong>Pilot Tip:</strong> {topic.pilotTip}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
