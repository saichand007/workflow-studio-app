# Release notes 2.4

_Released December 2026_

## ✨ New

- **Template gallery**: browse workflows shared by other teams and start from one in a click.
- **Auto-layout** arranges the canvas left to right.
- **Markdown docs** with a read mode and a side-by-side editor.

## 🛠 Improved

- Execution replay is ~30% smoother on large graphs.
- Router branches keep their order after auto-layout.

## 🐛 Fixed

- Edges no longer flicker when a node is dragged quickly.
- The run picker closes when you click outside it.

## ⚠️ Breaking changes

> The `visualize` node type replaces `output` in saved JSON. Old workflows are migrated on load.
