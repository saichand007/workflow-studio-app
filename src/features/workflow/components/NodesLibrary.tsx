import { GripVertical, PanelLeft, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { StepNodeData } from '../types';
import { DRAG_MIME } from './Canvas';
import { NodeIcon } from './common';

export interface LibraryGroup {
  label: string;
  items: StepNodeData[];
}

/** Palette of draggable nodes. The groups come from data (data/node-library.json via the studio page). */
export function NodesLibrary({ open, setOpen, groups: library }: { open: boolean; setOpen: (v: boolean) => void; groups: LibraryGroup[] }) {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return library;
    return library.map((g) => ({
      ...g,
      items: g.items.filter((i) => `${i.title} ${i.description}`.toLowerCase().includes(s)),
    })).filter((g) => g.items.length);
  }, [q, library]);

  if (!open) {
    return (
      <button className="ws-floating-pill ws-floating-pill--left" onClick={() => setOpen(true)}>
        Nodes Library
        <PanelLeft size={15} />
      </button>
    );
  }

  return (
    <aside className="ws-library">
      <div className="ws-library__head">
        <span>Nodes Library</span>
        <button className="ws-iconbtn ws-iconbtn--sm" onClick={() => setOpen(false)} title="Close">
          <X size={15} />
        </button>
      </div>
      <label className="ws-search">
        <Search size={14} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search nodes" />
      </label>
      <div className="ws-library__list">
        {groups.map((g) => (
          <div key={g.label} className="ws-library__group">
            <div className="ws-library__label">{g.label}</div>
            {g.items.map((item) => (
              <div
                key={item.title}
                className="ws-libitem"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_MIME, JSON.stringify(item));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                title="Drag onto the canvas"
              >
                <NodeIcon icon={item.icon} kind={item.kind} size="sm" />
                <div className="ws-libitem__text">
                  <div className="ws-libitem__title">{item.title}</div>
                  <div className="ws-libitem__desc">{item.description}</div>
                </div>
                <GripVertical size={14} className="ws-libitem__grip" />
              </div>
            ))}
          </div>
        ))}
        {!groups.length && <div className="ws-empty">No nodes match “{q}”.</div>}
      </div>
    </aside>
  );
}
