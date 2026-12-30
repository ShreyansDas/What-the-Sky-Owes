'use strict';
/* physics.js: everything solid.

   Every building, wall, rock, stair, column and tree trunk leaves a set of triangles behind when it is built. They go into a
   bounding-volume tree (BVH) per island, in the island's own space, so an island can sink or shake without a rebuild.
   A body is an upright capsule. Each move is cut into steps shorter than the capsule's radius; after each step the capsule is
   pushed out of whatever it touches and the speed into that surface is removed, so it slides along walls and never crosses one.
   The capsule floats one step-height above the feet: anything lower than that is climbed by the ground probe, not blocked. */

const PHYS = {
  radius: .38, height: 1.8,   // the player's capsule
  step: .45,                  // highest ledge walked up without jumping, in metres
  slope: .5,                  // steepest floor that can be stood on, as the y of its normal (60 degrees)
  skin: .01, iter: 7
};

/* ---------- Low-detail stand-ins for the pieces the mesh kit draws ---------- */
const SOLID = {};
const solidPrim = (key, make) => { if (!SOLID[key]) { const g = make(), q = g.index ? g.toNonIndexed() : g; SOLID[key] = q.attributes.position.array; } return SOLID[key]; };
const SOL = {
  box: () => solidPrim('box', () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (q, r) => { const n = r > 8 ? 40 : r > 1.6 ? 20 : r > .3 ? 12 : 8; q = Math.round(q * 20) / 20; return solidPrim('c' + q + '_' + n, () => new THREE.CylinderGeometry(q, 1, 1, n)); },
  tor: (k, r) => { const n = r > 3 ? 36 : 14; k = Math.round(k * 50) / 50; return solidPrim('t' + k + '_' + n, () => new THREE.TorusGeometry(1, k, 6, n)); },
  /* A stone's stand-in follows the drawn stone: each corner is pulled to the drawn surface in that direction. */
  ball: (g, r) => { const d = r > 3 ? 4 : r > .8 ? 2 : 1, key = 's' + d + '_' + (g.uuid); return solidPrim(key, () => { const s = new THREE.IcosahedronGeometry(1, d), a = s.attributes.position, p = g.attributes.position, st = Math.max(1, Math.floor(p.count / 900)), v = V(), w = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).normalize(); let b = -2, l = 1; for (let j = 0; j < p.count; j += st) { w.fromBufferAttribute(p, j); const m = w.length() || 1, c = w.dot(v) / m; if (c > b) { b = c; l = m; } } a.setXYZ(i, v.x * l, v.y * l, v.z * l); } return s; }); }
};
const _sm = new THREE.Matrix4(), _se = new THREE.Euler(), _sq = new THREE.Quaternion(), _sv = V();
function putSolid(out, P, m) { const e = m.elements; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; out.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); } }
/* The kit records as it draws. k.sol is the list of triangles; pieces too thin or small to matter are left out. */
{
  const P = Kit.prototype, add = P.add, tri = P.tri, hint = (n, f) => { const o = P[n]; P[n] = function (...a) { if (!this.sol) return o.apply(this, a); const h = this._h; this._h = f(...a); o.apply(this, a); this._h = h; return this; }; };
  hint('box', () => ['box']); hint('cyl', (x, y, z, rt, rb) => ['cyl', rb ? rt / rb : 1]); hint('cone', () => ['cyl', .02]); hint('ball', () => ['ball']); hint('tor', (x, y, z, r, t) => ['tor', t / r]);
  P.add = function (g, col, x, y, z, sx, sy, sz, o = {}) {
    if (this.sol && (!o.glow || g === PRIM.xtal) && !o.ghost) {
      const h = this._h, k = h ? h[0] : 'mesh', f = k === 'box' ? 1 : 2, top = this.st[this.st.length - 1], sc = top.getMaxScaleOnAxis(); const d = (k === 'tor' ? [sx * 2, sx * 2, sx * h[1] * 2] : [Math.abs(sx) * f, Math.abs(sy) * (k === 'cyl' ? 1 : f), Math.abs(sz) * f]).map(v => v * sc).sort((a, b) => a - b), cloth = (o.m || this.m) === 'cloth';
      if (d[2] > .34 && d[1] > .1 && !(cloth && d[0] < .1) && !(k === 'tor' && d[0] < .1)) { _se.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _sm.compose(_sv.set(x, y, z), _sq.setFromEuler(_se), V(sx, sy, sz)).premultiply(top); const r = d[2] / 2; putSolid(this.sol, k === 'box' ? SOL.box() : k === 'cyl' ? SOL.cyl(h[1], Math.abs(sx) * sc) : k === 'tor' ? SOL.tor(h[1], r) : k === 'ball' ? SOL.ball(g, r) : g.attributes.position.array, _sm); }
    }
    return add.call(this, g, col, x, y, z, sx, sy, sz, o);
  };
  P.tri = function (pts, c, o = {}) {
    if (this.sol && !o.glow && !o.ghost) { const m = this.st[this.st.length - 1], cloth = (o.m || this.m) === 'cloth', v = V(), q = []; for (const p of pts) { v.set(...p).applyMatrix4(m); q.push(v.x, v.y, v.z); } for (let i = 0; i + 8 < q.length; i += 9) { if (cloth) { const ax = q[i + 3] - q[i], ay = q[i + 4] - q[i + 1], az = q[i + 5] - q[i + 2], bx = q[i + 6] - q[i], by = q[i + 7] - q[i + 1], bz = q[i + 8] - q[i + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; if (Math.abs(ny) < .6 * Math.hypot(nx, ny, nz)) continue; } for (let j = i; j < i + 9; j++) this.sol.push(q[j]); } }
    return tri.call(this, pts, c, o);
  };
}
/* Draw a kit and keep its triangles: for walls, stalls and buildings added after the island is made. */
const solidKit = f => { const k = new Kit(); k.sol = []; f(k); const m = k.mesh(); m.sol = k.sol; return m; };

/* ---------- The tree of boxes ---------- */
class Bvh {
  constructor(src) {
    const n0 = Math.floor(src.length / 9), ok = []; for (let i = 0; i < n0; i++) { const o = i * 9, ax = src[o + 3] - src[o], ay = src[o + 4] - src[o + 1], az = src[o + 5] - src[o + 2], bx = src[o + 6] - src[o], by = src[o + 7] - src[o + 1], bz = src[o + 8] - src[o + 2]; if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) > 1e-6) ok.push(i); }
    const n = this.n = ok.length, idx = Uint32Array.from(ok), cen = new Float32Array(n0 * 3); for (const i of ok) for (let k = 0; k < 3; k++) cen[i * 3 + k] = (src[i * 9 + k] + src[i * 9 + 3 + k] + src[i * 9 + 6 + k]) / 3;
    this.box = []; this.kid = []; /* kid: [left, right] or [-1 - first, count] */ const LEAF = 6;
    const make = (a, b) => {
      const id = this.kid.length / 2; this.kid.push(0, 0); let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, c0 = [1e9, 1e9, 1e9], c1 = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) { const o = idx[i] * 9; for (let j = 0; j < 9; j += 3) { const x = src[o + j], y = src[o + j + 1], z = src[o + j + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } for (let k = 0; k < 3; k++) { const c = cen[idx[i] * 3 + k]; if (c < c0[k]) c0[k] = c; if (c > c1[k]) c1[k] = c; } } this.box.push(x0, y0, z0, x1, y1, z1);
      if (b - a <= LEAF) { this.kid[id * 2] = -1 - a; this.kid[id * 2 + 1] = b - a; return id; }
      let ax = 0; for (let k = 1; k < 3; k++) if (c1[k] - c0[k] > c1[ax] - c0[ax]) ax = k; const mid = (c0[ax] + c1[ax]) / 2; let i = a, j = b - 1; while (i <= j) { if (cen[idx[i] * 3 + ax] < mid) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j--] = t; } } if (i === a || i === b) { idx.subarray(a, b).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]); i = (a + b) >> 1; }
      const l = make(a, i), r = make(i, b); this.kid[id * 2] = l; this.kid[id * 2 + 1] = r; return id;
    };
    if (n) make(0, n); const T = this.T = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) T[i * 9 + k] = src[idx[i] * 9 + k]; this.box = Float32Array.from(this.box); this.kid = Int32Array.from(this.kid); this.st = new Int32Array(128);
  }
  /* Nearest triangle along a ray. Fills hit.{t,nx,ny,nz}; the normal faces the ray's start. */
  ray(ox, oy, oz, dx, dy, dz, max, hit) {
    if (!this.n) return false; const B = this.box, K = this.kid, T = this.T, S = this.st, ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); let sp = 0, best = max, got = false; S[sp++] = 0;
    while (sp) {
      const i = S[--sp], b = i * 6; let t0 = (B[b] - ox) * ix, t1 = (B[b + 3] - ox) * ix; let lo = Math.min(t0, t1), hi = Math.max(t0, t1); t0 = (B[b + 1] - oy) * iy; t1 = (B[b + 4] - oy) * iy; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1)); t0 = (B[b + 2] - oz) * iz; t1 = (B[b + 5] - oz) * iz; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1)); if (hi < Math.max(lo, 0) || lo > best) continue;
      const l = K[i * 2]; if (l >= 0) { S[sp++] = l; S[sp++] = K[i * 2 + 1]; continue; }
      for (let q = -1 - l, e = q + K[i * 2 + 1]; q < e; q++) { const o = q * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az, vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az, px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-9) continue; const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * px + sy * py + sz * pz); if (u < -1e-5 || u > 1.00001) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = f * (dx * qx + dy * qy + dz * qz); if (v < -1e-5 || u + v > 1.00001) continue; const t = f * (vx * qx + vy * qy + vz * qz); if (t > 0 && t < best) { best = t; got = true; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1) / Math.hypot(nx, ny, nz); hit.t = t; hit.nx = nx * s; hit.ny = ny * s; hit.nz = nz * s; } }
    }
    return got;
  }
  /* Every triangle whose box meets this one. */
  near(x0, y0, z0, x1, y1, z1, out) {
    if (!this.n) return; const B = this.box, K = this.kid, T = this.T, S = this.st; let sp = 0; S[sp++] = 0;
    while (sp) { const i = S[--sp], b = i * 6; if (B[b] > x1 || B[b + 3] < x0 || B[b + 1] > y1 || B[b + 4] < y0 || B[b + 2] > z1 || B[b + 5] < z0) continue; const l = K[i * 2]; if (l >= 0) { S[sp++] = l; S[sp++] = K[i * 2 + 1]; continue; } for (let q = -1 - l, e = q + K[i * 2 + 1]; q < e; q++) { const o = q * 9; if (Math.min(T[o], T[o + 3], T[o + 6]) > x1 || Math.max(T[o], T[o + 3], T[o + 6]) < x0 || Math.min(T[o + 1], T[o + 4], T[o + 7]) > y1 || Math.max(T[o + 1], T[o + 4], T[o + 7]) < y0 || Math.min(T[o + 2], T[o + 5], T[o + 8]) > z1 || Math.max(T[o + 2], T[o + 5], T[o + 8]) < z0) continue; out.push(o); } }
  }
}

