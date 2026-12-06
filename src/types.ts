import type { StudioEdge, StudioNode } from './features/workflow/types';

/** App-level domain types shared by pages, stores and mock data. */

export interface AppUser {
  id: string;
  name: string;
  team: string;
}

/** One of data/template-options.json `categories` */
export type TemplateCategory = string;
export type TemplateVisibility = 'public' | 'team' | 'private';

export interface WorkflowGraph {
  nodes: StudioNode[];
  edges: StudioEdge[];
}

/** A reusable workflow that anyone allowed by `visibility` can start from. */
export interface WorkflowTemplate extends WorkflowGraph {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  tags: string[];
  author: AppUser;
  visibility: TemplateVisibility;
  createdAt: number;
  updatedAt: number;
  /** How many times the template has been used to start a workflow */
  uses: number;
}

/** A workflow the current user is building in the studio. */
export interface SavedWorkflow extends WorkflowGraph {
  id: string;
  name: string;
  description: string;
  updatedAt: number;
  /** Template this workflow started from, if any */
  fromTemplateId?: string;
}

export interface MarkdownDoc {
  id: string;
  title: string;
  author: string;
  updatedAt: number;
  tags: string[];
  content: string;
}
