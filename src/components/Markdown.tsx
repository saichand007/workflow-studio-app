import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import GithubSlugger from 'github-slugger';
import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';
import './components.less';

/* Shared markdown building blocks: a read-only renderer and a CodeMirror source editor. */

const remarkPlugins = [remarkGfm];
const rehypePlugins = [rehypeSlug, [rehypeHighlight, { detect: true, ignoreMissing: true }]] as never[];

export function MarkdownViewer({ source, compact = false }: { source: string; compact?: boolean }) {
  return (
    <div className={`md-prose${compact ? ' md-prose--compact' : ''}`}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        components={{ a: ({ node: _node, ...props }) => <a {...props} target={props.href?.startsWith('#') ? undefined : '_blank'} rel="noreferrer noopener" /> }}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  theme: 'light' | 'dark';
  placeholder?: string;
  /** CSS height, e.g. '100%' or '220px' */
  height?: string;
  lineNumbers?: boolean;
  autoFocus?: boolean;
}

export function MarkdownEditor({ value, onChange, theme, placeholder, height = '100%', lineNumbers = false, autoFocus }: MarkdownEditorProps) {
  const extensions = useMemo(() => [markdown({ base: markdownLanguage, codeLanguages: languages }), EditorView.lineWrapping], []);
  return (
    <div className="md-editor">
      <CodeMirror
        value={value}
        theme={theme}
        height={height}
        extensions={extensions}
        placeholder={placeholder ?? 'Write markdown…'}
        basicSetup={{ lineNumbers, foldGutter: false, highlightActiveLine: false }}
        onChange={onChange}
        autoFocus={autoFocus}
      />
    </div>
  );
}

export interface TocItem {
  id: string;
  text: string;
  depth: number;
}

/** Headings (##, ###) with the same ids rehype-slug gives them, for a table of contents. */
export function useToc(source: string): TocItem[] {
  return useMemo(() => {
    const slugger = new GithubSlugger();
    const items: TocItem[] = [];
    let inFence = false;
    for (const line of source.split('\n')) {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      const m = !inFence && /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
      if (!m) continue;
      const text = m[2].replace(/[*_`]/g, '');
      const id = slugger.slug(text);
      if (m[1].length > 1) items.push({ id, text, depth: m[1].length });
    }
    return items;
  }, [source]);
}

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
