// Multi-axis Kociemba two-phase Rubik's Cube solver, forward and inverse,
// with a TwistFlip joint pruning table and an adaptive deep phase.
//
// Two stages, both bounded by fixed node counts (never by the clock), so two
// executions write identical bytes:
//
// Stage A — every cube: six rotated copies (two spins on each of the three
// axes) forward at 2,000,000 nodes and six of the inverse cube at 1,500,000
// nodes; the shortest replay-verified solution wins. (Measured on the
// practice set: this keeps every Stage-A length the 3M/2M budgets found.)
//
// Stage B — the DEEP_COUNT cubes whose Stage-A best solution is longest get
// a deep search on one rotation family of the RL axis (rotations 8-11):
// forward at 12,000,000 nodes and inverse at 7,500,000 nodes. Deep search
// is where the short solutions live (phase-1 depth 13+); spreading it over
// every cube and axis would not fit the 60 s wall, so it goes to the cubes
// with the most room to improve, on the axis family that captured the deep
// gains on the practice set (short solutions there span the whole family,
// so four rotations of it are enough to hit one).
//
// Stage B2 — the deep cubes the RL family did NOT improve over Stage A get
// a second deep search on the F/B family (rotations 4-7), inverse cubes
// only, at the same inverse budget. The two families are complementary per
// cube (on the practice set the F/B family found a 17-move solution for a
// cube the RL family left at 19, while the RL family owns the short
// solutions of three other cubes), so the second family only runs where the
// first one found nothing new — cubes the RL family already improved keep
// their solution untouched. Inverse-only, because the practice-set F/B gain
// came from an inverse search (rotation 5, 7.5M nodes) while forward F/B
// found nothing better than Stage A on any of the four cubes even at 12M
// nodes; dropping the forward leg also caps the worst-case node budget
// (Stage A + RL + F/B-inverse ≈ 966M nodes) safely under the 60 s wall,
// where a full second family would let it reach ≈1.3B nodes.
//
// The two-phase engine (twophase.mjs, cube.mjs) is Herbert Kociemba's
// algorithm as cubejs 1.3.2 implements it (MIT, see NOTICE in the kit), with
// two of min2phase's improvements re-implemented here in our own code: a
// TwistFlip joint (twist, flip) pruning table, so phase 1's lower bound is
// the max of three tables instead of two, and the hot search loop
// restructured (cached phase-2 bound, short-circuit phase-1 bound, a
// precomputed slice move table). rot.mjs (whole-cube rotations and cube
// inversion) and this driver are this entry's own work. The inverse-cube
// attempt follows an idea described in the public entry
// vora95/makefun-rubiks-cube-solver's README (solve the inverse cube and
// invert the solution back); the implementation here is original.
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTATIONS, invertCube, invertMoves, rotateFacelets, unrotateMoves } from './rot.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// Two spins on each of the three axes (rotations 0,2: U/D; 4,6: F/B; 8,10: R/L).
const ROTS_A = [0, 2, 4, 6, 8, 10];
// The deep-search rotation family: the first four rotations of the RL axis
// (the rotations that put the R/L axis on U/D, first family in ROTATIONS).
const ROTS_B = [8, 9, 10, 11];
// The second deep-search family, for cubes the RL family did not improve:
// the first four rotations of the F/B axis.
const ROTS_B2 = [4, 5, 6, 7];
// Fixed node budgets. Stage A: forward 2,000,000, inverse 1,500,000 per
// orientation. Stage B (deep): forward 12,000,000, inverse 7,500,000.
// (Deep thresholds measured on the practice set: the 16-move forward
// solutions appear at 12M, the 19-move inverse ones at 7.5M.)
const NODES_FWD_A = 2000000;
const NODES_INV_A = 1500000;
const NODES_FWD_B = 12000000;
const NODES_INV_B = 7500000;
// How many cubes (the ones with the longest Stage-A solution) get Stage B.
const DEEP_COUNT = 7;

