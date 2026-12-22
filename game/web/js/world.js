// Карта: материалы, берега, укрытия, техника, причал, мины
import * as THREE from 'three';
import { V, rng, fbm, noise, lerp, clamp, smooth, pbr, ground, groundN, craters, wave, ZONES, ZONE0, ZLEN, PIER, FAR } from './util.js';
import { Batch, M, rbox, cyl, bag, extrude, lathe, prep, mergeGeometries } from './geo.js';

export async function makeMats(step) {
  const T = {}, std = (t, o = {}) => new THREE.MeshStandardMaterial({ ...t, vertexColors: true, ...o });
  T.sand = pbr(512, 1.9, (u, v) => { const w = fbm(u * 6, v * 6, 4, 6, 2), r = Math.sin((v * 26 + w * 5) * 6.283) * .5 + .5, g = noise(u * 256, v * 256, 256, 3), p = noise(u * 64, v * 64, 64, 8) > .86 ? .35 : 0; const c = .7 + w * .28 + r * .05 + (g - .5) * .16 - p * .3; return [r * .34 * smooth(.3, .6, w) + w * 1.6 + g * .16 + p, c, c * .93, c * .82, .93]; }); await step();
  T.conc = pbr(512, 3, (u, v) => { const a = fbm(u * 4, v * 4, 5, 4, 5), g = noise(u * 180, v * 180, 180, 4), cr = Math.abs(fbm(u * 5, v * 5, 4, 5, 14) - .5), k = cr < .012 ? 1 : 0, st = fbm(u * 14, v * 2, 3, 14, 9) * .3, brd = (v * 6) % 1 < .025 ? 1 : 0; const c = .5 + a * .5 + (g - .5) * .1 - st * .5 - k * .3 - brd * .1; return [a * 1.4 + g * .22 - k * 1.2 - brd * .5, c, c * .97, c * .92, .88]; }); await step();
  T.bag = pbr(256, 2.2, (u, v) => { const a = Math.sin(u * 6.283 * 32), b = Math.sin(v * 6.283 * 32), n = fbm(u * 5, v * 5, 4, 5, 6), w = (a * b > 0 ? Math.abs(a) : Math.abs(b)); const c = .6 + w * .22 + n * .35; return [w * .55 + n * .7, c, c * .95, c * .86, .97]; }); await step();
  T.metal = pbr(512, 1.6, (u, v) => { const r = fbm(u * 6, v * 6, 5, 6, 31), g = noise(u * 120, v * 120, 120, 33), k = smooth(.48, .62, r), s = noise(u * 8, v * 90, 90, 35); const c = .75 + g * .12 + s * .1; return [k * .9 + g * .2 * k + s * .08, lerp(c * .62, .5 + g * .2, k), lerp(c * .6, .38 + g * .15, k), lerp(c * .56, .3 + g * .08, k), lerp(.6, .95, k), lerp(.3, .03, k)]; }); await step();
  T.wood = pbr(512, 2, (u, v) => { const n = fbm(u * 3, v * 40, 4, 40, 41), rg = Math.sin((v * 14 + fbm(u * 3, v * 5, 3, 5, 44) * 5) * 6.283) * .5 + .5, g = noise(u * 40, v * 256, 256, 46), pl = (v * 5) % 1 < .03 ? 1 : 0; const c = .52 + n * .38 + rg * .13 + (g - .5) * .14 - pl * .4; return [n + rg * .3 + g * .25 - pl * 2, c, c * .92, c * .8, .72]; }); await step();
  T.cloth = pbr(256, 1.5, (u, v) => { const a = Math.sin((u + v) * 6.283 * 48) * .5 + .5, f = fbm(u * 3, v * 3, 4, 3, 51), g = noise(u * 128, v * 128, 128, 52); const c = .66 + f * .36 + a * .07 + g * .07; return [a * .28 + f * 3.4 + g * .15, c, c, c * .97, .95]; }); await step();
  T.gear = pbr(256, 1.4, (u, v) => { const f = fbm(u * 6, v * 6, 5, 6, 61), g = noise(u * 90, v * 90, 90, 62); const c = .72 + f * .35 + g * .1; return [f * 1.6 + g * .3, c, c, c * .98, .5 + f * .4]; }); await step();
  T.camo = pbr(512, 1.5, (u, v) => { const a = Math.sin((u + v) * 6.283 * 90) * .5 + .5, f = fbm(u * 5, v * 5, 4, 5, 71), q = fbm(u * 9, v * 9, 3, 9, 74), w = fbm(u * 9 + 3, v * 9 + 5, 3, 9, 79), g = noise(u * 200, v * 200, 200, 52); const c = q > .56 ? [.36, .35, .27] : w > .57 ? [.5, .4, .29] : [.66, .66, .55], l = .84 + f * .26 + a * .05 + g * .06; return [a * .25 + f * 4.2 + g * .12, c[0] * l, c[1] * l, c[2] * l, .96]; }); await step();
  const mats = {
    conc: std(T.conc), bag: std(T.bag), metal: std(T.metal, { metalness: 1 }), wood: std(T.wood), cloth: std(T.cloth, { normalScale: new THREE.Vector2(.6, .6) }), gear: std(T.gear), leather: std(T.gear),
    steel: std({ normalMap: T.gear.normalMap }, { metalness: .85, roughness: .42, normalScale: new THREE.Vector2(.12, .12) }),
    paint: std({ map: T.gear.map, normalMap: T.metal.normalMap }, { normalScale: new THREE.Vector2(.3, .3), roughness: .55, metalness: .15 }), rock: std(T.conc), flag: std({}, { roughness: .9, side: THREE.DoubleSide })
  };
  mats.camo = std(T.camo);
  mats.sand = std(T.sand, { roughness: 1 });
  mats.sand.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      // второй масштаб текстуры убирает видимый повтор
      .replace('#include <map_fragment>', 'vec3 tA=texture2D(map,vMapUv).rgb,tB=texture2D(map,vMapUv.yx*.137).rgb,tC=texture2D(map,vMapUv*.031).rgb;float wet=1.-smoothstep(.12,.62,vW.y+tC.r*.5-.35);diffuseColor.rgb*=tA*mix(vec3(1.),tB*1.35,.7)*mix(vec3(1.),tC*1.4,.6);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.97,.16,wet*.92);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,wet*.72));')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(1.,.42,wet);');
  };
  mats._tex = T; return mats;
}

