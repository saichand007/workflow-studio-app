import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import SearchIcon from '@mui/icons-material/Search';
import {
  Autocomplete,
  Avatar,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Radio,
  RadioGroup,
  Tab,
  Tabs,
  TextField,
  Tooltip,
} from '@mui/material';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { relativeTime, type NodeKind } from '../../features/workflow';
import { currentUser, templateOptions } from '../../data';
import type { TemplateCategory, TemplateVisibility, WorkflowGraph, WorkflowTemplate } from '../../types';

export type GalleryTab = 'all' | 'shared' | 'mine';

/** Categories and visibility options come from data/template-options.json */
export const CATEGORIES: TemplateCategory[] = templateOptions.categories;

const VISIBILITY_ICONS: Record<string, ReactNode> = {
  public: <PublicOutlinedIcon fontSize="inherit" />,
  groups: <GroupsOutlinedIcon fontSize="inherit" />,
  lock: <LockOutlinedIcon fontSize="inherit" />,
};
const VISIBILITY = Object.fromEntries(
  templateOptions.visibility.map((v) => [v.id, { label: v.label, help: v.help.replace('{team}', currentUser.team), icon: VISIBILITY_ICONS[v.icon] }]),
) as Record<TemplateVisibility, { label: string; help: string; icon: ReactNode }>;

const KIND_COLOR: Record<NodeKind, string> = { trigger: '#ea580c', tool: '#0284c7', ai: '#7c3aed', router: '#0d9488', human: '#b45309', output: '#db2777' };

const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

