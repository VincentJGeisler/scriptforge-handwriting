# ScriptForge — layered layout: diagnosis of issue #3

> **Superseded by the BFS fix:** this document records the earlier investigation,
> not the current contract. Undirected/mixed layered graphs now use `root=` or the
> first declared node for shortest-path ranks; see `docs/notes-authoring.md`.
> Two baseline corrections: cycles do not universally collapse (equal eccentricities
> cause collapse), and the seven-node example below contains cycles, including
> A–B–F–C–A. Its old three-row output came from eccentricities 2, 3, and 4.

**Author:** Vince Geisler (@VincentJGeisler)
**Date:** 10 December 2026
**Version tested:** v1.3.0 (`ca89997`)
**Related:** issue #3, and a follow-on from PRs #5 and #6

---

## Summary

Issue #3 is confirmed and reproduced. **It is also, I now think, not fixable by inference — and I want
to explain why rather than submit a patch that only works on the example in the docs.**

`layout=layered` with **undirected** edges flattens the graph to a single row. That much is certain.
What is not certain is what the *correct* output would be, because an undirected edge carries no
information about which end is the parent.

**I implemented two different root-selection heuristics, verified both against the diamond from the
docs, and both were wrong on the first realistic graph.** Details below, because the failure mode is
more useful than the patch.

**The PR in this branch does not attempt the layered fix.** It contains one presentation change to
`hasse` and one documentation addition. The layered behaviour is unchanged and the issue stays open.

---

## Reproduction — verified against a clean clone of v1.3.0

Measured on a fresh `git clone --branch v1.3.0`, so these numbers are the released behaviour and
nothing else. Headless calls to `parseGraphSpec` then `computeGraphLayout`, width 680; the count is
distinct y values.

| Graph (all `layout=layered`) | Distinct rows |
|---|---|
| path `A-B,B-C,C-D` | 4 |
| tree `A-B,A-C,B-D` | 3 |
| diamond `A-B,A-C,B-D,C-D` | **1** |
| triangle `A-B,B-C,C-A` | **1** |
| 4-cycle `A-B,B-C,C-D,D-A` | **1** |
| `K4` | **1** |

**The pattern is not "declaration order". The pattern is: any graph with a cycle collapses to a single
row.** The diamond is not special — it is simply the smallest case, and the one the docs happen to use.

The same graph with directed edges renders correctly:

```js
parseGraphSpec({ nodes:'A,B,C,D', edges:'A->B,A->C,B->D,C->D', layout:'layered' })
```
```
y=17:  A@x72
y=91:  B@x17  C@x127
y=165: D@x72
```

And the seven-node graph from the discussion is **already correct** on v1.3.0:

```js
{ nodes:'A,B,C,D,E,F,G', edges:'A-B,A-C,A-D,A-E,B-F,C-F,D-G,E-G', layout:'layered' }
```
```
y=17:  A
y=91:  B  C  D  E
y=165: F  G
```

**That is worth stating plainly because it is easy to get wrong.** This graph is a tree in structure —
no cycle — so it never enters the cycle branch, and eccentricity layering produces the intended
three tiers. It is not evidence for or against the reported behaviour.

## Why it happens

In `src/render/diagrams/graph.js`, the layered path falls through:

| Test | Branch | The diamond |
|---|---|---|
| `spec.layout === 'hasse'` | explicit `levels=` | no |
| `allDirected` | longest-path layering | **no** — edges are undirected |
| `hasCycle(...)` | eccentricity, then BFS | **yes** |
| else | `placeTree` | *never reached* |

`hasCycle` reads the graph as undirected, so a diamond is the 4-cycle A→B→D←C←A and the cycle branch is
entered. It layers by eccentricity — each node's maximum distance from any other. **In a symmetric
diamond every node has eccentricity 2**, so all four land in one tier.

The BFS fallback that might have produced real layers is unreachable:
`eccentricityLayers(...) || bfsLayers(...)` short-circuits, because eccentricity always returns a
populated Map.

---

## What I tried, and why both attempts failed

### Attempt 1 — prefer BFS depth, rooted at the smallest-degree node

Passed the diamond. **Failed the first asymmetric graph.**

```js
nodes=A,B,C,D,E,F,G  edges=A-B,A-C,A-D,A-E,B-F,C-F,D-G,E-G
```

`pickSmallestDegreeRoot` selects the **lowest** degree — which in almost any hierarchy is a **leaf**.
It chose F or G, measured depth from a leaf, and rendered the diagram with the root at the bottom and
a spurious edge where the layout implied E was a child of A. Vince caught it immediately.

The diamond passed by luck: all four nodes have degree 2, so the tie-break picked A.

### Attempt 2 — prefer BFS depth, rooted at the greatest-eccentricity node

Also failed the same graph, in a different way. Eccentricity picks an end of the longest path — but a
path has two ends and it picked the wrong one. F again ended up at the top.

---

## The underlying problem

**An undirected edge does not say which node is above the other.**

