// Помощники для сборки моделей
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, noise } from './util.js';

const col = new THREE.Color();
// Приводит геометрию к общему виду: без индексов, с цветом вершин и UV в метрах
export function prep(g, color = 0xffffff, uv = 1, keepUV) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, p = g.attributes.position, nn = g.attributes.normal, c = new Float32Array(n * 3);
  col.set(color); for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!keepUV) {
    const u = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const a = Math.abs(nn.getX(i)), b = Math.abs(nn.getY(i)), d = Math.abs(nn.getZ(i)); const [s, t] = a >= b && a >= d ? [p.getZ(i), p.getY(i)] : b >= d ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; u[i * 2] = s * uv; u[i * 2 + 1] = t * uv; }
    g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  }
  g.morphAttributes = {}; return g;
}
export const M = (p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ')), V(...(typeof s === 'number' ? [s, s, s] : s)));

export class Batch {
  constructor() { this.m = {}; }
  // o: цвет, масштаб UV, матрица детали, матрица всего предмета
  add(mat, g, color, m, base, uv = .5) { g = prep(g.clone(), color, uv); if (m) g.applyMatrix4(m); if (base) g.applyMatrix4(base); (this.m[mat] ||= []).push(g); return this; }
  build(mats, opt = {}) {
    const grp = new THREE.Group();
    for (const k in this.m) { const mesh = new THREE.Mesh(mergeGeometries(this.m[k]), mats[k]); mesh.castShadow = opt.cast !== false; mesh.receiveShadow = opt.receive !== false; grp.add(mesh); }
    this.m = {}; return grp;
  }
}
// Брусок со снятыми фасками: блики на рёбрах делают детали объёмными
export function rbox(w, h, d, b = .02) {
  b = Math.min(b, w / 2.1, h / 2.1, d / 2.1);
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1 }); g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
export function extrude(pts, d, b = .004) { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
export const cyl = (r, h, n = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
export const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
// Мешок с песком
export function bag(seed) {
  const g = new THREE.SphereGeometry(1, 14, 9), p = g.attributes.position, q = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = noise(x * 2 + seed * 9 + 50, z * 2 + y * 2 + 50) - .5;
    p.setXYZ(i, q(x, .62) * (.2 + n * .05), q(y, .8) * (.12 + n * .04) - Math.abs(z) ** 3 * .02, q(z, .55) * (.37 + n * .03)); }
  g.computeVertexNormals(); return g;
}
export { mergeGeometries };