/** Tiny SVG thumbnail of a workflow graph: one bar per node, one curve per edge. */
export function GraphPreview({ graph }: { graph: WorkflowGraph }) {
  const W = 220;
  const H = 72;
  const { nodes, edges } = graph;
  if (!nodes.length) return <div className="tpl-preview tpl-preview--empty">Empty canvas</div>;
  const xs = nodes.map((n) => n.position.x);
  const ys = nodes.map((n) => n.position.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(1, Math.max(...xs) - minX + W);
  const spanY = Math.max(1, Math.max(...ys) - minY + H);
  const vb = `${minX - 40} ${minY - 40} ${spanX + 80} ${spanY + 80}`;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return (
    <svg className="tpl-preview" viewBox={vb} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {edges.map((e) => {
        const s = byId.get(e.source);
        const t = byId.get(e.target);
        if (!s || !t) return null;
        const x1 = s.position.x + W;
        const y1 = s.position.y + H / 2;
        const x2 = t.position.x;
        const y2 = t.position.y + H / 2;
        const mx = (x1 + x2) / 2;
        return <path key={e.id} d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`} className="tpl-preview__edge" />;
      })}
      {nodes.map((n) => (
        <g key={n.id}>
          <rect x={n.position.x} y={n.position.y} width={W} height={H} rx={16} className="tpl-preview__node" />
          <rect x={n.position.x + 16} y={n.position.y + 18} width={36} height={36} rx={9} fill={KIND_COLOR[n.data.kind]} />
          <rect x={n.position.x + 66} y={n.position.y + 24} width={120} height={10} rx={5} className="tpl-preview__line" />
          <rect x={n.position.x + 66} y={n.position.y + 42} width={80} height={8} rx={4} className="tpl-preview__line tpl-preview__line--faint" />
        </g>
      ))}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Template gallery                                                            */
/* -------------------------------------------------------------------------- */

interface GalleryProps {
  open: boolean;
  initialTab: GalleryTab;
  templates: WorkflowTemplate[];
  onClose: () => void;
  onUse: (id: string) => void;
  onDelete: (id: string) => void;
}

export function TemplateGalleryDialog({ open, initialTab, templates, onClose, onUse, onDelete }: GalleryProps) {
  const [tab, setTab] = useState<GalleryTab>(initialTab);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<TemplateCategory | 'All'>('All');
  const [confirmDelete, setConfirmDelete] = useState<WorkflowTemplate | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  // Others' private templates are never visible; team templates only within the same team.
  const visible = useMemo(
    () =>
      templates.filter(
        (t) => t.author.id === currentUser.id || t.visibility === 'public' || (t.visibility === 'team' && t.author.team === currentUser.team),
      ),
    [templates],
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visible
      .filter((t) => (tab === 'mine' ? t.author.id === currentUser.id : tab === 'shared' ? t.author.id !== currentUser.id : true))
      .filter((t) => category === 'All' || t.category === category)
      .filter((t) => !q || `${t.name} ${t.description} ${t.tags.join(' ')} ${t.author.name}`.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [visible, tab, category, query]);

  const counts = {
    all: visible.length,
    shared: visible.filter((t) => t.author.id !== currentUser.id).length,
    mine: visible.filter((t) => t.author.id === currentUser.id).length,
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" slotProps={{ paper: { className: 'tpl-gallery' } }}>
      <DialogTitle className="tpl-gallery__title">
        <div>
          Templates
          <div className="tpl-gallery__subtitle">Start from a workflow someone already built. Using a template copies it, so the original never changes.</div>
        </div>
        <IconButton onClick={onClose} aria-label="Close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <div className="tpl-gallery__filters">
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab value="all" label={`All (${counts.all})`} />
          <Tab value="shared" label={`Shared by others (${counts.shared})`} />
          <Tab value="mine" label={`My templates (${counts.mine})`} />
        </Tabs>
        <div className="tpl-gallery__search">
          <TextField
            placeholder="Search templates, tags or authors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
          />
          <div className="tpl-gallery__cats">
            {(['All', ...CATEGORIES] as const).map((c) => (
              <Chip key={c} label={c} size="small" color={category === c ? 'primary' : 'default'} variant={category === c ? 'filled' : 'outlined'} onClick={() => setCategory(c)} />
            ))}
          </div>
        </div>
      </div>

      <DialogContent dividers className="tpl-gallery__content">
        {list.length === 0 ? (
          <div className="tpl-gallery__empty">
            {tab === 'mine' ? 'You haven’t saved any templates yet. Use “Save as template” in the studio.' : 'No templates match your filters.'}
          </div>
        ) : (
          <div className="tpl-grid">
            {list.map((t) => {
              const mine = t.author.id === currentUser.id;
              return (
                <article key={t.id} className="tpl-card">
                  <div className="tpl-card__preview">
                    <GraphPreview graph={t} />
                  </div>
                  <div className="tpl-card__body">
                    <div className="tpl-card__row">
                      <Chip label={t.category} size="small" variant="outlined" />
                      <Tooltip title={VISIBILITY[t.visibility].help}>
                        <span className="tpl-card__vis">
                          {VISIBILITY[t.visibility].icon}
                          {VISIBILITY[t.visibility].label}
                        </span>
                      </Tooltip>
                    </div>
                    <h3 className="tpl-card__name">{t.name}</h3>
                    <p className="tpl-card__desc">{t.description}</p>
                    <div className="tpl-card__tags">
                      {t.tags.map((tag) => (
                        <span key={tag}>#{tag}</span>
                      ))}
                    </div>
                  </div>
                  <div className="tpl-card__foot">
                    <Avatar className="tpl-card__avatar">{mine ? 'ME' : initials(t.author.name)}</Avatar>
                    <div className="tpl-card__author">
                      <span>{mine ? 'You' : t.author.name}</span>
                      <span>
                        {t.nodes.length} nodes · {t.uses.toLocaleString()} uses · {relativeTime(t.updatedAt)}
                      </span>
                    </div>
                    {mine && (
                      <Tooltip title="Delete template">
                        <IconButton onClick={() => setConfirmDelete(t)} aria-label={`Delete ${t.name}`}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Button variant="contained" onClick={() => onUse(t.id)}>
                      Use
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </DialogContent>

      <Dialog open={Boolean(confirmDelete)} onClose={() => setConfirmDelete(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete “{confirmDelete?.name}”?</DialogTitle>
        <DialogContent>Workflows already started from it keep working. Nobody else will see the template any more.</DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              onDelete(confirmDelete!.id);
              setConfirmDelete(null);
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Save as template                                                            */
/* -------------------------------------------------------------------------- */

export interface TemplateFormValues {
  name: string;
  description: string;
  category: TemplateCategory;
  tags: string[];
  visibility: TemplateVisibility;
}

interface SaveProps {
  open: boolean;
  graph: WorkflowGraph;
  defaultName: string;
  defaultDescription: string;
  existingTags: string[];
  onClose: () => void;
  onSave: (values: TemplateFormValues) => void;
}

export function SaveTemplateDialog({ open, graph, defaultName, defaultDescription, existingTags, onClose, onSave }: SaveProps) {
  const [values, setValues] = useState<TemplateFormValues>({ name: '', description: '', category: CATEGORIES[0], tags: [], visibility: 'public' });
  const [touched, setTouched] = useState(false);

  // Prefill from the workflow each time the dialog opens
  useEffect(() => {
    if (open) {
      setValues((v) => ({ ...v, name: defaultName, description: defaultDescription }));
      setTouched(false);
    }
  }, [open, defaultName, defaultDescription]);

  const nameError = touched && !values.name.trim();
  const set = (patch: Partial<TemplateFormValues>) => setValues((v) => ({ ...v, ...patch }));

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Save as template</DialogTitle>
      <DialogContent className="tpl-save">
        <div className="tpl-save__preview">
          <GraphPreview graph={graph} />
          <span>
            {graph.nodes.length} nodes · {graph.edges.length} connections
          </span>
        </div>
        <TextField
          label="Template name"
          required
          fullWidth
          autoFocus
          value={values.name}
          error={nameError}
          helperText={nameError ? 'Give the template a name' : ' '}
          onChange={(e) => set({ name: e.target.value })}
          onBlur={() => setTouched(true)}
        />
        <TextField
          label="Description"
          fullWidth
          multiline
          minRows={2}
          value={values.description}
          placeholder="What problem does it solve? What needs configuring before use?"
          onChange={(e) => set({ description: e.target.value })}
        />
        <div className="tpl-save__row">
          <TextField select label="Category" value={values.category} onChange={(e) => set({ category: e.target.value as TemplateCategory })}>
            {CATEGORIES.map((c) => (
              <MenuItem key={c} value={c}>
                {c}
              </MenuItem>
            ))}
          </TextField>
          <Autocomplete
            multiple
            freeSolo
            size="small"
            options={existingTags}
            value={values.tags}
            onChange={(_, tags) => set({ tags: tags.map((t) => t.trim().toLowerCase()).filter(Boolean) })}
            renderInput={(params) => <TextField {...params} label="Tags" placeholder="Type and press Enter" />}
          />
        </div>
        <FormControl>
          <FormLabel className="tpl-save__label">Who can use it</FormLabel>
          <RadioGroup value={values.visibility} onChange={(e) => set({ visibility: e.target.value as TemplateVisibility })}>
            {templateOptions.visibility.map(({ id: v }) => (
              <FormControlLabel
                key={v}
                value={v}
                control={<Radio size="small" />}
                label={
                  <span className="tpl-save__vis">
                    <b>
                      {VISIBILITY[v].icon} {VISIBILITY[v].label}
                    </b>
                    <span>{VISIBILITY[v].help}</span>
                  </span>
                }
              />
            ))}
          </RadioGroup>
        </FormControl>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          disabled={!graph.nodes.length}
          onClick={() => {
            setTouched(true);
            if (!values.name.trim()) return;
            onSave({ ...values, name: values.name.trim(), description: values.description.trim() });
          }}
        >
          {values.visibility === 'private' ? 'Save template' : 'Publish template'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
