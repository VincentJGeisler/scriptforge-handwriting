---
title: Breadth-First Search
tags: dsa, graphs, traversal
font: Kalam
ink: ballpoint_blue
paper: ruled_margin
seed: 4219
---

# Breadth-first search

BFS explores a graph outward from a source vertex, visiting every node at distance
$k$ before any node at distance $k+1$. The frontier is a queue: vertices are
appended as they are discovered and popped in the order they arrived.

## The algorithm

$$ Q \leftarrow \{s\}, \quad \text{visited} \leftarrow \{s\} $$

While the queue is non-empty, dequeue a vertex $u$ and relax each unexplored
neighbour $v$:

$$ \text{for each } v \in \mathrm{Adj}(u) : \quad v \notin \text{visited} \Rightarrow \mathrm{enqueue}(v) $$

Each vertex is discovered at most once, and each edge inspected at most twice.
The work is therefore linear:

$$ O(V + E) $$

## Traversal order

[DIAGRAM: graph | nodes=A,B,C,D | edges=A->B,A->C,B->D,C->D | layout=hasse | levels=A:0,B:1,C:1,D:2 | directed=true | caption=Frontier grows one layer at a time]

The source is $A$. After the first layer the frontier holds $B$ and $C$; only
after both are exhausted does $D$ enter the queue. That queue discipline is what
guarantees the shortest-path property on unweighted graphs.

## Why the queue matters

Swap the queue for a stack and you get depth-first search: the same code, a
different discovery order, and no shortest-path guarantee. The data structure
*is* the algorithm.
