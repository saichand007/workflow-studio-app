import { BaseEdge, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import { memo } from 'react';
import { useEdgeRun } from '../StudioContext';
import './edges.less';

const PARTICLES = 3;
const FLOW_SECONDS = 1.4;

/**
 * Edge that reflects execution state:
 *  idle    – neutral line
 *  active  – data in flight: glowing, dashes marching + particles travelling the path
 *  done    – path that was taken (success colour)
 *  skipped – branch not taken (faded, dashed)
 */
export const ExecutionEdge = memo(function ExecutionEdge(props: EdgeProps) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected } = props;
  const status = useEdgeRun(id);

  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 14,
    offset: 18,
  });

  return (
    <g className={`ws-edge ws-edge--${status}${selected ? ' is-selected' : ''}`}>
      {status === 'active' && <path d={path} className="ws-edge__glow" fill="none" />}
      <BaseEdge id={id} path={path} markerEnd={`url(#ws-arrow-${status})`} className="ws-edge__line" />
      {status === 'active' && (
        <>
          <path d={path} className="ws-edge__dash" fill="none" />
          {Array.from({ length: PARTICLES }).map((_, i) => (
            <circle key={i} r={3.6} className="ws-edge__particle">
              <animateMotion
                dur={`${FLOW_SECONDS}s`}
                repeatCount="indefinite"
                // negative begin staggers the particles evenly along the path
                begin={`-${(i * FLOW_SECONDS) / PARTICLES}s`}
                path={path}
                rotate="auto"
              />
            </circle>
          ))}
        </>
      )}
    </g>
  );
});

/** Arrowheads per status. Render once inside the canvas. */
export function EdgeMarkers() {
  const statuses = ['idle', 'active', 'done', 'skipped'] as const;
  return (
    <svg className="ws-edge-markers" aria-hidden>
      <defs>
        {statuses.map((s) => (
          <marker
            key={s}
            id={`ws-arrow-${s}`}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 9 5 L 0 9 z" className={`ws-arrow ws-arrow--${s}`} />
          </marker>
        ))}
      </defs>
    </svg>
  );
}
