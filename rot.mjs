// Whole-cube rotations as facelet permutations.
//
// A rotation is a 3x3 signed permutation matrix with determinant +1 (24 of
// them). Each facelet slot has a 3D position and an outward normal; a rotation
// moves the sticker at a slot to the slot with the rotated position and
// normal, and renames its colour by the same rotation so the centres match
// their faces again (the conjugate R C R^-1 in the fixed frame). A move
// conjugated by a rotation keeps its power and moves to the image face, so a
// solution found for a rotated cube maps back move by move.
//
// Written for this entry from the net in the kit's cube.mjs header; the
// mapping was verified by group closure (composing two rotations stays in
// the set of 24), by the identity being present, and by replaying mapped
// solutions on the original cube with the kit's cube model.
import { Cube, FACES, moveName } from './cube.mjs';

const slotPos = [];
const slotNrm = [];
{
  for (let face = 0; face < 6; face++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        let x, y, z, nx, ny, nz;
        if (face === 0) { x = c - 1; y = 1; z = r - 1; nx = 0; ny = 1; nz = 0; } // U
        else if (face === 1) { x = 1; y = 1 - r; z = 1 - c; nx = 1; ny = 0; nz = 0; } // R
        else if (face === 2) { x = c - 1; y = 1 - r; z = 1; nx = 0; ny = 0; nz = 1; } // F
        else if (face === 3) { x = c - 1; y = -1; z = 1 - r; nx = 0; ny = -1; nz = 0; } // D
        else if (face === 4) { x = -1; y = 1 - r; z = c - 1; nx = -1; ny = 0; nz = 0; } // L
        else { x = 1 - c; y = 1 - r; z = -1; nx = 0; ny = 0; nz = -1; } // B
        slotPos.push([x, y, z]);
        slotNrm.push([nx, ny, nz]);
      }
    }
  }
}
const key = (p, n) => p.join(',') + '|' + n.join(',');
const slotByKey = new Map();
for (let i = 0; i < 54; i++) slotByKey.set(key(slotPos[i], slotNrm[i]), i);

const mul = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];

const FACE_NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

function* rotationMatrices() {
  const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  for (const p of perms) {
    for (const s0 of [-1, 1]) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      M[0][p[0]] = s0; M[1][p[1]] = s1; M[2][p[2]] = s2;
      const det = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1])
        - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0])
        + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
      if (det === 1) yield M;
    }
  }
}

/** For rotation matrix M: {perm: old slot -> new slot, faceMap: old face -> new face}. */
function rotationOf(M) {
  const perm = new Array(54);
  const faceMap = new Array(6);
  for (let i = 0; i < 54; i++) {
    perm[i] = slotByKey.get(key(mul(M, slotPos[i]), mul(M, slotNrm[i])));
  }
  for (let f = 0; f < 6; f++) {
    const n2 = mul(M, FACE_NORMALS[f]);
    faceMap[f] = FACE_NORMALS.findIndex((v) => v[0] === n2[0] && v[1] === n2[1] && v[2] === n2[2]);
  }
  return { perm, faceMap };
}

/** All 24 rotations of the cube. */
export const ROTATIONS = [...rotationMatrices()].map(rotationOf);

/** Rotate a facelet string by rotation r (stickers move, colours renamed). */
export function rotateFacelets(s, r) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[r.perm[i]] = FACES[r.faceMap[FACES.indexOf(s[i])]];
  return out.join('');
}

/** Map a move number back through the inverse face map (power preserved). */
export function unrotateMove(m, r) {
  const face = (m / 3) | 0;
  return r.faceMap.indexOf(face) * 3 + (m % 3);
}

export function unrotateMoves(moves, r) {
  return moves.map((m) => unrotateMove(m, r));
}

/** True when a move list solves a facelet string (replay with the kit cube model). */
export function solves(facelets, moves) {
  const c = Cube.fromFacelets(facelets);
  if (!c) return false;
  c.apply(moves);
  return c.isSolved();
}

/** The inverse of a cubie state: inverse permutation, negated orientations. */
export function invertCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[c.cp[i]] = i;
    inv.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[c.ep[i]] = i;
    inv.eo[c.ep[i]] = c.eo[i];
  }
  return inv;
}

/** The inverse of a move list: reverse order, invert each move (quarter turns swap direction, half turns stay). */
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const f = (m / 3) | 0;
    const p = m % 3;
    return f * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}

export function moveNames(moves) {
  return moves.map(moveName).join(' ');
}
