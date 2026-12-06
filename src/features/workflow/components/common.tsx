import {
  Archive,
  Ban,
  Bot,
  Check,
  Database,
  DatabaseZap,
  Eye,
  CreditCard,
  FileText,
  Filter,
  Hand,
  MessageSquare,
  Server,
  ShieldCheck,
  UserCheck,
  Globe,
  LoaderCircle,
  Mail,
  PenLine,
  RefreshCw,
  Sparkles,
  Split,
  Timer,
  Webhook,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { formatDuration, payloadToText } from '../engine/format';
import type { IconKey, NodeKind, NodeRunState, NodeRunStatus, Payload, RunStatus } from '../types';
import { useStudio } from '../StudioContext';
import './components.less';

export const ICONS: Record<IconKey, LucideIcon> = {
  webhook: Webhook,
  globe: Globe,
  database: Database,
  sparkles: Sparkles,
  split: Split,
  pen: PenLine,
  mail: Mail,
  archive: Archive,
  databaseZap: DatabaseZap,
  eye: Eye,
  zap: Zap,
  bot: Bot,
  filter: Filter,
  timer: Timer,
  userCheck: UserCheck,
  creditCard: CreditCard,
  shield: ShieldCheck,
  fileText: FileText,
  message: MessageSquare,
  server: Server,
};

export const KIND_LABEL: Record<NodeKind, string> = {
  trigger: 'Trigger',
  tool: 'Integration',
  ai: 'AI step',
  router: 'Logic',
  human: 'Human step',
  output: 'Output',
};

export function NodeIcon({ icon, kind, size = 'md' }: { icon: IconKey; kind: NodeKind; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = ICONS[icon];
  const px = size === 'sm' ? 13 : size === 'lg' ? 18 : 15;
  return (
    <span className={`ws-icon ws-icon--${kind} ws-icon--${size}`}>
      <Icon size={px} strokeWidth={2} />
    </span>
  );
}

/* ------------------------------ status ------------------------------ */

const STATUS_LABEL: Record<NodeRunStatus, string> = {
  idle: 'Idle',
  running: 'Running',
  retrying: 'Retrying',
  waiting: 'Action needed',
  success: 'Completed',
  failed: 'Failed',
  skipped: 'Skipped',
};

export function StatusIcon({ status, size = 12 }: { status: NodeRunStatus; size?: number }) {
  switch (status) {
    case 'running':
      return <LoaderCircle size={size} className="ws-spin" />;
    case 'retrying':
      return <RefreshCw size={size} className="ws-spin" />;
    case 'waiting':
      return <Hand size={size} />;
    case 'success':
      return <Check size={size} strokeWidth={3} />;
    case 'failed':
      return <X size={size} strokeWidth={3} />;
    case 'skipped':
      return <Ban size={size} />;
    default:
      return null;
  }
}

/** Compact chip shown in node headers and the inspector. Live-updates while running. */
export function StatusChip({ run }: { run: NodeRunState }) {
  const { elapsed } = useStudio();
  if (run.status === 'idle') return null;

  let text: string = STATUS_LABEL[run.status];
  if (run.status === 'running' && run.startedAt !== undefined) {
    text = formatDuration(elapsed - run.startedAt);
  } else if (run.status === 'retrying') {
    text = `Retry ${run.attempt}/${run.maxAttempts ?? '?'}`;
  } else if (run.status === 'success' && run.startedAt !== undefined && run.endedAt !== undefined) {
    text = formatDuration(run.endedAt - run.startedAt);
  }

  return (
    // key on status so the "pop" animation replays when the status changes
    <span key={run.status} className={`ws-chip ws-chip--${run.status}`}>
      <StatusIcon status={run.status} size={11} />
      <span className="ws-chip__text">{text}</span>
    </span>
  );
}

const RUN_LABEL: Record<RunStatus, string> = {
  idle: 'Queued',
  running: 'Running',
  waiting: 'Waiting for action',
  completed: 'Completed',
  failed: 'Failed',
};

export function RunBadge({ status }: { status: RunStatus }) {
  return (
    <span className={`ws-runbadge ws-runbadge--${status}`}>
      <span className="ws-runbadge__dot" />
      {RUN_LABEL[status]}
    </span>
  );
}

/* --------------------------- mini markdown -------------------------- */

function inline(text: string): ReactNode[] {
  // **bold** only – enough for LLM-style summaries
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

export function MiniMarkdown({ text, caret = false }: { text: string; caret?: boolean }) {
  const lines = text.split('\n');
  return (
    <div className="ws-md">
      {lines.map((line, i) => {
        const last = i === lines.length - 1;
        const tail = caret && last ? <span className="ws-caret" /> : null;
        if (line.trim() === '') return <div key={i} className="ws-md__gap">{tail}</div>;
        if (/^[•-]\s/.test(line))
          return (
            <div key={i} className="ws-md__li">
              <span className="ws-md__bullet" />
              <span>
                {inline(line.replace(/^[•-]\s/, ''))}
                {tail}
              </span>
            </div>
          );
        return (
          <p key={i}>
            {inline(line)}
            {tail}
          </p>
        );
      })}
    </div>
  );
}

/* ------------------------------ payload ----------------------------- */

/** Light JSON syntax colouring without a dependency. */
function highlightJson(json: string): ReactNode[] {
  const re = /("(?:\\.|[^"\\])*"\s*:)|("(?:\\.|[^"\\])*")|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(json))) {
    if (m.index > last) out.push(json.slice(last, m.index));
    const cls = m[1] ? 'key' : m[2] ? 'str' : m[3] ? 'bool' : 'num';
    out.push(
      <span key={k++} className={`ws-json-${cls}`}>
        {m[0]}
      </span>,
    );
    last = re.lastIndex;
  }
  if (last < json.length) out.push(json.slice(last));
  return out;
}

export function PayloadView({ payload, caret = false, clamp = false }: { payload: Payload | undefined; caret?: boolean; clamp?: boolean }) {
  if (payload === undefined) return null;
  if (typeof payload === 'string') {
    return (
      <div className={`ws-payload ws-payload--text${clamp ? ' ws-payload--clamp' : ''}`}>
        <MiniMarkdown text={payload} caret={caret} />
      </div>
    );
  }
  return (
    <pre className={`ws-payload ws-payload--json${clamp ? ' ws-payload--clamp' : ''}`}>
      <code>{highlightJson(payloadToText(payload))}</code>
    </pre>
  );
}
