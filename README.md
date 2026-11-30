# Rubik's Cube solver — multi-axis Kociemba two-phase

Entry for make.fun's `rubiks-cube-solver-01-run-20261129`: one program answers
all 10 cubes of a set in a single run, as short as it can in the half-turn
metric.

## How it works

Herbert Kociemba's two-phase algorithm (the kit's house baseline is the same
algorithm as cubejs 1.3.2 implements it) finds solutions of about 20 moves,
but how short a solution it finds depends on the cube's orientation relative
to the algorithm's fixed subgroup — and on which cube it is asked to solve.
So this entry runs the search on rotated copies of each cube and of the
cube's inverse (solving the inverse and inverting the solution back), and
keeps the shortest solution found, mapped back to the original orientation.
Whole-cube rotations and cube inversion are implemented from scratch in
`rot.mjs` (3D facelet geometry; verified by group closure and by replaying
every mapped solution on the original cube). The inverse-cube attempt follows
an idea described in the public entry vora95/makefun-rubiks-cube-solver's
README; the implementation here is original.

Two improvements over the plain cubejs port, re-implemented here from
min2phase's published ideas (not copied code): phase 1's lower bound is the
max of three pruning tables — the two slice tables plus a joint TwistFlip
table (twist × flip, built by queue BFS at init) — and the hot search loop
is restructured (cached phase-2 bound, short-circuit phase-1 bound, a
precomputed slice move table). The TwistFlip table roughly halves the cost
of the deep phase-1 levels, which is what makes the deep phase below
affordable.

The driver works in two stages, both bounded by fixed node counts, never by
the clock, so two executions write identical bytes:

- **Stage A** — every cube: six rotated copies (two spins on each of the
  three axes) forward at 2,000,000 nodes and six of the inverse cube at
  1,500,000 nodes.
- **Stage B** — the seven cubes whose Stage-A best solution is longest get
  a deep search on four rotations of the RL axis (rotations 8–11): forward
  at 12,000,000 nodes and inverse at 7,500,000 nodes. The short solutions
  live at phase-1 depth 13+, which only a deep search reaches.
- **Stage B2** — the deep cubes the RL family did not improve over Stage A
  get a second deep search on four rotations of the F/B axis (rotations
  4–7), inverse cubes only at 7,500,000 nodes. The two families are
  complementary per cube: on the practice set the F/B family found a
  17-move solution for a cube the RL family left at 19. Forward F/B is
  skipped — on the practice set it never beat Stage A on any cube, and
  dropping it caps the worst-case node budget under the 60 s wall.

Every solution is verified by replay before it is written.

## Practice-set score

749,299 (per cube: 16, 17, 16, 19, 17, 19, 19, 19, 20, 17 moves), against
the house baseline's 564,967 (21–22 moves) and the previous version's
736,876. Local run time is about 43 s for the whole set including table
build, inside the 60 s wall (node-budgeted, so the run time scales with the
grading machine's speed; see the risk note in the submission report).

## Files

- `main.ts` — the driver (this entry's own work)
- `rot.mjs` — whole-cube rotations (this entry's own work)
- `cube.mjs`, `twophase.mjs` — the two-phase engine: Kociemba's algorithm as
  cubejs 1.3.2 implements it (MIT, see the kit's `baselines/two-phase/NOTICE`),
  plus the TwistFlip table and hot-loop changes described above
- `LICENSE` — MIT

## License

MIT. See `LICENSE`.
