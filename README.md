# Flowline Studio (frontend only)

A React app with five screens, reached from a side menu:

| Screen | Route | What it does |
| --- | --- | --- |
| **Example: API positions** | `/examples/api-positions` | "Expense Report Approval". The workflow, its node positions, and the live state of every node and edge come from the API. A manager approval waits for you: approve or reject it in the side panel. |
| **Example: auto-layout** | `/examples/auto-layout` | "Customer Onboarding". The API sends **no positions**, so the screen lays the graph out with **ELK** or **dagre** (toggle in the header). The identity check fails first (retry or skip), then a compliance review waits for approval. |
| **Workflow Studio** | `/studio` | Build a workflow: drag nodes from the library, connect them, edit node settings, branches and markdown notes, **Auto-layout**, **Save** (Ctrl/⌘+S), **Open** saved workflows, **Save as template** (Everyone / My team / Only me), and a **Templates** gallery to start from templates shared by others. |
| **Workflow Studio (dagre)** | `/studio-dagre` | The same studio, but **Auto-layout** uses `@dagrejs/dagre` (MIT) instead of elkjs. Use it to compare the two engines side by side. Saved workflows and templates are shared between both studios; each keeps its own unsaved canvas. |
| **Markdown Docs** | `/docs/:id` | Mock documents shown **read-only** (with a table of contents) or **edited** in CodeMirror with a live preview (write / split / preview). Save, cancel, new, delete. |

Both example screens poll `GET /runs/:id/state` once a second (pause with the **Live** switch), show pending actions as cards with their buttons and fields, and have an **API response** tab with the raw JSON. **Start new run** runs the workflow again from the start.

