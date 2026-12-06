import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import SearchIcon from '@mui/icons-material/Search';
import VerticalSplitOutlinedIcon from '@mui/icons-material/VerticalSplitOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import {
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  InputBase,
  List,
  ListItemButton,
  ListItemText,
  Snackbar,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { MarkdownEditor, MarkdownViewer, useToc, wordCount } from '../../components/Markdown';
import { relativeTime } from '../../features/workflow';
import { useDocsStore } from '../../store/docsStore';
import { useUiStore } from '../../store/uiStore';
import './markdown.less';

type EditView = 'write' | 'split' | 'preview';
interface Draft {
  title: string;
  content: string;
}

/** Screen 3: mock markdown documents, shown read-only or edited side by side with a live preview. */
export default function MarkdownPage() {
  const theme = useUiStore((s) => s.theme);
  const { docs, saveDoc, createDoc, deleteDoc } = useDocsStore();
  const { docId } = useParams();
  const navigate = useNavigate();

  const doc = docs.find((d) => d.id === docId) ?? docs[0];
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null); // null = read-only mode
  const [view, setView] = useState<EditView>('split');
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const editing = draft !== null;
  const dirty = editing && doc && (draft.title !== doc.title || draft.content !== doc.content);
  const source = draft?.content ?? doc?.content ?? '';
  const toc = useToc(source);

  // Fix up the URL when it points at nothing (first visit or deleted doc)
  useEffect(() => {
    if (doc && doc.id !== docId) navigate(`/docs/${doc.id}`, { replace: true });
  }, [doc, docId, navigate]);

  /** Ask before throwing away unsaved edits. */
  const guarded = useCallback((run: () => void) => (dirty ? setPending(() => run) : run()), [dirty]);

  const openDoc = (id: string) =>
    id !== doc?.id &&
    guarded(() => {
      setDraft(null);
      navigate(`/docs/${id}`);
    });

  const startEdit = () => doc && setDraft({ title: doc.title, content: doc.content });
  const save = useCallback(() => {
    if (!doc || !draft) return;
    saveDoc(doc.id, { title: draft.title.trim() || 'Untitled document', content: draft.content });
    setDraft(null);
    setToast('Document saved');
  }, [doc, draft, saveDoc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, save]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? docs.filter((d) => `${d.title} ${d.tags.join(' ')} ${d.content}`.toLowerCase().includes(q)) : docs;
  }, [docs, query]);

  const words = wordCount(source);

  return (
    <div className="docs-page">
      {/* ------------------------------ document list ------------------------------ */}
      <aside className="docs-sidebar">
        <div className="docs-sidebar__head">
          <span>Documents</span>
          <Tooltip title="New document">
            <IconButton
              aria-label="New document"
              onClick={() =>
                guarded(() => {
                  const d = createDoc();
                  navigate(`/docs/${d.id}`);
                  setDraft({ title: d.title, content: d.content });
                  setView('split');
                })
              }
            >
              <AddIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </div>
        <TextField
          className="docs-sidebar__search"
          placeholder="Search documents"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
        />
        <List className="docs-sidebar__list" dense>
          {filtered.map((d) => (
            <ListItemButton key={d.id} selected={d.id === doc?.id} onClick={() => openDoc(d.id)} className="docs-sidebar__item">
              <ListItemText primary={d.title} secondary={`${d.author} · ${relativeTime(d.updatedAt)}`} />
            </ListItemButton>
          ))}
          {!filtered.length && <div className="docs-sidebar__empty">No documents match “{query}”.</div>}
        </List>
      </aside>

      {/* -------------------------------- document --------------------------------- */}
      {doc ? (
        <section className="docs-main">
          <header className="docs-toolbar">
            <div className="docs-toolbar__title">
              {editing ? (
                <InputBase
                  className="docs-toolbar__input"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  inputProps={{ 'aria-label': 'Document title' }}
                />
              ) : (
                <h1>{doc.title}</h1>
              )}
              {editing ? (
                <Chip size="small" color={dirty ? 'warning' : 'primary'} variant="outlined" label={dirty ? 'Editing · unsaved' : 'Editing'} />
              ) : (
                <Chip size="small" variant="outlined" icon={<MenuBookOutlinedIcon />} label="Read only" />
              )}
            </div>

            <div className="docs-toolbar__actions">
              <ToggleButtonGroup
                size="small"
                exclusive
                value={editing ? 'edit' : 'read'}
                onChange={(_, v) => {
                  if (v === 'edit' && !editing) startEdit();
                  if (v === 'read' && editing) guarded(() => setDraft(null));
                }}
              >
                <ToggleButton value="read">
                  <MenuBookOutlinedIcon fontSize="small" /> Read
                </ToggleButton>
                <ToggleButton value="edit">
                  <EditOutlinedIcon fontSize="small" /> Edit
                </ToggleButton>
              </ToggleButtonGroup>

              {editing ? (
                <>
                  <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)} aria-label="Editor layout">
                    <ToggleButton value="write" aria-label="Write">
                      <Tooltip title="Write"><EditNoteOutlinedIcon fontSize="small" /></Tooltip>
                    </ToggleButton>
                    <ToggleButton value="split" aria-label="Split">
                      <Tooltip title="Side by side"><VerticalSplitOutlinedIcon fontSize="small" /></Tooltip>
                    </ToggleButton>
                    <ToggleButton value="preview" aria-label="Preview">
                      <Tooltip title="Preview"><VisibilityOutlinedIcon fontSize="small" /></Tooltip>
                    </ToggleButton>
                  </ToggleButtonGroup>
                  <Button color="inherit" onClick={() => guarded(() => setDraft(null))}>
                    Cancel
                  </Button>
                  <Tooltip title="Save (Ctrl/⌘ + S)">
                    <span>
                      <Button variant="contained" onClick={save} disabled={!dirty}>
                        Save
                      </Button>
                    </span>
                  </Tooltip>
                </>
              ) : (
                <Tooltip title="Delete document">
                  <IconButton aria-label="Delete document" onClick={() => setConfirmDelete(true)}>
                    <DeleteOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </div>
          </header>

          {editing ? (
            <div className={`docs-edit docs-edit--${view}`}>
              {view !== 'preview' && (
                <div className="docs-edit__source">
                  <MarkdownEditor value={draft.content} onChange={(content) => setDraft({ ...draft, content })} theme={theme} lineNumbers autoFocus />
                </div>
              )}
              {view !== 'write' && (
                <div className="docs-edit__preview">
                  <MarkdownViewer source={draft.content} />
                </div>
              )}
              <footer className="docs-edit__status">
                <span>Markdown · GFM tables, task lists and code blocks</span>
                <span>
                  {words.toLocaleString()} words · {draft.content.length.toLocaleString()} characters
                </span>
              </footer>
            </div>
          ) : (
            <div className="docs-read">
              <article className="docs-read__article" onDoubleClick={startEdit}>
                <div className="docs-read__meta">
                  <span>{doc.author}</span>
                  <span>Updated {relativeTime(doc.updatedAt)}</span>
                  <span>{Math.max(1, Math.round(words / 200))} min read</span>
                  {doc.tags.map((t) => (
                    <Chip key={t} size="small" label={t} />
                  ))}
                </div>
                <MarkdownViewer source={doc.content} />
              </article>
              {toc.length > 0 && (
                <nav className="docs-read__toc" aria-label="On this page">
                  <div className="docs-read__toclabel">On this page</div>
                  {toc.map((h) => (
                    <a key={h.id} href={`#${h.id}`} className={`is-depth-${h.depth}`} onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}>
                      {h.text}
                    </a>
                  ))}
                </nav>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="docs-main docs-main--empty">
          <p>No documents yet.</p>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate(`/docs/${createDoc().id}`)}>
            New document
          </Button>
        </section>
      )}

      <Dialog open={Boolean(pending)} onClose={() => setPending(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Discard unsaved changes?</DialogTitle>
        <DialogContent>Your edits to “{doc?.title}” haven’t been saved.</DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setPending(null)}>
            Keep editing
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              const run = pending;
              setPending(null);
              setDraft(null);
              run?.();
            }}
          >
            Discard
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete “{doc?.title}”?</DialogTitle>
        <DialogContent>This removes the document from the mock store in your browser.</DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              setConfirmDelete(false);
              if (doc) deleteDoc(doc.id);
              navigate('/docs', { replace: true });
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(toast)} autoHideDuration={3000} onClose={() => setToast(null)} message={toast} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </div>
  );
}
