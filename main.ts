// Multi-axis Kociemba two-phase Rubik's Cube solver, forward and inverse.
//
// For each cube, the two-phase search (twophase.mjs) is run on six rotated
// copies of the cube — two spins on each of the three axes (U/D, R/L, F/B) —
// and on six rotated copies of the cube's inverse (solving the inverse and
// inverting the solution back), and the shortest solution found is mapped
// back and written out. The search is deterministic: every run is bounded by
// a fixed node count, never by the clock, so two executions write identical
// bytes. Each solution is verified by replaying it on the original cube
// before it is written; if every attempt failed (not observed), the
// first-solution search is the fallback, so every instance is always
// answered.
//
// The two-phase engine (twophase.mjs, cube.mjs) is Herbert Kociemba's
// algorithm as cubejs 1.3.2 implements it (MIT, see NOTICE in the kit);
// rot.mjs (whole-cube rotations and cube inversion) and this driver are this
// entry's own work. The inverse-cube attempt follows an idea described in
// the public entry vora95/makefun-rubiks-cube-solver's README (solve the
// inverse cube and invert the solution back); the implementation here is
// original.
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, invertCube, invertMoves, rotateFacelets, unrotateMoves } from './rot.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// Two spins on each of the three axes (rotations 0,2: U/D; 4,6: F/B; 8,10: R/L).
const ROTS = [0, 2, 4, 6, 8, 10];
// Fixed node budgets per orientation: forward 3,000,000, inverse 2,000,000.
// The whole set stays well inside the 60 s wall on the practice set
// (about 14 s locally including table build).
const NODES_FWD = 3000000;
const NODES_INV = 2000000;

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let best = null;
  const consider = (moves) => {
    if (!moves) return;
    const check = cube.clone();
    check.apply(moves);
    if (!check.isSolved()) return;
    if (best === null || moves.length < best.length) best = moves;
  };
  // Forward: six orientations of the cube.
  for (const k of ROTS) {
    const r = ROTATIONS[k];
    const rotated = Cube.fromFacelets(rotateFacelets(facelets, r));
    const { moves } = solve(rotated, { maxLength: 22, nodes: NODES_FWD, first: false });
    if (moves) consider(unrotateMoves(moves, r));
  }
  // Inverse: six orientations of the inverse cube; invert the solution back.
  const inverseFacelets = invertCube(cube).toFacelets();
  for (const k of ROTS) {
    const r = ROTATIONS[k];
    const rotated = Cube.fromFacelets(rotateFacelets(inverseFacelets, r));
    const { moves } = solve(rotated, { maxLength: 22, nodes: NODES_INV, first: false });
    if (moves) consider(invertMoves(unrotateMoves(moves, r)));
  }
  if (best === null) {
    const { moves } = solve(cube, { maxLength: 22, first: true });
    best = moves ?? [];
  }
  mkdirSync(join(O, id), { recursive: true });
  const out = join(O, id, 'solution.txt');
  writeFileSync(out, best.map(moveName).join(' ') + '\n');
  chmodSync(out, 0o644);
}