const C = { bag: 0x8b7a55, bag2: 0x776848, conc: 0xa8a294, rust: 0x8f8176, steel: 0x77797c, burnt: 0x3a332d, wood: 0xa48c70, dark: 0x1b1a19, olive: 0x5d6138, grey: 0x5b6266 };

export class World {
  constructor(scene, mats, low) {
    Object.assign(this, { scene, mats, low });
    this.cols = []; this.grid = new Map(); this.covers = Array.from({ length: ZONES + 1 }, () => []); this.barriers = []; this.fires = []; this.guns = []; this.sea = []; this.supplies = []; this.t = 0;
  }
  // Прямоугольное препятствие: центр, полуразмеры, поворот вокруг вертикали
  col(x, y, z, hx, hy, hz, yaw = 0, kind = 'sand', tag) {
    const c = { x, y, z, hx, hy, hz, c: Math.cos(yaw), s: Math.sin(yaw), r: Math.hypot(hx, hz), kind, tag, on: true };
    this.cols.push(c); const a = Math.floor((x - c.r) / 10), b = Math.floor((x + c.r) / 10); for (let i = a; i <= b; i++) { if (!this.grid.has(i)) this.grid.set(i, []); this.grid.get(i).push(c); } return c;
  }
  near(x) { return this.grid.get(Math.floor(x / 10)) || []; }
  // Выталкивает круг из препятствий, возвращает высоту опоры
  solve(p, r, feet) {
    let floor = p.z > -7 && p.z < 10 && Math.abs(p.x - PIER) < 2.1 ? Math.max(.62, ground(p.x, p.z)) : ground(p.x, p.z);
    for (const c of this.near(p.x)) {
      if (!c.on) continue; const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > (c.r + r) ** 2) continue;
      const lx = dx * c.c + dz * c.s, lz = -dx * c.s + dz * c.c, top = c.y + c.hy; if (feet > top + .02 || feet + 1.7 < c.y - c.hy) { if (feet > top && Math.abs(lx) < c.hx + r * .5 && Math.abs(lz) < c.hz + r * .5) floor = Math.max(floor, top); continue; }
      if (feet > top - .32) { if (Math.abs(lx) < c.hx + r * .5 && Math.abs(lz) < c.hz + r * .5) floor = Math.max(floor, top); continue; }
      const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), push;
      if (d >= r) continue;
      if (d > 1e-5) { push = r - d; ex /= d; ez /= d; } else { const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz); if (px < pz) { ex = Math.sign(lx) || 1; ez = 0; push = px + r; } else { ex = 0; ez = Math.sign(lz) || 1; push = pz + r; } }
      p.x += (ex * c.c - ez * c.s) * push; p.z += (ex * c.s + ez * c.c) * push; p.hit = true;
    }
    return floor;
  }
  // Луч: ближайшее попадание в землю, воду или препятствие
  ray(o, d, max = 300, walls) {
    let best = max, n = V(0, 1, 0), kind = null;
    let py = o.y - ground(o.x, o.z), pt = 0; const wet = z => z > 0 && z < FAR;
    for (let t = .5; t < best; t += .4 + t * .02) {
      const x = o.x + d.x * t, z = o.z + d.z * t, g = Math.max(ground(x, z), wet(z) ? 0 : -9), h = o.y + d.y * t - g;
      if (h < 0) { let a = pt, b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2, X = o.x + d.x * m, Z = o.z + d.z * m; if (o.y + d.y * m < Math.max(ground(X, Z), wet(Z) ? 0 : -9)) b = m; else a = m; } best = b; const X = o.x + d.x * b, Z = o.z + d.z * b; kind = Z > 0 && ground(X, Z) < 0 ? 'water' : 'sand'; n = kind === 'water' ? V(0, 1, 0) : groundN(X, Z); break; }
      py = h; pt = t; if (h > 45 && d.y >= 0) break;
    }
    const seen = new Set(), x0 = Math.min(o.x, o.x + d.x * best), x1 = Math.max(o.x, o.x + d.x * best);
    for (let i = Math.floor(x0 / 10); i <= Math.floor(x1 / 10); i++) for (const c of this.grid.get(i) || []) {
      if (!c.on || c.ghost || seen.has(c)) continue; seen.add(c);
      const dx = o.x - c.x, dz = o.z - c.z, ox = dx * c.c + dz * c.s, oz = -dx * c.s + dz * c.c, oy = o.y - c.y, vx = d.x * c.c + d.z * c.s, vz = -d.x * c.s + d.z * c.c;
      let a = 0, b = best, ax = -1, sg = 0;
      for (const [p, v, h, k] of [[ox, vx, c.hx, 0], [oy, d.y, c.hy, 1], [oz, vz, c.hz, 2]]) {
        if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) { b = -1; break; } continue; }
        let t0 = (-h - p) / v, t1 = (h - p) / v; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > a) { a = t0; ax = k; sg = -Math.sign(v); } b = Math.min(b, t1); if (a > b) break;
      }
      if (a <= b && ax >= 0 && a < best) { best = a; kind = c.kind; n = ax === 1 ? V(0, sg, 0) : ax === 0 ? V(c.c * sg, 0, c.s * sg) : V(-c.s * sg, 0, c.c * sg); }
    }
    return { t: best, kind, n, p: V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best) };
  }

  land(x0, x1, z0, z1, sx, sz, coarse) {
    const nx = Math.round((x1 - x0) / sx), nz = Math.round((z1 - z0) / sz), g = new THREE.BufferGeometry(), n = (nx + 1) * (nz + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), K = new Float32Array(n * 3), I = [];
    const H = new Float32Array(n), cl = new THREE.Color();
    for (let i = 0, k = 0; i <= nx; i++) for (let j = 0; j <= nz; j++, k++) H[k] = ground(x0 + i * sx, z0 + j * sz);
    const h = (i, j) => H[clamp(i, 0, nx) * (nz + 1) + clamp(j, 0, nz)];
    for (let i = 0, k = 0; i <= nx; i++) for (let j = 0; j <= nz; j++, k++) {
      const x = x0 + i * sx, z = z0 + j * sz, y = H[k], v = V((h(i - 1, j) - h(i + 1, j)) / sx, 2, (h(i, j - 1) - h(i, j + 1)) / sz).normalize();
      P.set([x, y, z], k * 3); N.set([v.x, v.y, v.z], k * 3); U.set([x * .32, z * .32], k * 2);
      const m = fbm(x * .07, z * .07, 3, undefined, 77), gr = smooth(coarse ? 3 : 2.5, coarse ? 9 : 6.5, y + (m - .5) * 5) * smooth(.62, .86, v.y), rk = smooth(.84, .66, v.y);
      let burn = 0; if (!coarse) for (const c of craters) { const q = Math.hypot(x - c.x, z - c.z) / c.r; if (q < 1.6) burn = Math.max(burn, smooth(1.6, .2, q)); }
      cl.setRGB(.66, .58, .46).lerp(new THREE.Color(.27, .28, .1), gr * .85).lerp(new THREE.Color(.3, .26, .21), rk * .8).lerp(new THREE.Color(.17, .14, .11), burn * .72);
      K.set([cl.r, cl.g, cl.b], k * 3); if (i < nx && j < nz) { const a = k, b = k + 1, c = k + nz + 1; I.push(a, b, c, c, b, c + 1); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, this.mats.sand); m.receiveShadow = true; this.scene.add(m);
  }
  bags(b, x, z, yaw, len, seed, rows = 4) {
    const y = ground(x, z), base = M([x, 0, z], [0, -yaw, 0]), sy = Math.sin(yaw), cy = Math.cos(yaw), n = Math.round(len / .66);
    for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r > 1 ? 1 : 0); i++) for (let k = 0; k < (r < 2 ? 2 : 1); k++) {
      const s = this.bagG[(i * 3 + r * 5 + k + seed) % 6], o = noise(i * 3.7 + seed, r * 9.1 + k * 4) - .5;
      b.add('bag', s, (i + r + k) % 3 ? C.bag : C.bag2, M([(r < 2 ? (k ? .17 : -.17) : 0) + o * .05, .06 + r * .235 + lerp(ground(x - sy * (i + .5 - n / 2) * .68, z + cy * (i + .5 - n / 2) * .68), y, r * .12), (i + .5 + (r % 2 ? .5 : 0) - n / 2) * .68], [o * .2, o * .25, o * .12], [1.05, 1.1, 1]), base, 1.1);
    }
    this.col(x, y + .5, z, .3, rows * .118 + .04, len / 2 + .12, yaw, 'sand');
  }
  hedgehog(b, x, z, yaw, tag) {
    const y = ground(x, z), base = M([x, y + .52, z], [0, yaw, 0]);
    for (const r of [[0, 0, .82], [.95, 1.57, .3], [-.8, .7, -.75]]) { b.add('metal', rbox(1.75, .15, .02, .004), C.rust, M([0, 0, 0], r), base, .8); for (const s of [-1, 1]) b.add('metal', rbox(1.75, .018, .11, .004), C.rust, M([0, .075 * s, 0], [0, 0, 0]).premultiply(M([0, 0, 0], r)), base, .8); }
    return this.col(x, y + .5, z, .5, .55, .5, 0, 'metal', tag);
  }
  wire(b, x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / .3), pts = []; for (let i = 0; i <= n * 6; i++) { const t = i / (n * 6), a = i / 6 * 6.283, x = lerp(x0, x1, t), z = lerp(z0, z1, t), dx = (z1 - z0) / L, dz = -(x1 - x0) / L; pts.push(V(x + dx * Math.cos(a) * .42, ground(x, z) + .42 + Math.sin(a) * .42, z + dz * Math.cos(a) * .42)); }
    b.add('steel', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 12, .007, 3), 0x6b5e54);
    for (let i = 0; i <= L / 2.4; i++) { const t = i / (L / 2.4), x = lerp(x0, x1, t), z = lerp(z0, z1, t); b.add('wood', cyl(.045, 1.25, 7), C.wood, M([x, ground(x, z) + .5, z], [.06, i, .05])); }
  }
  bunker(b, x, z, yaw, s = 1) {
    const y = ground(x, z), B = M([x, y - .4, z], [0, -yaw, 0], s), w = C.conc;
    b.add('conc', rbox(4.6, 1.75, 7.6, .16), w, M([0, .85, 0]), B); b.add('conc', rbox(5.2, .75, 8.4, .2), w, M([0, 3.05, 0]), B); b.add('conc', rbox(3.6, .5, 6.4, .2), w, M([.2, 3.6, 0]), B);
    for (const s of [-1, 1]) b.add('conc', rbox(4.4, 1.1, 1.3, .08), w, M([0, 2.2, 3.1 * s]), B);
    b.add('conc', rbox(3.4, 1.04, 5.2, .04), 0x0d0c0c, M([.3, 2.2, 0]), B); b.add('conc', rbox(.3, .14, 5.2, .03), w, M([-2.25, 1.8, 0]), B);
    for (let i = -2; i <= 2; i++) b.add('steel', cyl(.03, 1.1, 7), C.steel, M([-1.9, 2.2, i * 1.1]), B);
    b.add('steel', cyl(.04, 1.7, 10), C.dark, M([-2.4, 2.12, .5], [0, 0, 1.57]), B);
    this.col(x, y + 1.3, z, 2.35 * s, 1.95 * s, 3.9 * s, yaw, 'stone'); return y;
  }
  teeth(b, x, z, n) { for (let i = 0; i < n; i++) { const Z = z + i * 1.7, y = ground(x, Z); const g = new THREE.CylinderGeometry(.24, .66, 1.05, 4, 1); g.rotateY(Math.PI / 4); b.add('conc', g, C.conc, M([x, y + .38, Z], [0, noise(i, x) * .5, 0]), null, .7); this.col(x, y + .4, Z, .42, .5, .42, 0, 'stone'); } }
  crates(b, x, z, yaw) {
    const y = ground(x, z), B = M([x, y, z], [0, -yaw, 0]);
    const cr = (px, py, pz, s, r, c) => { b.add('wood', rbox(s, s * .82, s, .02), c, M([px, py, pz], [0, r, 0]), B, .9); for (const q of [-1, 1]) for (const w of [-1, 1]) b.add('wood', rbox(s * 1.03, s * .1, .03, .006), 0x6e5338, M([0, .34 * s * w, .5 * s * q]).premultiply(M([px, py, pz], [0, r, 0])), B, .9); };
    cr(0, .42, 0, 1.05, .1, C.wood); cr(.1, .4, 1.15, .98, -.15, 0x8a6a48); cr(0, 1.2, .5, .85, .35, C.olive); this.col(x + Math.sin(-yaw) * -.5, y + .75, z + Math.cos(yaw) * .5, .55, .85, 1.1, yaw, 'wood');
    b.add('paint', cyl(.29, .88, 18), 0x4e5a3c, M([-.2, .44, -1]), B); for (const h of [.2, .62]) b.add('paint', new THREE.TorusGeometry(.292, .014, 6, 18), 0x4e5a3c, M([-.2, h, -1], [1.57, 0, 0]), B);
  }
  tank(b, x, z, yaw) {
    const y = ground(x, z), B = M([x, y - .12, z], [.05, -yaw, .07]), c = C.burnt, R = Math.PI / 2;
    b.add('metal', extrude([[-2.9, .75], [-3, 1.25], [-2.6, 1.72], [1.5, 1.72], [2.9, 1.2], [3.05, .85], [2.5, .5], [-2.5, .5]], 1.9, .05), 0x857a70, null, B, .5);
    for (const s of [-1, 1]) {
      b.add('metal', extrude([[-3, .55], [-3.05, .85], [-2.7, 1.15], [2.6, 1.15], [3.05, .85], [2.9, .5], [2.3, .06], [-2.3, .06]], .5, .05), 0x4d443d, M([0, 0, 1.25 * s]), B, .9);
      for (let i = 0; i < 6; i++) { b.add('metal', cyl(.33, .1, 18), C.steel, M([-2 + i * .8, .42, 1.53 * s], [R, 0, 0]), B); b.add('metal', cyl(.12, .16, 12), 0x5c4a3e, M([-2 + i * .8, .42, 1.55 * s], [R, 0, 0]), B); }
      b.add('metal', rbox(6, .05, .66, .02), 0x857a70, M([0, 1.24, 1.27 * s]), B); for (let i = 0; i < 26; i++) b.add('metal', rbox(.05, .05, .5, .01), 0x3c352f, M([-2.7 + i * .21, 1.17, 1.25 * s]), B);
      b.add('metal', rbox(1.1, .26, .4, .04), 0x6b5b4e, M([-1.9, 1.42, 1.28 * s]), B);
    }
    const T = M([-.2, 1.7, 0], [0, .5, .04]).premultiply(B);
    b.add('metal', extrude([[-1.4, 0], [-1.45, .4], [-1.1, .72], [.6, .72], [1.15, .35], [1.1, 0]], 1.75, .12), 0x857a70, null, T, .5); b.add('metal', cyl(.34, .2, 18), 0x6b5b4e, M([-.5, .8, .35]), T); b.add('metal', rbox(.4, .5, .75, .08), 0x6b5b4e, M([1.15, .34, 0]), T);
    b.add('metal', cyl(.085, 3.4, 16), 0x564a41, M([2.8, .3, 0], [0, 0, -R - .07]), T); b.add('metal', cyl(.13, .34, 16), 0x564a41, M([4.4, .19, 0], [0, 0, -R - .07]), T);
    this.col(x, y + .8, z, 3, .85, 1.5, yaw, 'metal'); this.col(x - .2 * Math.cos(yaw), y + 2, z, 1.1, .45, 1, yaw, 'metal'); this.fires.push({ p: V(x - Math.cos(yaw) * 1.2, y + 1.9, z - Math.sin(yaw) * 1.2), k: 1, f: 1 });
  }
  // Десантный катер, выброшенный на берег
  craft(b, x, z, yaw, tilt = .05) {
    const y = ground(x, z), B = M([x, y - .15, z], [tilt, -yaw, .05]), g = C.grey;
    for (const s of [-1, 1]) { b.add('paint', extrude([[-5, .2], [-5.1, 2.1], [3.6, 2.2], [4.9, 2.4], [4.9, 1.2], [4.1, .2]], .14, .03), g, M([0, 0, 1.75 * s]), B, .4); b.add('paint', rbox(9.6, .1, .3, .03), 0x474d50, M([-.1, 2.18, 1.8 * s]), B); for (let i = 0; i < 8; i++) b.add('paint', rbox(.09, 1.8, .1, .02), 0x50575a, M([-4.6 + i * 1.2, 1.15, 1.63 * s]), B); }
    b.add('wood', rbox(9.6, .12, 3.4, .03), 0x7d6a50, M([-.3, .3, 0]), B); b.add('paint', rbox(.14, 1.9, 3.5, .03), g, M([-5.05, 1.2, 0]), B); b.add('paint', rbox(2.6, .1, 3.2, .03), 0x50575a, M([6, .55, 0], [0, 0, -.25]), B); for (let i = 0; i < 6; i++) b.add('paint', rbox(.06, .06, 3, .015), 0x3d4346, M([5 + i * .4, .85 - i * .1, 0], [0, 0, -.25]), B);
    b.add('paint', rbox(1.3, 1.5, 1.3, .06), g, M([-4.1, 1.7, -.9]), B); b.add('paint', cyl(.06, 2, 8), 0x3d4346, M([-4.3, 3, .8]), B);
    const cs = Math.cos(yaw), sn = Math.sin(yaw); for (const s of [-1, 1]) this.col(x - sn * 1.75 * s, y + 1, z + cs * 1.75 * s, 4.9, 1.15, .12, yaw, 'metal'); this.col(x - cs * 4.6, y + 1, z - sn * 4.6, .7, 1.2, 1.7, yaw, 'metal');
  }
  tree(b, x, z, r) {
    const y = ground(x, z), h = r.range(4, 8), pts = [V(0, -.3, 0)]; for (let i = 1; i <= 4; i++) pts.push(V(r.range(-.3, .3) * i * .5, h * i / 4, r.range(-.3, .3) * i * .5));
    const cv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cv, 10, .2, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - clamp(p.getY(i) / h, 0, 1) * .78, a = cv.getPoint(clamp(p.getY(i) / h, 0, 1)); p.setX(i, a.x + (p.getX(i) - a.x) * k); p.setZ(i, a.z + (p.getZ(i) - a.z) * k); } g.computeVertexNormals(); b.add('wood', g, C.burnt, M([x, y, z]), null, .7);
    for (let i = 0; i < 9; i++) { const t = r.range(.4, .97), a = r.range(0, 6.28), l = r.range(.7, 2.2) * (1.25 - t), o = cv.getPoint(t), c2 = new THREE.CatmullRomCurve3([o, o.clone().add(V(Math.cos(a) * l * .5, l * .22, Math.sin(a) * l * .5)), o.clone().add(V(Math.cos(a) * l, l * .75, Math.sin(a) * l))]); b.add('wood', new THREE.TubeGeometry(c2, 4, .03, 4), C.burnt, M([x, y, z])); }
    this.col(x, y + 1.5, z, .16, 2, .16, 0, 'wood');
  }

  async build(step) {
    const r = rng(1944), { scene, mats } = this; this.bagG = [0, 1, 2, 3, 4, 5].map(bag);
    this.land(-90, PIER + 130, -100, 34, 1.5, 1.4); await step(); this.land(PIER - 330, PIER + 330, FAR - 30, FAR + 230, 6, 5, true); await step();
    for (let Z = 0; Z < ZONES; Z++) {
      const X = ZONE0 + Z * ZLEN, b = new Batch();
      for (const [x, z] of [[5, -12], [7, -31], [19, -22], [29, -9], [31, -35]]) this.bags(b, X + x + r.range(-1.5, 1.5), z + r.range(-2.5, 2.5), r.range(-.2, .2), 3.4, Z * 7 + x | 0);
      for (const [x, z] of [[46, -7], [49, -23], [47, -38], [60, -15], [62, -31], [61, -4], [75, -9], [76, -24], [74, -39]]) { const px = X + x + r.range(-1.2, 1.2), pz = z + r.range(-1.8, 1.8); this.bags(b, px, pz, r.range(-.15, .15), 2.7, Z + x); this.covers[Z].push({ p: V(px + .85, 0, pz), u: null }); }
      const by = this.bunker(b, X + ZLEN - 9, -35, 0); void by;
      if (Z % 2 === 0) this.tank(b, X + 38, -19 + r.range(-3, 3), r.range(2.4, 3.8)); else { this.crates(b, X + 39, -21, r.range(0, 1.5)); this.crates(b, X + 55, -29, r.range(0, 1.5)); this.craft(b, X + 30, -2.5, -1.9 + r.range(-.2, .2), .08); }
      for (let i = 0; i < 7; i++) this.hedgehog(b, X + 6 + i * 12, r.range(-2, 4), r.range(0, 3)); for (let i = 0; i < 4; i++) this.hedgehog(b, X + r.range(12, 84), r.range(-40, -5), r.range(0, 3));
      this.teeth(b, X + 24, -17 - (Z % 3) * 4, 5); for (let i = 0; i < 6; i++) this.tree(b, X + r.range(2, 88), r.range(-60, -47), r);
      this.wire(b, X + 34, -14, X + 35, -3); this.wire(b, X + 68, -33, X + 67, -19);
      const g = b.build(mats); scene.add(g); await step();
      // Заграждение в конце рубежа
      const bb = new Batch(), bx = X + ZLEN, tag = 'bar' + Z; for (let i = 0; i < 14; i++) this.hedgehog(bb, bx + (i % 2) * .8, -47 + i * 3.8, i * .7, tag).ghost = false; this.wire(bb, bx - 1.4, -48, bx - 1.4, 6); this.wire(bb, bx + 2.2, -48, bx + 2.2, 6);
      const w = this.col(bx, 5, -20, .5, 12, 32, 0, 'sand', tag); w.ghost = true; const bg = bb.build(mats); scene.add(bg); this.barriers.push({ g: bg, tag, x: bx });
    }
    this.pier(r); await step(); this.farShore(r); await step(); this.seaThings(r); this.grass(r); await step(); this.horizon(); this.rocks(r);
  }
  open(Z) { const b = this.barriers[Z]; if (!b || !b.g.visible) return null; b.g.visible = false; for (const c of this.cols) if (c.tag === b.tag) c.on = false; return b.x; }
  pier(r) {
    const b = new Batch(), x = PIER;
    for (let i = 0; i < 62; i++) b.add('wood', rbox(4.1 + r.range(-.12, .12), .07, .25, .012), i % 3 ? 0x8f7458 : 0x7c6349, M([x + r.range(-.05, .05), .6 + r.range(-.01, .01), -6.9 + i * .275], [0, r.range(-.015, .015), 0]), null, .6);
    for (const s of [-1.5, 1.5]) b.add('wood', rbox(.16, .22, 17, .02), 0x5f4a36, M([x + s, .45, 1.5])); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { b.add('wood', cyl(.13, 3.6, 12), 0x55432f, M([x + 2.05 * s, .1 + (i % 2) * .15, -6 + i * 3.1], [.02, 0, .02 * s])); b.add('gear', new THREE.TorusGeometry(.15, .025, 6, 16), 0x9a8a66, M([x + 2.05 * s, .85, -6 + i * 3.1], [1.57, 0, 0])); }
    this.bags(b, x + 6.5, -9, 0, 4.2, 3); this.bags(b, x + 5, -21, .25, 4.2, 5); this.bags(b, x + 15, -15, 0, 3.4, 8); this.crates(b, x - 6, -13, .4); this.crates(b, x + 2, -17, 1.2);
    for (const [px, pz] of [[32, -6], [33, -20], [31, -35], [41, -13], [42, -28], [40, -3], [43, -40]]) { this.bags(b, x + px, pz, 0, 2.7, px); this.covers[ZONES].push({ p: V(x + px + .85, 0, pz), u: null }); }
    this.bunker(b, x + 50, -35, 0); this.tank(b, x + 24, -29, 3.4); this.craft(b, x - 17, -1.5, -1.6, .06); b.add('wood', cyl(.06, 7.6, 10), 0xc9c2b4, M([x - 2.7, 4, -7.4])); this.scene.add(b.build(this.mats));
    // Флаг с волнами
    const fg = prep(new THREE.PlaneGeometry(2.6, 1.5, 26, 10), 0xa81c14, 1, true); this.flag = new THREE.Mesh(fg, this.mats.flag); this.flag.position.set(x - 2.7, 6.95, -7.4); this.flag.castShadow = true; this.flag.userData.p = fg.attributes.position.array.slice(); this.scene.add(this.flag);
  }
  farShore(r) {
    const b = new Batch();
    for (let i = 0; i < 9; i++) { const x = PIER - 116 + i * 29, z = FAR + 44 + r.range(-4, 4), y = ground(x, z); this.bunker(b, x, z, Math.PI / 2, 1.9); b.add('steel', cyl(.28, 9, 14), C.steel, M([x, y + 4.2, z - 7.5], [-1.45, 0, 0])); this.guns.push(V(x, y + 5, z - 12)); }
    for (let i = 0; i < 34; i++) this.hedgehog(b, PIER - 112 + i * 7, FAR + r.range(-6, 9), i); for (let i = 0; i < 26; i++) this.tree(b, PIER + r.range(-170, 170), FAR + r.range(62, 110), r);
    this.craft(b, PIER + 38, FAR + 1, 1.5, .1); this.craft(b, PIER - 47, FAR + 2, 1.7, -.1); this.scene.add(b.build(this.mats, { cast: false }));
    for (let i = 0; i < 4; i++) this.fires.push({ p: V(PIER - 100 + i * 66, ground(PIER - 100 + i * 66, FAR + 60) + 1, FAR + 60), k: 2.6, f: 1 });
  }
  seaThings(r) {
    const mk = kind => {
      const b = new Batch();
      if (kind === 'mine') { b.add('metal', new THREE.SphereGeometry(.78, 26, 18), 0x4a4440, M([0, .12, 0]), null, .8); b.add('metal', new THREE.TorusGeometry(.785, .035, 6, 28), 0x3a3430, M([0, .12, 0], [1.57, 0, 0])); for (let i = 0; i < 11; i++) { const a = i * 2.4, e = i < 6 ? .35 : i < 10 ? 1 : 1.5, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), g = cyl(.05, .28, 8, .035); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)); b.add('paint', g, 0xa8231a, M(d.multiplyScalar(.88).add(V(0, .12, 0)).toArray())); } }
      else if (kind === 'kit') { b.add('wood', rbox(1.7, .75, 1.3, .04), 0xb09a78, M([0, .3, 0]), null, .8); for (const s of [-.6, .6]) b.add('paint', rbox(.12, .8, 1.36, .02), 0x4d5a38, M([s, .3, 0])); b.add('paint', rbox(.7, .02, .2, .004), 0xc2211a, M([0, .69, 0])); b.add('paint', rbox(.2, .021, .7, .004), 0xc2211a, M([0, .69, 0])); for (const s of [-1, 1]) b.add('paint', cyl(.26, 1.9, 14), 0xd08a28, M([0, .02, .85 * s], [0, 0, 1.57])); b.add('steel', cyl(.025, 2.4, 8), 0xcccccc, M([.6, 1.7, 0])); b.add('paint', rbox(.8, .5, .02, .004), 0x3fae4a, M([1, 2.6, 0])); }
      return b.build(this.mats);
    };
    const free = (x, z, g) => this.sea.every(o => Math.hypot(o.x - x, o.z - z) > g + o.r);
    const place = (kind, n, rad, gap) => { for (let i = 0; i < n; i++) { let x, z, k = 0; do { x = PIER + r.range(-76, 76); z = lerp(140, FAR - 95, (i + r()) / n); } while (!free(x, z, gap) && k++ < 30); let g; if (kind === 'wreck') { const b = new Batch(), yaw = r.range(0, 6.28), B = M([0, -1.1, 0], [.35, yaw, .3]);
      b.add('metal', extrude([[-9, 0], [-9.4, 3.6], [5, 3.4], [9.4, 4.6], [7, 0]], 4.4, .2), 0x6f5a4d, null, B, .3); b.add('metal', rbox(3.6, 3, 3, .12), 0x5c4c42, M([-3.4, 5, 0]), B, .4); b.add('metal', rbox(2.4, 1.2, 2.6, .1), 0x4a3f38, M([-3.6, 7, 0]), B, .4); b.add('metal', cyl(.6, 2.6, 18), 0x4a3f38, M([-6.4, 4.8, 0]), B); b.add('metal', cyl(.1, 7, 8), 0x3b3430, M([-2.4, 9.6, 0]), B); b.add('metal', rbox(.1, .1, 3.4, .02), 0x3b3430, M([-2.4, 11, 0]), B); for (let q = 0; q < 9; q++) for (const s of [-1, 1]) b.add('metal', cyl(.03, 1, 5), 0x3b3430, M([-.5 + q, 4 + q * .08, 2 * s]), B);
      g = b.build(this.mats); this.fires.push({ p: V(x, 5, z), k: 2, f: 1, sea: true }); } else { this['_' + kind] ||= mk(kind); g = this['_' + kind].clone(); } g.position.set(x, 0, z); this.scene.add(g); this.sea.push({ kind, x, z, r: rad, g, on: true }); } };
    place('wreck', 9, 6.4, 16); place('kit', 5, 3.2, 9); place('mine', 46, 2.6, 7);
  }
  grass(r) {
    // Осока на дюнах
    const g = new THREE.BufferGeometry(), P = [], N = [], K = [], n = this.low ? 5 : 8; for (let i = 0; i < n; i++) { const a = i * 2.4, l = .5 + (i * 37 % 10) / 18, w = .016, dx = Math.cos(a), dz = Math.sin(a), q = t => [dx * t * t * l * .55 + dx * .05, t * l, dz * t * t * l * .55 + dz * .05], s = [-dz * w, 0, dx * w]; const a0 = q(0), a1 = q(.55), a2 = q(1); const v = (p, k, c) => { P.push(p[0] + s[0] * k, p[1], p[2] + s[2] * k); N.push(dx * .3, 1, dz * .3); K.push(...c); }; const c0 = [.12, .1, .035], c1 = [.3, .27, .09], c2 = [.52, .43, .19]; v(a0, -1, c0); v(a0, 1, c0); v(a1, .8, c1); v(a0, -1, c0); v(a1, .8, c1); v(a1, -.8, c1); v(a1, -.8, c1); v(a1, .8, c1); v(a2, 0, c2); }
    for (const [k, a] of [['position', P], ['normal', N], ['color', K]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85 }); this.gu = { value: 0 };
    m.onBeforeCompile = s => { s.uniforms.gt = this.gu; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float gt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat gx=instanceMatrix[3].x,gz=instanceMatrix[3].z;float gb=sin(gt*1.7+gx*.35+gz*.2)*.12+sin(gt*4.1+gx*1.3)*.04+.1;transformed.x+=gb*position.y*position.y;transformed.z-=gb*.7*position.y*position.y;'); };
    const cnt = this.low ? 14000 : 46000, chunk = 30, by = {}, o = new THREE.Object3D();
    for (let i = 0; i < cnt; i++) { const x = r.range(-60, PIER + 90), z = -r.range(20, 76), y = ground(x, z), k = fbm(x * .09, z * .09, 3, undefined, 31); if (k + (y - 3) * .06 < .52) continue; const nn = groundN(x, z, 1); if (nn.y < .72) continue; o.position.set(x, y - .04, z); o.rotation.set(0, r.range(0, 6.28), 0); o.scale.setScalar(r.range(.5, 1.15)); o.updateMatrix(); (by[Math.floor(x / chunk)] ||= []).push(o.matrix.clone()); }
    for (const k in by) { const im = new THREE.InstancedMesh(g, m, by[k].length); by[k].forEach((q, i) => im.setMatrixAt(i, q)); im.receiveShadow = true; im.computeBoundingSphere(); this.scene.add(im); (this.tufts ||= []).push(im); }
  }
  rocks(r) {
    const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), n = .72 + fbm(v.x * 1.4 + 5, v.y * 1.4 + v.z * 1.7 + 5, 4) * .6; v.multiplyScalar(n); p.setXYZ(i, v.x, v.y * .7, v.z); } g.computeVertexNormals(); const gg = prep(g, 0x8f877a, .8);
    const n = 420, im = new THREE.InstancedMesh(gg, this.mats.rock, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const big = i < 60, x = r.range(-50, PIER + 80), z = big ? -r.range(47, 70) : r.range(-44, 7), s = big ? r.range(.8, 2.6) : r.range(.05, .22); o.position.set(x, ground(x, z) - s * .15, z); o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.set(s, s * r.range(.7, 1.1), s * r.range(.8, 1.3)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im);
  }
  horizon() {
    // Корабли на горизонте
    const m = new THREE.MeshBasicMaterial({ color: 0x23272c }); this.ships = [];
    for (const [x, z, s] of [[-180, 760, 1], [150, 980, 1.3], [820, 900, 1.1], [1080, 620, .9], [-420, 520, .8]]) { const g = new THREE.Group(), a = (w, h, d, px, py) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(px, py, 0); g.add(q); }; const hull = new THREE.Mesh(extrude([[-60, 0], [-64, 8], [40, 8], [68, 12], [56, 0]], 14, .5), m); g.add(hull); a(30, 9, 10, -8, 12); a(14, 9, 8, -2, 20); a(6, 12, 6, -18, 19); a(1, 26, 1, 0, 32); a(12, 4, 8, 28, 11); a(16, 1.4, 1.4, 40, 12); a(12, 4, 8, -40, 10); g.position.set(x, -1, z); g.scale.setScalar(s); g.rotation.y = rng(x + 999)() * .8 - .4; this.scene.add(g); this.ships.push(g); }
  }
  resetSea() { for (const o of this.sea) { o.on = true; o.g.visible = true; } }
  tick(t, dt, cam, fx) {
    if (this.gu) this.gu.value = t; for (const g of this.tufts) g.visible = Math.abs(g.boundingSphere.center.x - cam.x) < (this.low ? 75 : 125) && cam.z < 60;
    const f = this.flag; if (f) { const a = f.geometry.attributes.position, p = f.userData.p; for (let i = 0; i < a.count; i++) { const x = p[i * 3] + 1.3, k = x / 2.6; a.setXYZ(i, x * .97, p[i * 3 + 1] - k * k * .25 + Math.sin(x * 3 - t * 6) * .05 * k, Math.sin(x * 2.6 - t * 7 + p[i * 3 + 1]) * .2 * k); } a.needsUpdate = true; f.geometry.computeVertexNormals(); f.rotation.y = .75; }
    for (const o of this.sea) if (o.on && o.kind !== 'wreck' && Math.abs(o.z - cam.z) < 400) { o.g.position.y = wave(o.x, o.z, t); o.g.rotation.set(Math.sin(t + o.x) * .1, o.x, Math.cos(t * .8 + o.z) * .1); }
    this.ft = (this.ft || 0) - dt; if (this.ft < 0) { this.ft = .16; this.fi = (this.fi || 0) + 1; this.fires.forEach((q, i) => { const d = q.p.distanceTo(cam); if (d < 260 * q.k) { if ((this.fi + i) % 3 === 0) fx.smoke(q.p, q.k * .9); if (d < 130 * q.k && (this.fi + i) % 2) fx.flame(q.p, q.k); } }); }
  }
}