`A-B` in `A-B,A-C,A-D,A-E,B-F,...` could mean A is the parent of B, or B is the parent of A. Nothing in
the token distinguishes them. Every heuristic is a guess about the author's intent, and every guess will
be wrong for some graphs.

The diamond in the documentation is symmetric, so *any* root choice produces a plausible answer. That is
exactly why it makes a bad test case for a heuristic — it cannot fail.

**I would rather say this than ship a heuristic that works on the documented example and inverts real
diagrams.** Silently wrong output is worse than the current behaviour, because the current behaviour at
least looks wrong.

---

## What the maintainer might do instead

Three options, in my order of preference. **All three are design decisions, not patches, which is why
I am not making one unilaterally.**

### 1. Document that `layered` wants directed edges (recommended)

`layered` expresses a hierarchy. A hierarchy has a direction. `A->B` says what `A-B` cannot.

- Change the example in `docs/notes-authoring.md` from `A-B,A-C,B-D,C-D` to `A->B,A->C,B->D,C->D`.
- Add one line: *"`layered` needs directed edges; with undirected input it cannot know which node is
  above which, and will render a single row."*
- Keep the existing fallback behaviour. It is not wrong; it is doing the best it can with ambiguous
  input.

**Cost: two lines of docs. No code change. Nothing to regress.**

### 2. Add an explicit root directive

`layout=layered | root=A`, or reuse `levels=` for layered the way `hasse` does. The author states the
intent; no inference needed. This also makes `hasse` and `layered` behave consistently.

**Cost: a real feature. Worth doing, but it is the maintainer's call.**

### 3. Layer by declaration order

Treat the first node mentioned as the root and rank by distance from it. Deterministic, predictable,
never invents a hierarchy. Wrong only when the author declares a leaf first — but at least the rule is
learnable.

**Cost: small. Behaviour change for existing undirected layered graphs.**

---

## Included in this branch

### `hasse` wire routing

`hasse` inherited the default `routeStyle = 'orthogonal'`. For inter-tier edges that draws a
three-segment path — down, across at the midpoint, down — which on a diamond reads as a rectangle drawn
around the middle tier rather than as connections between nodes.

A Hasse diagram shows covering relations only; its wires should be direct. Set
`routeStyle = 'straight'` in the hasse branch.

**Presentation only. Vertex placement is unchanged. Verified visually on a diamond and on a 3-level
graph.**

### Documentation of the `hasse` level convention

`hasse` renders level 0 at the **bottom**, with higher levels above:

```js
const y = spec.layout === 'hasse'
    ? (rowCount - 1 - index) * LEVEL_GAP + NODE_R
    : index * LEVEL_GAP + NODE_R;
```

**This is intentional.** `verify-graph.mjs` asserts it — *"hasse layout places level 0 at the bottom and
higher levels above it"* — and it matches the mathematical convention for a Hasse diagram: minimal
elements at the base, order increasing upward.

**I attempted to invert it during diagnosis and the test suite correctly failed me.** Reverted.

But `docs/notes-authoring.md` documented `levels=A:0,B:1,C:1,D:2` without saying `A` would appear
lowest. A user writing a hierarchy reads the output as upside down and concludes hasse is broken. One
sentence added.

---

## Raised during diagnosis and withdrawn

I initially read the centre-to-centre edge endpoints as lines striking through the node circles.
Reviewing the rendered page, that is not how it looks — some edges meet the ring, others leave a small
gap, and the result reads as natural handwriting, which is the correct standard for this renderer.

**Withdrawn. Noted only so it is not re-raised by someone reading the routing code fresh.**

---

## Verify

- `npm run verify` — 45/45
- `scripts/verify-graph.mjs` — 63/63
- Rendered and inspected in the studio: hasse diamond, hasse with three levels, layered diamond,
  layered on a 7-node graph, circular, bipartite, tree, cycle, K4, path, auto.

---

## What I got wrong on the way here

Recorded because it bears directly on the recommendation.

**I blamed the wrong function first.** I read `layoutLayeredDAG` in `src/render/sketch/layout.js` — the
sketch-DSL path — assumed it served `[DIAGRAM: graph]`, and wrote both a diagnosis and a patch around
symmetric edge parsing in that file. It rendered unchanged, because that code was never executed for
this input.

**Then I shipped two heuristics that passed the documented example and failed a real graph.** The
documented diamond is symmetric, so it validates any root choice. It is a poor test, and I treated it
as sufficient.

**Both errors were caught by running the reproduction on something other than the example**, not by
reasoning about it. The lesson worth recording: **the fixture in the bug report is not a test of the
fix.**

**A third error, and the worst of the three.** While testing those heuristics I quoted "before and
after" row counts for tree, cycle, triangle, K4, circular and bipartite — and reported several of them
as unchanged. Several of those numbers were measured on my experimental branch, not on the released
code, and were wrong. Cycle appeared as 3 rows and triangle as 2; the released build gives **1 row for
both**. I had already reverted the experiment when I quoted them.

The table above was produced from a fresh `git clone --branch v1.3.0` for exactly this reason. **A
regression claim is only worth anything if the baseline was measured on the unmodified release.**
