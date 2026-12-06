import { Handle, Position, type NodeProps } from '@xyflow/react';
import { memo, type ReactNode } from 'react';
import { MiniMarkdown, NodeIcon, StatusChip } from '../components/common';
import { partialText } from '../engine/deriveState';
import { payloadToText } from '../engine/format';
import { useNodeRun } from '../StudioContext';
import type { StudioNode } from '../types';
import './nodes.less';
import { cx } from './StepNode';

/** Visualize / output node that renders the final result inline, streaming while it runs. */
export const OutputNode = memo(function OutputNode({ id, data, selected }: NodeProps<StudioNode>) {
  const run = useNodeRun(id);
  const busy = run.status === 'running' || run.status === 'retrying';

  let body: ReactNode;
  if (run.status === 'success' && run.output !== undefined) {
    body = <MiniMarkdown text={payloadToText(run.output)} />;
  } else if (busy && run.streamTarget !== undefined) {
    body = <MiniMarkdown text={partialText(payloadToText(run.streamTarget), run.progress)} caret />;
  } else if (busy) {
    body = <div className="ws-output__placeholder ws-shimmer-text">Rendering…</div>;
  } else {
    body = (
      <div className="ws-output__placeholder">
        <div className="ws-skeleton" style={{ width: '80%' }} />
        <div className="ws-skeleton" style={{ width: '62%' }} />
        <div className="ws-skeleton" style={{ width: '70%' }} />
        <span>Output appears here when the run reaches this step.</span>
      </div>
    );
  }

  return (
    <div className={cx('ws-node ws-node--output', `ws-node--${run.status}`, selected && 'is-selected')}>
      {busy && <span className="ws-node__halo" aria-hidden />}
      <Handle type="target" position={Position.Left} className="ws-handle" />

      <div className="ws-node__head">
        <NodeIcon icon={data.icon} kind={data.kind} />
        <div className="ws-node__titles">
          <div className="ws-node__title">{data.title}</div>
          <div className="ws-node__desc">{data.description}</div>
        </div>
      </div>

      <div className="ws-output__bar">
        <span>{data.meta}</span>
        <StatusChip run={run} />
      </div>
      <div className="ws-output__body nowheel">{body}</div>
    </div>
  );
});