All data is mocked, and all of it lives as plain JSON and markdown files in `src/data` (see [Data and schemas](#data-and-schemas)). No screen has a hardcoded node, edge, template, menu item or document: everything is built from those files at load time. Templates, saved workflows and docs are kept in the browser's localStorage through Zustand stores (`src/store`), so it acts like a backend: saved workflows, published templates and edited docs survive a reload. Clear localStorage to reset.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build
```

## API schema (`src/data/schemas`)

The contract is defined twice and kept in step: as JSON Schema (`workflow.schema.json`, `run-state.schema.json`, …), which validates the data at runtime, and as TypeScript types (`src/data/schemas/types.ts`) for the code. The example screens use only these types, so the mock in `src/api/mockApi.ts` can be replaced by `fetch` calls with the same signatures. The mock checks every run-state response against `run-state.schema.json` before returning it.

| Endpoint | Returns | Notes |
| --- | --- | --- |
| `GET /api/workflows/:id` | `WorkflowDto` | Nodes (`type`, `title`, `icon`, `branches`, optional `position`) and edges (`source`, `target`, optional `sourceBranch`). |
| `GET /api/workflows/:id/runs/latest` | `RunStateDto` | The latest run of a workflow. |
| `GET /api/runs/:runId/state` | `RunStateDto` | Polled while the run is live. |
| `POST /api/workflows/:id/runs` | `RunStateDto` | Starts a new run. |
| `POST /api/runs/:runId/actions/:actionId` | `RunStateDto` | Body `{ optionId, values }`. Resolves a pending action. |

`RunStateDto` holds a state per node and per edge, keyed by their ids:

```jsonc
{
  "runId": "run_1001", "workflowId": "wf_expense_approval",
  "status": "waiting",                     // queued | running | waiting | completed | failed
  "startedAt": "2026-12-06T19:09:11Z", "updatedAt": "2026-12-06T19:09:20Z",
  "nodes": {
    "route":   { "status": "succeeded", "selectedBranch": "warm", "output": { "total": 1240 } },
    "auto":    { "status": "skipped" },
    "manager": {
      "status": "waiting",                 // pending | running | waiting | succeeded | failed | skipped
      "pendingAction": {
        "id": "act_manager", "kind": "approval",   // approval | input | error
        "title": "Approve $1,240.00 for Berlin offsite travel?",
        "assignee": "Priya Nair (manager)",
        "options": [{ "id": "approve", "label": "Approve", "intent": "primary" },
                    { "id": "reject",  "label": "Reject",  "intent": "danger" }],
        "fields":  [{ "name": "comment", "label": "Comment for the employee", "type": "textarea" }]
      }
    }
  },
  "edges": {
    "e4": { "status": "skipped" },         // idle | active | traversed | skipped
    "e5": { "status": "active", "itemCount": 1 }
  }
}
```

`src/api/mappers.ts` converts these DTOs into React Flow nodes/edges and the status the node components draw. A `waiting` node gets an amber pulsing border and shows the action title.

## Data and schemas

Everything the screens show comes from `src/data`. Components never declare nodes or edges in code: workflows, templates and the node library are graph data, and `api/mappers.ts` (`toCanvasGraph`, `toNodeData`) turns them into React Flow nodes and edges.

```
src/data/
  index.ts                   loads every file below, validates it, exports typed data
  navigation.json            side menu + routes (path, label, icon, which screen, its props)
  workflows/*.json           API workflows for the example screens (one file = one workflow)
  runs/*.json                scripts the mock run engine plays (durations, approvals, failures, outputs)
  templates/*.json           seed templates for the studio gallery (nodes + edges)
  node-library.json          the studio's Nodes Library, grouped
  template-options.json      template categories and visibility options
  users.json                 mock users + who is signed in
  docs/index.json, docs/*.md markdown documents (metadata + one .md file each)
  schemas/*.schema.json      JSON Schema (draft 2020-12) for each file type, sharing common.schema.json
  schemas/types.ts           the same contract as TypeScript types
```

`index.ts` picks files up with `import.meta.glob`, so **adding data means adding a file**: drop a new JSON into `templates/` and it appears in the gallery; add a workflow, a run whose `workflowId` matches it, and a `navigation.json` entry pointing at it, and you have a new example screen. Each file is checked with Ajv against its schema, then cross-checked (edges point at existing nodes and branches, template authors and categories exist, run scripts only name real nodes). A bad file stops the app with an error in the browser console that names the file and the problem, so mistakes show up at once.

The stores copy templates and docs into localStorage on first load, so edits to seed files show up after you clear localStorage, or after you bump `version` in `store/workflowStore.ts` (its `migrate` re-seeds the templates and keeps the ones the user made).

## Libraries

| Library | Used for | License |
| --- | --- | --- |
| React 18, React DOM | UI | MIT |
| @mui/material, @mui/icons-material, @emotion/* | App shell, menus, dialogs, forms | MIT |
| react-router | Screens and URLs | MIT |
| @xyflow/react (React Flow) | Workflow canvas | MIT |
| zustand | Mock stores with localStorage persistence | MIT |
| @uiw/react-codemirror, @codemirror/* | Markdown editor | MIT |
| react-markdown, remark-gfm, rehype-slug, rehype-highlight | Markdown rendering (GFM tables, task lists, heading anchors, code highlighting) | MIT |
| github-slugger | Table-of-contents anchors | ISC |
| highlight.js | Code highlighting (via rehype-highlight) | BSD-3-Clause |
| lucide-react | Node and canvas icons | ISC |
| elkjs | Auto-layout on **Workflow Studio** | **EPL-2.0** (not MIT; see below) |
| @dagrejs/dagre | Auto-layout on **Workflow Studio (dagre)** | MIT |
| ajv, ajv-formats | Validates the mock data against the JSON Schemas at load time | MIT |
| less (dev) | Styles | Apache-2.0 |

## Positions: from the API or from a layout engine

- **Positions stored by the API** (`/examples/api-positions`, and every workflow saved from the studio): the canvas uses them as they are. No layout engine runs.
- **No positions from the API** (`/examples/auto-layout`): the screen runs ELK or dagre once when the workflow loads, using estimated node sizes (`estimateSize` in `api/mappers.ts`).
- **Studio**: the user places nodes; **Auto-layout** is a one-click tidy-up.

## Auto-layout: elkjs vs dagre

Both engines compute left-to-right positions for every node. Each one loads only the first time it is used.

| | elkjs (`/studio`) | @dagrejs/dagre (`/studio-dagre`) |
| --- | --- | --- |
| Project | Eclipse Layout Kernel, compiled to JS. Open source, actively maintained | Maintained fork of the original `dagre`. Open source, actively maintained |
| License | EPL-2.0 (or GPL-3.0) | MIT |
| Size (minified) | ~1.4 MB | ~50 KB |
| Router branches | Kept in order with ports (`FIXED_ORDER`) | Kept in order by a small post-processing step |
| Options | Many algorithms and fine-grained tuning | Layered layout with a few spacing options |
| Code | `features/workflow/engine/layout.ts` | `features/workflow/engine/layoutDagre.ts` |

**elkjs** is the only dependency that is not MIT/ISC/BSD. EPL-2.0 is a weak copyleft license: using it unmodified is fine for most apps, but changes to elkjs itself would have to be published. To go MIT only, delete the elk screen (or point it at `layoutWithDagre`) and remove the `elkjs` package; nothing else uses ELK.

## Project layout

```
src/
  main.tsx, App.tsx          MUI theme provider + routes (each screen is lazy-loaded)
  types.ts                   app types: templates, saved workflows, markdown docs
  app/                       shell: side menu, theme toggle         -> app.less (theme variables for every page)
  data/                      all mock data + JSON Schemas + typed loader (see "Data and schemas")
  api/
    mockApi.ts               in-browser mock server with a small run engine (reads data/workflows, data/runs)
    mappers.ts               data -> React Flow nodes/edges and node/edge states
  pages/
    workflow-example/        both example screens (one page, `positions="api" | "layout"`) -> workflow-example.less
    workflow-studio/         both studio screens (one page, `layout="elk" | "dagre"`) + template dialogs -> workflow-studio.less
    markdown/                markdown docs screen                    -> markdown.less
  components/Markdown.tsx    shared markdown viewer + editor         -> components.less
  features/workflow/         the canvas feature, used by the example and studio screens -> workflow.less (variables, animations)
    components/              Canvas, NodesLibrary, common (icons, status chips, payload view) -> components.less
    nodes/                   Step, Router, Output nodes              -> nodes.less
    edges/                   animated execution edge                 -> edges.less
    engine/                  ELK and dagre layouts, formatting, empty run state for the studio
  store/                     zustand stores: ui, workflows/templates, docs
```

Every directory with styles has exactly one `.less` file, imported by that directory's components.
Workflow canvas classes are prefixed `ws-`; app classes use the page name (`studio-`, `docs-`, `tpl-`, `app-`).

## Replacing the mocks with an API

- **Workflows and run state:** implement the five functions in `api/mockApi.ts` with `fetch`, returning the types in `data/schemas/types.ts`. Nothing else changes. For server push instead of polling, call `setRun` from a WebSocket or SSE handler in `WorkflowExamplePage.tsx`.
- **Templates and saved workflows:** `store/workflowStore.ts` (`saveTemplate`, `applyTemplate`, `saveWorkflow`, …). Keep the same function names and call your API inside them.
- **Docs:** `store/docsStore.ts`.
