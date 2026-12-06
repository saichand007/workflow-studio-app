import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { uuid } from '../features/workflow';
import { currentUser, docsData } from '../data';
import type { MarkdownDoc } from '../types';

interface DocsState {
  docs: MarkdownDoc[];
  saveDoc: (id: string, patch: Pick<MarkdownDoc, 'title' | 'content'>) => void;
  createDoc: () => MarkdownDoc;
  deleteDoc: (id: string) => void;
  resetDocs: () => void;
}

/** Seed documents: metadata from data/docs/index.json, content from data/docs/*.md */
const seedDocs = (): MarkdownDoc[] =>
  docsData.map((d) => ({ id: d.id, title: d.title, author: d.author, updatedAt: Date.parse(d.updatedAt), tags: [...d.tags], content: d.content }));

/** Mock document store for the Markdown screen, kept in localStorage. */
export const useDocsStore = create<DocsState>()(
  persist(
    (set) => ({
      docs: seedDocs(),
      saveDoc: (id, patch) =>
        set((s) => ({ docs: s.docs.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d)) })),
      createDoc: () => {
        const doc: MarkdownDoc = {
          id: `doc_${uuid().slice(0, 8)}`,
          title: 'Untitled document',
          author: currentUser.name,
          updatedAt: Date.now(),
          tags: ['draft'],
          content: '# Untitled document\n\nStart writing here. Markdown and **GFM** (tables, task lists) are supported.\n',
        };
        set((s) => ({ docs: [doc, ...s.docs] }));
        return doc;
      },
      deleteDoc: (id) => set((s) => ({ docs: s.docs.filter((d) => d.id !== id) })),
      resetDocs: () => set({ docs: seedDocs() }),
    }),
    { name: 'wfs.docs', version: 1 },
  ),
);
