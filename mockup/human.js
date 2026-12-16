// Ma-nơ-canh 1,70 m dựng từ khối tròn trộn mượt (SDF) rồi tạo lưới bằng surface nets.
import * as THREE from 'three';

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const ell = (x, y, z, cx, cy, cz, a, b, c) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / a / a, y / b / b, z / c / c);
  return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
};
const limb = (x, y, z, ax, ay, az, r1, bx, by, bz, r2) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy, z - az - t * dz) - (r1 + (r2 - r1) * t);
};
function body(x, y, z) {
  x = Math.abs(x);
  let d = ell(x, y, z, 0, 1.245, 0, .16, .19, .1);
  d = smin(d, ell(x, y, z, 0, 1.06, 0, .128, .17, .088), .06);
  d = smin(d, ell(x, y, z, 0, .935, -.005, .158, .115, .105), .06);
  d = smin(d, limb(x, y, z, 0, 1.39, -.01, .05, .16, 1.375, -.01, .05), .05);
  d = smin(d, limb(x, y, z, 0, 1.38, -.012, .054, 0, 1.52, .002, .048), .04);
  let leg = limb(x, y, z, .088, .9, 0, .082, .095, .5, .005, .052);
  leg = smin(leg, limb(x, y, z, .095, .5, .005, .052, .1, .09, -.015, .034), .02);
  leg = smin(leg, ell(x, y, z, .098, .36, -.022, .05, .13, .052), .03);
  leg = smin(leg, limb(x, y, z, .1, .04, -.03, .04, .115, .03, .12, .03), .03);
  d = smin(d, leg, .04);
  let arm = limb(x, y, z, .19, 1.37, -.01, .052, .245, 1.09, -.015, .037);
  arm = smin(arm, limb(x, y, z, .245, 1.09, -.015, .037, .265, .85, .03, .026), .02);
  arm = smin(arm, ell(x, y, z, .268, .775, .045, .024, .075, .04), .025);
  d = smin(d, arm, .025);
  return smin(d, smin(ell(x, y, z, 0, 1.59, 0, .08, .112, .097), ell(x, y, z, 0, 1.535, .02, .058, .068, .07), .05), .03);
}

export function humanGeometry() {
  const s = .0125, o = [-.36, -.03, -.2], n = [58, 142, 33];
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const f = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    f[at(i, j, k)] = body(o[0] + i * s, o[1] + j * s, o[2] + k * s);

  const id = new Int32Array(f.length).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, p = [0, 0, 0];
    for (let a = 0; a < 3; a++) for (let m = 0; m < 4; m++) {
      const A = [0, 0, 0]; A[(a + 1) % 3] = m & 1; A[(a + 2) % 3] = m >> 1;
      const B = [...A]; B[a] = 1;
      const u = f[at(i + A[0], j + A[1], k + A[2])], v = f[at(i + B[0], j + B[1], k + B[2])];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v); c++;
      for (let q = 0; q < 3; q++) p[q] += A[q] + t * (B[q] - A[q]);
    }
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3;
    const [x, y, z] = [i, j, k].map((b, q) => o[q] + (b + p[q] / c) * s), e = .004;
    pos.push(x, y, z);
    const g = new THREE.Vector3(body(x + e, y, z) - body(x - e, y, z), body(x, y + e, z) - body(x, y - e, z), body(x, y, z + e) - body(x, y, z - e)).normalize();
    nor.push(g.x, g.y, g.z);
  }
  const unit = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++)
    for (let a = 0; a < 3; a++) {
      const u = f[at(i, j, k)], v = f[at(i + unit[a][0], j + unit[a][1], k + unit[a][2])];
      if (u < 0 === v < 0) continue;
      const b = unit[(a + 1) % 3], c = unit[(a + 2) % 3];
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([m, w]) => id[at(i - m * b[0] - w * c[0], j - m * b[1] - w * c[1], k - m * b[2] - w * c[2])]);
      if (u < 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  g.translate(0, -min.y, 0);
  g.scale(1 / (max.y - min.y), 1 / (max.y - min.y), 1 / (max.y - min.y)); // cao đúng 1 đơn vị
  return g;
}
