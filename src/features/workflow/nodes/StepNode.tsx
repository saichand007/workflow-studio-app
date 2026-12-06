import { Handle, Position, type NodeProps } from '@xyflow/react';
import { memo } from 'react';
import { NodeIcon, StatusChip } from '../components/common';
import { useNodeRun } from '../StudioContext';
import type { StudioNode } from '../types';
import './nodes.less';

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/** Generic step: trigger, integration/tool or AI node. */
export const StepNode = memo(function StepNode({ id, data, selected }: NodeProps<StudioNode>) {
  const run = useNodeRun(id);
  const busy = run.status === 'running' || run.status === 'retrying';
  const isAi = data.kind === 'ai';

  let meta = data.meta;
  if (isAi && busy && run.streamUsage) {
    meta = `Generating · ${Math.round(run.streamUsage.output * run.progress)} tok`;
  } else if (isAi && run.status === 'success' && run.usage) {
    meta = `${data.meta} · ${run.usage.output} tok`;
  }

  return (
    <div
      className={cx(
        'ws-node',
        `ws-node--${run.status}`,
        `ws-node--kind-${data.kind}`,
        selected && 'is-selected',
      )}
    >
      {busy && <span className="ws-node__halo" aria-hidden />}
      {data.kind !== 'trigger' && <Handle type="target" position={Position.Left} className="ws-handle" />}

      <div className="ws-node__head">
        <NodeIcon icon={data.icon} kind={data.kind} />
        <div className="ws-node__titles">
          <div className="ws-node__title">{data.title}</div>
          <div className="ws-node__desc">{data.description}</div>
        </div>
      </div>

      <div className="ws-node__foot">
        <span className={cx('ws-node__meta', isAi && busy && 'ws-shimmer-text')}>{meta}</span>
        <StatusChip run={run} />
      </div>

      {run.status === 'retrying' && run.error && <div className="ws-node__note ws-node__note--warn">{run.error}</div>}
      {run.status === 'waiting' && run.actionTitle && <div className="ws-node__note ws-node__note--action">{run.actionTitle}</div>}
      {run.status === 'failed' && run.error && <div className="ws-node__note ws-node__note--error">{run.error}</div>}

      {busy && (
        <div className="ws-node__progress" aria-hidden>
          {run.expectedDuration === undefined ? (
            // live mode: completion time unknown
            <span className="is-indeterminate" />
          ) : (
            <span style={{ width: `${Math.max(4, run.progress * 100)}%` }} />
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} className="ws-handle" />
    </div>
  );
});
