import { createContext, useContext } from 'react';
import type { RunSnapshot } from './engine/deriveState';
import type { EdgeRunStatus, NodeRunState } from './types';

export interface StudioContextValue {
  snapshot: RunSnapshot;
  edgeStatuses: Record<string, EdgeRunStatus>;
  elapsed: number;
  /** false in "Editor" mode: hides the execution overlay */
  showExecution: boolean;
  selectedNodeId: string | null;
  selectNode: (id: string | null) => void;
}

export const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside <StudioContext.Provider>');
  return ctx;
}

const IDLE: NodeRunState = { status: 'idle', progress: 0, attempt: 0 };

export function useNodeRun(id: string): NodeRunState {
  const { snapshot, showExecution } = useStudio();
  if (!showExecution) return IDLE;
  return snapshot.nodes[id] ?? IDLE;
}

export function useEdgeRun(id: string): EdgeRunStatus {
  const { edgeStatuses, showExecution } = useStudio();
  if (!showExecution) return 'idle';
  return edgeStatuses[id] ?? 'idle';
}
