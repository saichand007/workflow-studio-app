import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Check } from 'lucide-react';
import { memo } from 'react';
import { NodeIcon, StatusChip } from '../components/common';
import { useNodeRun } from '../StudioContext';
import type { StudioNode } from '../types';
import './nodes.less';
import { cx } from './StepNode';

/** Switch / router node with one source handle per branch. */
export const RouterNode = memo(function RouterNode({ id, data, selected }: NodeProps<StudioNode>) {
  const run = useNodeRun(id);
  const busy = run.status === 'running' || run.status === 'retrying';
  const decided = run.status === 'success' && run.matchedBranch;

  return (
    <div className={cx('ws-node ws-node--router', `ws-node--${run.status}`, selected && 'is-selected')}>
      {busy && <span className="ws-node__halo" aria-hidden />}
      <Handle type="target" position={Position.Left} className="ws-handle" />

      <div className="ws-node__head">
        <NodeIcon icon={data.icon} kind={data.kind} />
        <div className="ws-node__titles">
          <div className="ws-node__title">{data.title}</div>
          <div className="ws-node__desc">{data.description}</div>
        </div>
        <StatusChip run={run} />
      </div>

      <div className="ws-branches">
        <div className="ws-branches__label">Branches</div>
        <div className={cx('ws-branches__list', busy && 'is-evaluating')}>
          {data.branches?.map((b, i) => {
            const matched = decided && run.matchedBranch === b.id;
            const dimmed = decided && !matched;
            return (
              <div
                key={b.id}
                className={cx('ws-branch', `ws-branch--${b.id}`, matched && 'is-matched', dimmed && 'is-dimmed')}
                style={{ animationDelay: `${i * 0.18}s` }}
              >
                <span className="ws-branch__swatch" />
                <span className="ws-branch__label">{b.label}</span>
                <span className="ws-branch__rule">{b.rule}</span>
                {matched && <Check size={12} strokeWidth={3} className="ws-branch__check" />}
                <Handle type="source" id={b.id} position={Position.Right} className="ws-handle ws-handle--branch" />
              </div>
            );
          })}
        </div>
      </div>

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
    </div>
  );
});