/* ---------- Closest approach of an upright segment and a triangle ---------- */
const _cp = { x: 0, y: 0, z: 0 }, _cl = { d2: 0, dx: 0, dy: 0, dz: 0, pierce: false };
function ptTri(px, py, pz, T, o) { // Ericson, Real-Time Collision Detection, 5.1.5
  const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8], abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz, C = _cp; if (d1 <= 0 && d2 <= 0) { C.x = ax; C.y = ay; C.z = az; return; }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) { C.x = bx; C.y = by; C.z = bz; return; } const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); C.x = ax + abx * v; C.y = ay + aby * v; C.z = az + abz * v; return; }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) { C.x = cx; C.y = cy; C.z = cz; return; } const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); C.x = ax + acx * w; C.y = ay + acy * w; C.z = az + acz * w; return; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); C.x = bx + (cx - bx) * w; C.y = by + (cy - by) * w; C.z = bz + (cz - bz) * w; return; } const q = 1 / (va + vb + vc), v = vb * q, w = vc * q; C.x = ax + abx * v + acx * w; C.y = ay + aby * v + acy * w; C.z = az + abz * v + acz * w;
}
function segTri(x, y0, y1, z, T, o) {
  const R = _cl; R.d2 = 1e9; R.pierce = false; for (const y of y0 === y1 ? [y0] : [y0, y1]) { ptTri(x, y, z, T, o); const dx = x - _cp.x, dy = y - _cp.y, dz = z - _cp.z, d = dx * dx + dy * dy + dz * dz; if (d < R.d2) { R.d2 = d; R.dx = dx; R.dy = dy; R.dz = dz; } } if (y0 === y1) return R;
  for (let k = 0; k < 3; k++) { const a = o + k * 3, b = o + (k + 1) % 3 * 3, ex = T[b] - T[a], ey = T[b + 1] - T[a + 1], ez = T[b + 2] - T[a + 2], h = ex * ex + ez * ez; let t = h > 1e-9 ? clamp(((x - T[a]) * ex + (z - T[a + 2]) * ez) / h) : 0, ey2 = T[a + 1] + ey * t; let sy = clamp(ey2, y0, y1); if (sy !== ey2 || h <= 1e-9) { const l = h + ey * ey; t = l > 1e-9 ? clamp(((x - T[a]) * ex + (sy - T[a + 1]) * ey + (z - T[a + 2]) * ez) / l) : 0; ey2 = T[a + 1] + ey * t; sy = clamp(ey2, y0, y1); } const dx = x - T[a] - ex * t, dy = sy - ey2, dz = z - T[a + 2] - ez * t, d = dx * dx + dy * dy + dz * dz; if (d < R.d2) { R.d2 = d; R.dx = dx; R.dy = dy; R.dz = dz; } }
  /* does the segment go right through the face? */ const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2], ny = uz * vx - ux * vz; if (Math.abs(ny) > 1e-7) { const sx = x - T[o], sz = z - T[o + 2], u = (sz * vx - sx * vz) / ny, v = (sx * uz - sz * ux) / ny; if (u >= 0 && v >= 0 && u + v <= 1) { const y = T[o + 1] + uy * u + vy * v; if (y > y0 && y < y1) { R.pierce = true; R.d2 = 0; const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); R.dx = nx / l; R.dy = ny / l; R.dz = nz / l; R.py = y; } } }
  return R;
}

