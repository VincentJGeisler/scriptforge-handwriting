# Changelog

## Unreleased

- Undirected and mixed `layout=layered` graphs now use shortest-path BFS rows,
  rooted at `root=` or the first declared node, instead of eccentricity grouping
  or endpoint-order-dependent tree placement. Disconnected components have separate
  horizontal boxes. Invalid roots warn and fall back to the first declared node.
- Directed DAG longest-path ranks, directed-cycle fallback, auto layout selection,
  and explicit Hasse/tree layouts retain their existing behavior.
- Authoring manual and agent skill document root selection and compatibility changes.

## [1.3.0] - 2026-12-10

Thanks to [@VincentJGeisler](https://github.com/VincentJGeisler) for the security fix,
layout work and the style-persistence feature below.

### Added

- Studio style dropdown with saved custom defaults, backed by a local
  `~/.scriptforge/style.json` file (falling back to `localStorage`) via the dev server's
  `/api/style` endpoint.
- `style:` frontmatter preset that expands into font/ink/paper/seed, with explicit keys
  winning, shared by the reader, MCP validator and studio.
- Page-geometry dropdown that writes the `@page` directive back into the note text so the
  selector and the document cannot disagree.
- Demo note `notes/dsa/graphs/bfs.md`.
- `assets/vendor/lucide.LICENSE` documenting the vendored icon library and its checksums.

### Changed

- Lucide icons are now vendored locally at v1.61.0 with verified checksums; the unpkg CDN
  dependency (unpinned, no SRI) is removed and the studio is fully offline.
- Diagram height is measured at the width the diagram is actually drawn at, not the full
  column width, so narrow floats no longer overflow their reserved space or clip captions.
- `docs/notes-authoring.md` documents the `layout=layered` limitation and the
  `layout=hasse | levels=...` workaround.
- Agent skill bumped to 1.0.2.

## [1.2.0] - 2026-11-05

### Added

- Universal `[sketch]` engine (ForgeTikZ): declarative geometry, auto-layout, obstacle-aware
  routing, physics/optics fields, CS systems, chemistry, discrete math and 3D/calculus scenes.
- MCP server for AI coding agents with note CRUD, validation and an authoring guide.
- Dependency-free notes CLI for list/read/create/update/append/delete/validate/index/guide.
- Curated style presets, with Pencil Draft using Shadows Into Light.
- 110-second captioned demo video and poster in `docs/demo/`.

### Changed

- Image Tracer is now explicitly marked **Alpha**, with clearer input guidance and a
  no-centerlines fallback.
- Project metadata, Open Graph tags, repo topics and README attribution improved.

### Verification

- `npm run verify` covers the renderer, spatial engine, sketch compiler and skill schema.
- Browser QA covers waves 1–3, mobile, style presets, sketch integration and notes.

## [1.1.0]

- Offline image tracing, render polish, GitHub Pages deployment, and license.