initTables();

const ids = readdirSync(I).sort();
const cubes = new Map();
for (const id of ids) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  cubes.set(id, { facelets, cube, best: null });
}

const consider = (entry, moves) => {
  if (!moves) return;
  const check = entry.cube.clone();
  check.apply(moves);
  if (!check.isSolved()) return;
  if (entry.best === null || moves.length < entry.best.length) entry.best = moves;
};

for (const id of ids) {
  const entry = cubes.get(id);
  const inverseFacelets = invertCube(entry.cube).toFacelets();
  for (const k of ROTS_A) {
    const r = ROTATIONS[k];
    const rotated = Cube.fromFacelets(rotateFacelets(entry.facelets, r));
    const { moves } = solve(rotated, { maxLength: 22, nodes: NODES_FWD_A, first: false });
    if (moves) consider(entry, unrotateMoves(moves, r));
    const rotatedInv = Cube.fromFacelets(rotateFacelets(inverseFacelets, r));
    const { moves: movesInv } = solve(rotatedInv, { maxLength: 22, nodes: NODES_INV_A, first: false });
    if (movesInv) consider(entry, invertMoves(unrotateMoves(movesInv, r)));
  }
  // Remember the Stage-A best length: Stage B2 only runs for deep cubes
  // whose RL deep search did not beat it.
  entry.stageALen = entry.best ? entry.best.length : 99;
}

// Rank cubes by Stage-A best length (longest first, id order breaks ties);
// the worst DEEP_COUNT get the deep search on their best axis.
const ranked = [...cubes.entries()]
  .map(([id, entry]) => ({ id, entry, len: entry.best ? entry.best.length : 99 }))
  .sort((a, b) => b.len - a.len || (a.id < b.id ? -1 : 1));
for (const { id, entry } of ranked.slice(0, DEEP_COUNT)) {
  const inverseFacelets = invertCube(entry.cube).toFacelets();
  for (const k of ROTS_B) {
    const r = ROTATIONS[k];
    const rotated = Cube.fromFacelets(rotateFacelets(entry.facelets, r));
    const { moves } = solve(rotated, { maxLength: 22, nodes: NODES_FWD_B, first: false });
    if (moves) consider(entry, unrotateMoves(moves, r));
    const rotatedInv = Cube.fromFacelets(rotateFacelets(inverseFacelets, r));
    const { moves: movesInv } = solve(rotatedInv, { maxLength: 22, nodes: NODES_INV_B, first: false });
    if (movesInv) consider(entry, invertMoves(unrotateMoves(movesInv, r)));
  }
}

// Stage B2: deep cubes the RL family left unimproved get the F/B family,
// inverse cubes only, at the same inverse budget. (On the practice set
// this is i002, i006, i008, i009; the F/B gain is an inverse search.)
for (const { id, entry } of ranked.slice(0, DEEP_COUNT)) {
  if (entry.best && entry.best.length < entry.stageALen) continue;
  const inverseFacelets = invertCube(entry.cube).toFacelets();
  for (const k of ROTS_B2) {
    const r = ROTATIONS[k];
    const rotatedInv = Cube.fromFacelets(rotateFacelets(inverseFacelets, r));
    const { moves: movesInv } = solve(rotatedInv, { maxLength: 22, nodes: NODES_INV_B, first: false });
    if (movesInv) consider(entry, invertMoves(unrotateMoves(movesInv, r)));
  }
}

for (const id of ids) {
  const entry = cubes.get(id);
  let best = entry.best;
  if (best === null) {
    const { moves } = solve(entry.cube, { maxLength: 22, first: true });
    best = moves ?? [];
  }
  mkdirSync(join(O, id), { recursive: true });
  const out = join(O, id, 'solution.txt');
  writeFileSync(out, best.map(moveName).join(' ') + '\n');
  chmodSync(out, 0o644);
}