/* ---------- The world's colliders ---------- */
const Phys = {
  add(I, m) { if (m.sol && m.sol.length) { const e = m.matrix; m.updateMatrix(); const out = []; putSolid(out, m.sol, e); (I.phys = I.phys || []).push(new Bvh(out)); m.sol = null; } return m; },
  /* Whole islands that a box touches, and moving things near it: calls f(bvh, offset and turn). */
  _t: { x: 0, y: 0, z: 0, c: 1, s: 0, mv: null, I: null },
  each(x, y, z, r, f) {
    const t = this._t; for (const I of W.islands) { if (I.fallen || !I.phys) continue; const dx = x - I.p.x, dz = z - I.p.z, m = I.R * 1.12 + r; if (dx * dx + dz * dz > m * m || y - r > I.p.y + (I.top || 90) || y + r < I.p.y - I.depth * 1.3 - 20) continue; t.x = I.p.x; t.y = I.p.y; t.z = I.p.z; t.c = 1; t.s = 0; t.mv = null; t.I = I; for (const b of I.phys) f(b, t); if (I.tram && I.tramB) { const g = I.tram.position; if (Math.hypot(dx - g.x, dz - g.z) < 9 + r) { const a = I.tram.rotation.y; t.x += g.x; t.y += g.y; t.z += g.z; t.c = Math.cos(a); t.s = Math.sin(a); f(I.tramB, t); } } }
    for (const s of W.ships) { if (s.dead || !s.bvh) continue; const q = r + 15; if (Math.abs(x - s.p.x) > q || Math.abs(z - s.p.z) > q || Math.abs(y - s.p.y) > r + 24) continue; t.x = s.p.x; t.y = s.p.y; t.z = s.p.z; t.c = Math.cos(s.yaw); t.s = Math.sin(s.yaw); t.mv = s; t.I = null; f(s.bvh, t); }
  },
  /* Nearest solid thing along a line: {t, n, I, mv} or null. Terrain is walked along its height function. */
  _h: { t: 0, nx: 0, ny: 0, nz: 0 }, _o: { t: 0, nx: 0, ny: 0, nz: 0, I: null, mv: null },
  ray(o, d, max, terrain = true) {
    const R = this._o, h = this._h; R.t = max; let got = false; const mx = o.x + d.x * max / 2, my = o.y + d.y * max / 2, mz = o.z + d.z * max / 2;
    this.each(mx, my, mz, max / 2, (b, t) => { const x = o.x - t.x, z = o.z - t.z, lx = x * t.c - z * t.s, lz = x * t.s + z * t.c, dx = d.x * t.c - d.z * t.s, dz = d.x * t.s + d.z * t.c; if (b.ray(lx, o.y - t.y, lz, dx, d.y, dz, R.t, h)) { got = true; R.t = h.t; R.nx = h.nx * t.c + h.nz * t.s; R.ny = h.ny; R.nz = -h.nx * t.s + h.nz * t.c; R.I = t.I; R.mv = t.mv; } });
    if (terrain) for (const I of W.islands) { if (I.fallen) continue; const dx = mx - I.p.x, dz = mz - I.p.z, m = I.R * 1.06 + max / 2; if (dx * dx + dz * dz > m * m || Math.min(o.y, o.y + d.y * max) > I.p.y + 40 || Math.max(o.y, o.y + d.y * max) < I.p.y - 20) continue; const st = max < 16 ? .35 : .9, n = Math.ceil(R.t / st); let was = null; for (let i = 0; i <= n; i++) { const t = Math.min(R.t, i * st), x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y > I.p.y + 40 || !I.inside(x, z)) { was = null; continue; } const g = y - I.hAt(x, z); if (g <= 0 && g > -4 && was !== null && was > 0) { let a = Math.max(0, t - st), b = t; for (let q = 0; q < 6; q++) { const c = (a + b) / 2; if (o.y + d.y * c > I.hAt(o.x + d.x * c, o.z + d.z * c)) a = c; else b = c; } if (a < R.t) { R.t = a; R.nx = 0; R.ny = 1; R.nz = 0; R.I = I; R.mv = null; got = true; } break; } was = g; } }
    return got ? R : null;
  },
  /* A thick ray, for the camera arm: the shortest of a centre line and a ring of lines around it. */
  thick(o, d, max, r) { const a = Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), u = a.cross(d).normalize(), v = u.clone().cross(d), q = V(); let t = max; for (let i = 0; i < 5; i++) { q.copy(o); if (i) q.addScaledVector(u, [0, r, -r, 0, 0][i]).addScaledVector(v, [0, 0, 0, r, -r][i]); const h = this.ray(q, d, t); if (h) t = Math.min(t, h.t); } return t; },
  /* Push a capsule (feet at p, bottom sphere lifted by lift) out of everything and take the speed into surfaces out of v.
     Returns the flags of what it touched. prev is where it was: it settles which side of a pierced face is outside. */
  _l: [], _hit: { wall: false, ceil: false, floor: false, nx: 0, ny: 0, nz: 0, mv: null },
  capsule(p, r, H, lift, v, prev, flat = true) {
    const hit = this._hit; hit.wall = hit.ceil = hit.floor = false; hit.mv = null; const L = this._l, y0 = lift + r, y1 = Math.max(y0, H - r), pad = .35; let any = false;
    this.each(p.x, p.y + H / 2, p.z, H / 2 + r + pad, (b, t) => {
      L.length = 0; const wx = p.x - t.x, wz = p.z - t.z; let x = wx * t.c - wz * t.s, z = wx * t.s + wz * t.c, y = p.y - t.y; b.near(x - r - pad, y + lift - pad, z - r - pad, x + r + pad, y + H + pad, z + r + pad, L); if (!L.length) return; const T = b.T, x0 = x, yy0 = y, z0 = z; let moved = false;
      for (let k = 0; k < PHYS.iter; k++) {
        let best = 1e-4, nx = 0, ny = 0, nz = 0; for (const o of L) { const c = segTri(x, y + y0, y + y1, z, T, o); if (c.d2 >= r * r) continue; let ax = c.dx, ay = c.dy, az = c.dz, dep; if (c.pierce) { let s = 1; if (prev) { const px = prev.x - t.x, pz = prev.z - t.z, qx = px * t.c - pz * t.s, qz = px * t.s + pz * t.c, qy = prev.y - t.y + H / 2; if ((qx - T[o]) * ax + (qy - T[o + 1]) * ay + (qz - T[o + 2]) * az < 0) s = -1; } ax *= s; ay *= s; az *= s; dep = r * .6; } else { const l = Math.sqrt(c.d2); if (l < 1e-5) continue; ax /= l; ay /= l; az /= l; dep = r - l; }
          if (flat && ay < PHYS.slope && ay > -.5) { const h = Math.hypot(ax, az); if (h > .2) { ax /= h; az /= h; ay = 0; dep /= h; } } if (dep > best) { best = dep; nx = ax; ny = ay; nz = az; } }
        if (best <= 1.01e-4) break; best = Math.min(best, r); x += nx * best; y += ny * best; z += nz * best; moved = true; const wnx = nx * t.c + nz * t.s, wnz = -nx * t.s + nz * t.c; if (ny > PHYS.slope) hit.floor = true; else if (ny < -.5) hit.ceil = true; else hit.wall = true; hit.nx = wnx; hit.ny = ny; hit.nz = wnz; if (t.mv) hit.mv = t.mv; if (v) { const d = v.x * wnx + v.y * ny + v.z * wnz; if (d < 0) { v.x -= wnx * d; v.y -= ny * d; v.z -= wnz * d; } }
      }
      if (moved) { any = true; const dx = x - x0, dz = z - z0; p.x += dx * t.c + dz * t.s; p.z += -dx * t.s + dz * t.c; p.y += y - yy0; }
    });
    return any ? hit : null;
  },
  /* Is there room for a body here? */
  free(x, y, z, r = PHYS.radius, H = PHYS.height, lift = PHYS.step) { let ok = true; const L = this._l; this.each(x, y + H / 2, z, H / 2 + r, (b, t) => { if (!ok) return; L.length = 0; const wx = x - t.x, wz = z - t.z, lx = wx * t.c - wz * t.s, lz = wx * t.s + wz * t.c, ly = y - t.y; b.near(lx - r, ly + lift, lz - r, lx + r, ly + H, lz + r, L); for (const o of L) if (segTri(lx, ly + lift + r, ly + H - r, lz, b.T, o).d2 < r * r * .92) { ok = false; break; } }); return ok; },
  /* Sweep: move p by v*dt in steps shorter than the radius, sliding as it goes. */
  sweep(p, v, dt, r, H, lift, flat = true) { const l = v.length() * dt, n = Math.min(24, Math.max(1, Math.ceil(l / (r * .55)))), s = dt / n, prev = V(), out = { wall: false, ceil: false, floor: false, nx: 0, nz: 0, mv: null }; for (let i = 0; i < n; i++) { prev.copy(p); p.addScaledVector(v, s); const h = this.capsule(p, r, H, lift, v, prev, flat); if (h) { if (h.wall) { out.wall = true; out.nx = h.nx; out.nz = h.nz; } out.ceil = out.ceil || h.ceil; out.floor = out.floor || h.floor; out.mv = h.mv || out.mv; if (h.wall && p.distanceTo(prev) > l / n + r) p.copy(prev); } } return out; }
};

