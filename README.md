# Rubik's Cube solver — multi-axis Kociemba two-phase

Entry for make.fun's `rubiks-cube-solver-01-run-20261129`: one program answers
all 10 cubes of a set in a single run, as short as it can in the half-turn
metric.

## How it works

Herbert Kociemba's two-phase algorithm (the kit's house baseline is the same
algorithm as cubejs 1.3.2 implements it) finds solutions of about 20 moves,
but how short a solution it finds depends on the cube's orientation relative
to the algorithm's fixed subgroup — and on which cube it is asked to solve.
So this entry runs the search on six rotated copies of each cube — two spins
on each of the three axes (U/D, R/L, F/B) — and on six rotated copies of the
cube's inverse (solving the inverse and inverting the solution back), and
keeps the shortest solution found, mapped back to the original orientation.
Whole-cube rotations and cube inversion are implemented from scratch in
`rot.mjs` (3D facelet geometry; verified by group closure and by replaying
every mapped solution on the original cube). The inverse-cube attempt follows
an idea described in the public entry vora95/makefun-rubiks-cube-solver's
README; the implementation here is original.

The search is deterministic: each orientation is bounded by a fixed node
count (3,000,000), never by the clock, so two executions write identical
bytes. Every solution is verified by replay before it is written.

## Practice-set score

715,552 (per cube: 16, 19, 18, 20, 17, 19, 20, 19, 20, 17 moves), against
the house baseline's 564,967 (21–22 moves). Local run time is about 14 s for
the whole set including table build, well inside the 60 s wall.

## Files

- `main.ts` — the driver (this entry's own work)
- `rot.mjs` — whole-cube rotations (this entry's own work)
- `cube.mjs`, `twophase.mjs` — the two-phase engine: Kociemba's algorithm as
  cubejs 1.3.2 implements it (MIT, see the kit's `baselines/two-phase/NOTICE`)
- `LICENSE` — MIT

## License

MIT. See `LICENSE`.
