import type { GroupStatus } from '../types';

interface Props {
  groups: GroupStatus[];
  selectedGroup: string | null;
  onSelect: (jid: string | null) => void;
  onCancel: (jid: string) => void;
}

export function GroupList({ groups, selectedGroup, onSelect, onCancel }: Props) {
  return (
    <div className="group-list">
      <button
        className={`group-item ${selectedGroup === null ? 'selected' : ''}`}
        onClick={() => onSelect(null)}
      >
        <span className="group-dot all" />
        <span className="group-name">All groups</span>
      </button>
      {groups.map((g) => (
        <div key={g.jid} className={`group-item ${selectedGroup === g.jid ? 'selected' : ''}`}>
          <button className="group-btn" onClick={() => onSelect(g.jid)}>
            <span className={`group-dot ${g.active ? 'active' : 'idle'}`} />
            <span className="group-name">
              {g.name}
              {g.isMain && <span className="main-badge">main</span>}
            </span>
          </button>
          {g.active && (
            <button
              className="cancel-btn"
              onClick={(e) => { e.stopPropagation(); onCancel(g.jid); }}
              title="Cancel running task"
            >
              Stop
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
