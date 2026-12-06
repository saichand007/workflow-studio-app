import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import type {
  DocMetaDto,
  GraphDto,
  NavItemDto,
  NodeLibraryDto,
  RunScriptDto,
  TemplateDataDto,
  TemplateOptionsDto,
  UsersDataDto,
  WorkflowDto,
} from './schemas/types';

/**
 * Loads every mock data file in this folder, checks it against its JSON Schema
 * (schemas/*.schema.json) and a few cross-references, and exports it typed.
 * Adding a file is enough to add data: a new workflows/*.json, templates/*.json,
 * runs/*.json or docs/*.md (listed in docs/index.json) shows up without code changes.
 */

/* ------------------------------- schemas ------------------------------- */

const schemaFiles = import.meta.glob<object>('./schemas/*.schema.json', { eager: true, import: 'default' });
const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
addFormats(ajv);
for (const schema of Object.values(schemaFiles)) ajv.addSchema(schema);

/** Validate `data` against a schema by its $id (e.g. "workflow.schema.json"). Throws a readable error. */
export function validate<T>(schemaId: string, data: unknown, label: string): T {
  const check = ajv.getSchema(schemaId);
  if (!check) throw new Error(`Unknown schema ${schemaId}`);
  if (!check(data)) throw new Error(`${label} does not match ${schemaId}:\n${ajv.errorsText(check.errors, { dataVar: label, separator: '\n' })}`);
  return data as T;
}

/** Edges must point at nodes that exist, and router edges at branches that exist. */
function checkGraph(graph: GraphDto, label: string) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  if (nodes.size !== graph.nodes.length) throw new Error(`${label}: duplicate node ids`);
  for (const e of graph.edges) {
    if (!nodes.has(e.source) || !nodes.has(e.target)) throw new Error(`${label}: edge ${e.id} points at a node that doesn't exist`);
    const branches = nodes.get(e.source)!.branches;
    if (e.sourceBranch && !branches?.some((b) => b.id === e.sourceBranch)) throw new Error(`${label}: edge ${e.id} leaves from unknown branch "${e.sourceBranch}"`);
  }
}

const load = <T,>(files: Record<string, unknown>, schemaId: string) =>
  Object.entries(files)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, data]) => validate<T>(schemaId, data, path.replace('./', 'data/')));

/* -------------------------------- files -------------------------------- */

export const workflows = load<WorkflowDto>(import.meta.glob('./workflows/*.json', { eager: true, import: 'default' }), 'workflow.schema.json');
export const runScripts = load<RunScriptDto>(import.meta.glob('./runs/*.json', { eager: true, import: 'default' }), 'run-script.schema.json');
export const templateData = load<TemplateDataDto>(import.meta.glob('./templates/*.json', { eager: true, import: 'default' }), 'template.schema.json');

import usersJson from './users.json';
import docsIndexJson from './docs/index.json';
import nodeLibraryJson from './node-library.json';
import navigationJson from './navigation.json';
import templateOptionsJson from './template-options.json';

export const usersData = validate<UsersDataDto>('users.schema.json', usersJson, 'data/users.json');
export const nodeLibrary = validate<NodeLibraryDto>('node-library.schema.json', nodeLibraryJson, 'data/node-library.json');
export const navigation = validate<{ items: NavItemDto[] }>('navigation.schema.json', navigationJson, 'data/navigation.json').items;
export const templateOptions = validate<TemplateOptionsDto>('template-options.schema.json', templateOptionsJson, 'data/template-options.json');
const docsIndex = validate<DocMetaDto[]>('docs-index.schema.json', docsIndexJson, 'data/docs/index.json');

/** Markdown documents: metadata from docs/index.json, content from the .md files. */
const markdownFiles = import.meta.glob<string>('./docs/*.md', { eager: true, query: '?raw', import: 'default' });
export const docsData = docsIndex.map((meta) => {
  const content = markdownFiles[`./docs/${meta.file}`];
  if (content === undefined) throw new Error(`data/docs/index.json: ${meta.file} not found in data/docs`);
  return { ...meta, content };
});

/* --------------------------- cross-references --------------------------- */

const userIds = new Set(usersData.users.map((u) => u.id));
if (!userIds.has(usersData.currentUserId)) throw new Error('data/users.json: currentUserId is not in users');
for (const wf of workflows) checkGraph(wf, `workflow ${wf.id}`);
for (const t of templateData) {
  checkGraph(t, `template ${t.id}`);
  if (!userIds.has(t.authorId)) throw new Error(`template ${t.id}: unknown authorId ${t.authorId}`);
  if (!templateOptions.categories.includes(t.category)) throw new Error(`template ${t.id}: unknown category ${t.category}`);
}
for (const r of runScripts) {
  const wf = workflows.find((w) => w.id === r.workflowId);
  if (!wf) throw new Error(`run script for ${r.workflowId}: no such workflow`);
  const ids = new Set(wf.nodes.map((n) => n.id));
  for (const id of [...Object.keys(r.durations), ...Object.keys(r.approvals ?? {}), ...Object.keys(r.failures ?? {})])
    if (!ids.has(id)) throw new Error(`run script for ${r.workflowId}: unknown node ${id}`);
}

export const currentUser = usersData.users.find((u) => u.id === usersData.currentUserId)!;
export const findUser = (id: string) => usersData.users.find((u) => u.id === id);
