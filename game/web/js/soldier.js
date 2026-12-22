// Солдат: одна скелетная модель, поза считается обратной кинематикой
import * as THREE from 'three';
import { V, clamp, lerp, rand, smooth } from './util.js';
import { mergeGeometries, prep, M, rbox, lathe, cyl } from './geo.js';

// Порядок костей
const B = { hips: 0, chest: 1, head: 2, uaL: 3, faL: 4, uaR: 5, faR: 6, thL: 7, shL: 8, ftL: 9, thR: 10, shR: 11, ftR: 12 };
const NB = 13;
const REST = {
  hips: V(0, .98, 0), chest: V(0, 1.12, 0), neck: V(.0, 1.5, 0), head: V(.02, 1.55, 0),
  sh: s => V(0, 1.43, .185 * s), el: s => V(0, 1.15, .21 * s), wr: s => V(0, .89, .21 * s),
  hp: s => V(0, .93, .095 * s), kn: s => V(.01, .5, .1 * s), an: s => V(0, .09, .1 * s)
};
const UA = .282, FA = .26, TH = .43, SH = .41;

function skin(g, f) {
  const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), v = V();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i); const [a, b, w] = f(v); si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
}
// Рукав или штанина: труба по точкам с радиусами
function tube(a, b, rad, seg = 12, flat = 1) {
  const L = a.distanceTo(b), pts = []; const n = (rad.length - 1) * 3;
  for (let i = 0; i <= n; i++) { const t = i / n, k = t * (rad.length - 1), j = Math.min(Math.floor(k), rad.length - 2), f = k - j; const wr = Math.sin(t * 34) * .0035; pts.push([lerp(rad[j], rad[j + 1], f * f * (3 - 2 * f)) + wr, -t * L]); }
  pts.unshift([.001, 0]); pts.push([.001, -L]);
  const g = lathe(pts.reverse(), seg); g.scale(1, 1, flat);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), b.clone().sub(a).normalize()); g.applyQuaternion(q); g.translate(a.x, a.y, a.z); return g;
}

function buildGeo(pal) {
  const cloth = [], gear = [];
  const put = (arr, g, c, f) => arr.push(skin(prep(g, c, 2.2), f));
  const one = b => () => [b, b, 0];
  const at = (g, p, r, s) => { g.applyMatrix4(M(p, r, s)); return g; };
  const J = (s, t) => s === 1 ? B[t + 'R'] : B[t + 'L'];

  // Торс: гимнастёрка и полы куртки
  const torso = lathe([[.001, .80], [.17, .80], [.178, .84], [.168, .93], [.155, 1.02], [.162, 1.12], [.18, 1.24], [.186, 1.34], [.168, 1.42], [.115, 1.475], [.062, 1.50], [.055, 1.54], [.001, 1.54]], 24);
  { const p = torso.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * lerp(.74, .68, smooth(1, 1.4, y)) + (y > 1.1 ? .012 : 0)); p.setZ(i, p.getZ(i) * lerp(1, 1.12, smooth(1, 1.38, y))); } torso.computeVertexNormals(); }
  put(cloth, torso, pal.cloth, v => [B.hips, B.chest, smooth(.95, 1.2, v.y)]);
  for (const s of [-1, 1]) {
    const sh = REST.sh(s), el = REST.el(s), wr = REST.wr(s), hp = REST.hp(s), kn = REST.kn(s), an = REST.an(s);
    put(cloth, at(new THREE.SphereGeometry(.074, 14, 10), [0, 1.42, .172 * s], [0, 0, 0], [1, 1, 1.05]), pal.cloth, v => [B.chest, J(s, 'ua'), .6]);
    put(cloth, tube(sh, el, [.068, .064, .056, .054]), pal.cloth, v => { const t = (sh.y - v.y) / UA; return t < .3 ? [J(s, 'ua'), B.chest, .4 * (1 - t / .3)] : [J(s, 'ua'), J(s, 'fa'), smooth(.78, 1.05, t) * .5]; });
    put(cloth, at(new THREE.SphereGeometry(.053, 12, 8), [el.x, el.y, el.z]), pal.cloth, () => [J(s, 'ua'), J(s, 'fa'), .5]);
    put(cloth, tube(el, wr, [.053, .052, .045, .04]), pal.cloth, v => { const t = (el.y - v.y) / FA; return [J(s, 'fa'), J(s, 'ua'), (1 - smooth(-.05, .2, t)) * .5]; });
    // Перчатка: ладонь, сжатые пальцы, большой палец
    put(gear, at(rbox(.045, .085, .08, .016), [.0, wr.y - .045, wr.z]), pal.glove, one(J(s, 'fa')));
    for (let i = 0; i < 4; i++) { put(gear, at(new THREE.CapsuleGeometry(.0125, .035, 2, 6), [.022, wr.y - .083, wr.z - .032 + i * .021], [0, 0, 1.1]), pal.glove, one(J(s, 'fa'))); }
    put(gear, at(new THREE.CapsuleGeometry(.014, .035, 2, 6), [.03, wr.y - .045, wr.z - .035 * s], [0, 0, .5]), pal.glove, one(J(s, 'fa')));
    put(cloth, tube(V(0, .955, .088 * s), kn, [.108, .1, .085, .072], 14), pal.pants, v => { const t = (hp.y - v.y) / TH; return t < .3 ? [J(s, 'th'), B.hips, .6 * (1 - Math.max(t, 0) / .3)] : [J(s, 'th'), J(s, 'sh'), smooth(.78, 1.04, t) * .5]; });
    put(cloth, at(new THREE.SphereGeometry(.071, 12, 8), [kn.x, kn.y, kn.z]), pal.pants, () => [J(s, 'th'), J(s, 'sh'), .5]);
    put(cloth, tube(kn, V(an.x, .24, an.z), [.07, .072, .06, .058], 12), pal.pants, v => { const t = (kn.y - v.y) / SH; return [J(s, 'sh'), J(s, 'th'), (1 - smooth(-.05, .2, t)) * .5]; });
    // Наколенник, сапог
    put(gear, at(new THREE.SphereGeometry(.06, 10, 8), [kn.x + .035, kn.y, kn.z], [0, 0, 0], [.8, 1.15, 1]), pal.leather, () => [J(s, 'th'), J(s, 'sh'), .5]);
    put(gear, tube(V(an.x, .33, an.z), V(an.x, .06, an.z), [.066, .061, .05, .054], 12), pal.boot, v => [J(s, 'sh'), J(s, 'ft'), smooth(.14, .05, v.y)]);
    { const f = rbox(.27, .085, .095, .03); put(gear, at(f, [.055, .045, an.z]), pal.boot, one(J(s, 'ft'))); put(gear, at(rbox(.285, .025, .102, .008), [.055, .012, an.z]), pal.dark, one(J(s, 'ft'))); }
  }
  { const c = lathe([[.185, .7], [.19, .705], [.172, .86], [.158, .98]].reverse(), 26); c.scale(.8, 1, 1); put(cloth, c, pal.cloth, v => [B.hips, v.z > 0 ? B.thR : B.thL, smooth(.9, .7, v.y) * .55 * Math.min(1, Math.abs(v.z) * 9)]); const k = lathe([[.105, 1.462], [.088, 1.5], [.083, 1.54], [.074, 1.535]].reverse(), 20); put(cloth, k, pal.pants, one(B.chest)); }
  for (const s of [-1, 1]) put(cloth, at(rbox(.02, .1, .1, .008), [.128, 1.31, .075 * s], [0, -.25 * s, .06]), pal.pants, one(B.chest));
  // Ремень, лямки, подсумки, ранец, фляга, противогазная сумка
  { const b = lathe([[.172, .975], [.18, .98], [.18, 1.02], [.172, 1.025]], 24); b.scale(.76, 1, 1); put(gear, b, pal.leather, one(B.hips)); }
  put(gear, at(rbox(.02, .045, .06, .006), [.137, 1, 0]), 0x8a8478, one(B.hips));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) put(gear, at(rbox(.045, .085, .052, .01), [.128 - Math.abs(i * .024), .985, (.05 + i * .053) * s], [0, -.35 * i * s, 0]), pal.leather, one(B.hips));
    put(gear, at(rbox(.012, .44, .034, .004), [.133, 1.2, .085 * s], [.05 * s, 0, .07]), pal.leather, v => [B.hips, B.chest, smooth(.95, 1.2, v.y)]);
  }
  put(gear, at(rbox(.13, .3, .28, .035), [-.18, 1.27, 0]), pal.pack, one(B.chest));
  put(gear, at(cyl(.052, .32, 12), [-.18, 1.455, 0], [Math.PI / 2, 0, 0]), pal.roll, one(B.chest));
  put(gear, at(cyl(.045, .15, 12), [-.1, .93, .15], [.1, 0, 0]), pal.dark, one(B.hips));
  put(gear, at(rbox(.09, .16, .06, .02), [-.06, .9, -.175]), pal.pack, one(B.hips));

  // Голова: лицо или противогаз, каска с полями
  const hp = B.head, H = REST.head;
  put(gear, at(new THREE.SphereGeometry(.098, 18, 14), [H.x + .005, H.y + .115, 0], [0, 0, 0], [1.02, 1.18, .86]), pal.mask ? pal.rubber : pal.skin, one(hp));
  put(gear, at(new THREE.SphereGeometry(.07, 14, 10), [H.x + .035, H.y + .045, 0], [0, 0, 0], [1, .8, .88]), pal.mask ? pal.rubber : pal.skin, one(hp));
  put(cloth, tube(V(-.005, 1.6, 0), V(0, 1.47, 0), [.075, .072, .085], 12), pal.scarf, v => [B.chest, hp, smooth(1.5, 1.6, v.y)]);
  if (pal.mask) {
    for (const s of [-1, 1]) { put(gear, at(cyl(.032, .03, 16), [H.x + .088, H.y + .125, .037 * s], [0, 0, -Math.PI / 2 + .12]), pal.dark, one(hp)); put(gear, at(cyl(.026, .034, 16), [H.x + .089, H.y + .125, .037 * s], [0, 0, -Math.PI / 2 + .12]), 0x9fb0a8, one(hp)); }
    put(gear, at(cyl(.036, .07, 16), [H.x + .115, H.y + .035, 0], [0, 0, -Math.PI / 2 - .35]), pal.can, one(hp));
    put(gear, at(cyl(.04, .014, 16), [H.x + .14, H.y + .026, 0], [0, 0, -Math.PI / 2 - .35]), pal.dark, one(hp));
  } else {
    put(gear, at(rbox(.03, .045, .024, .008), [H.x + .105, H.y + .1, 0], [0, 0, .25]), pal.skin, one(hp));
    for (const s of [-1, 1]) { put(gear, at(new THREE.SphereGeometry(.013, 8, 6), [H.x + .09, H.y + .128, .034 * s]), 0xd8d4cc, one(hp)); put(gear, at(rbox(.02, .012, .04, .004), [H.x + .096, H.y + .15, .034 * s]), 0x3a2618, one(hp)); }
    put(gear, at(rbox(.014, .008, .045, .003), [H.x + .102, H.y + .055, 0]), 0x7a4436, one(hp));
  }
  { const h = lathe([[.148, .098], [.15, .103], [.128, .122], [.124, .15], [.119, .185], [.098, .222], [.06, .243], [.001, .25]].map(p => [p[0], p[1]]).reverse().reverse(), 28);
    const p = h.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = 1 - smooth(.1, .15, y); p.setX(i, x * 1.09 + (x > 0 ? .012 * r : -.012 * r)); p.setY(i, y - (Math.abs(p.getZ(i)) * .16 + (x < 0 ? -x * .22 : 0)) * r); }
    h.computeVertexNormals(); put(gear, at(h, [H.x, H.y + .005, 0], [0, 0, -.04]), pal.helmet, one(hp));
    const inn = lathe([[.146, .1], [.12, .11], [.11, .19], [.001, .235]], 20); inn.scale(1.07, 1, 1); inn.index && inn.setIndex([...inn.index.array].reverse()); put(gear, at(inn, [H.x, H.y, 0]), pal.dark, one(hp)); }
  put(gear, at(rbox(.012, .13, .014, .004), [H.x + .02, H.y + .05, .088]), pal.leather, one(hp)); put(gear, at(rbox(.012, .13, .014, .004), [H.x + .02, H.y + .05, -.088]), pal.leather, one(hp));

  const a = mergeGeometries(cloth), b = mergeGeometries(gear), g = mergeGeometries([a, b], true); g.boundingSphere = new THREE.Sphere(V(0, .9, 0), 2.4); return g;
}

export const PALS = {
  enemy: { mask: true, cloth: 0xa3aa9c, pants: 0x8b8f86, leather: 0x4a3323, boot: 0x2a211b, dark: 0x17171a, glove: 0x3a2d22, pack: 0x6e6a52, roll: 0x5b5a49, helmet: 0x4c5148, rubber: 0x34342f, can: 0x5d6455, scarf: 0x6e6f63, skin: 0xb98663 },
  assault: { mask: true, cloth: 0x76706a, pants: 0x55524f, leather: 0x33241a, boot: 0x1e1916, dark: 0x121214, glove: 0x241c17, pack: 0x3f3a30, roll: 0x3a372f, helmet: 0x2c2d2c, rubber: 0x232321, can: 0x7a3226, scarf: 0x702c22, skin: 0xb98663 },
  ally: { mask: false, cloth: 0xc2b58c, pants: 0xa79c78, leather: 0x6b5a3a, boot: 0x4a3323, dark: 0x1c1b1a, glove: 0x7a5a3c, pack: 0x7c7346, roll: 0x6d6a45, helmet: 0x59602f, rubber: 0x444, can: 0x555, scarf: 0x8d8052, skin: 0xb98663 }
};
const geos = {};
const X = V(1, 0, 0), Yn = V(0, -1, 0);
const basis = (d, pole) => { const y = d.clone().negate().normalize(), z = pole.clone().cross(y).normalize(), x = y.clone().cross(z); return new THREE.Matrix4().makeBasis(x, y, z); };
const segQ = (from, to, pole) => new THREE.Quaternion().setFromRotationMatrix(basis(to.clone().sub(from), pole));

// Точка локтя или колена
function joint(a, c, l1, l2, pole) {
  const d = c.clone().sub(a); let L = d.length(); const mx = (l1 + l2) * .998; if (L > mx) { d.multiplyScalar(mx / L); L = mx; c.copy(a).add(d); }
  const u = d.clone().divideScalar(L || 1), k = (l1 * l1 - l2 * l2 + L * L) / (2 * L || 1), h = Math.sqrt(Math.max(l1 * l1 - k * k, 0));
  const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return a.clone().addScaledVector(u, k).addScaledVector(p, h);
}

export class Soldier {
  constructor(kind, mats, rifle) {
    const pal = PALS[kind]; geos[kind] ||= buildGeo(pal);
    this.root = new THREE.Group(); this.bones = [];
    const org = [REST.hips, REST.chest, REST.head, REST.sh(-1), REST.el(-1), REST.sh(1), REST.el(1), REST.hp(-1), REST.kn(-1), REST.an(-1), REST.hp(1), REST.kn(1), REST.an(1)];
    // Исходные повороты совпадают с тем, как segQ видит модель в позе «руки вниз»
    const dir = [null, null, null, [REST.sh(-1), REST.el(-1), X], [REST.el(-1), REST.wr(-1), X], [REST.sh(1), REST.el(1), X], [REST.el(1), REST.wr(1), X], [REST.hp(-1), REST.kn(-1), X], [REST.kn(-1), REST.an(-1), X], null, [REST.hp(1), REST.kn(1), X], [REST.kn(1), REST.an(1), X], null];
    for (let i = 0; i < NB; i++) { const b = new THREE.Bone(); b.position.copy(org[i]); if (dir[i]) b.quaternion.copy(segQ(...dir[i])); this.bones.push(b); this.root.add(b); }
    this.mesh = new THREE.SkinnedMesh(geos[kind], [mats.camo, mats.gear]); this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.root.add(this.mesh); this.root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones));
    this.rifle = rifle; if (rifle) this.root.add(rifle);
    this.phase = rand(6.28); this.breath = rand(6.28); this.s = { crouch: 0, aim: 1, move: 0, fwd: 1, side: 0, pitch: 0, kick: 0, dead: 0 };
    this.deadDir = 0; this.fall = rand(-.5, .5); this.head = V(); this.chest = V(); this.muzzle = V();
  }
  // Поза на текущий кадр. Все расчёты в системе координат солдата: x вперёд, z вправо
  pose(dt, custom) {
    const s = this.s, b = this.bones, D = smooth(0, 1, s.dead), run = s.move;
    this.phase += dt * (2.2 + run * 7.2) * (run > .04 ? 1 : 0); this.breath += dt * 1.7;
    const ph = this.phase, bob = Math.abs(Math.sin(ph)) * .055 * run, br = Math.sin(this.breath) * .006;
    const hipY = lerp(.94 - s.crouch * .46 + bob - run * .035, .16, D), lean = lerp(run * .24 * s.fwd + s.crouch * .22 + (s.aim * .08), 0, D);
    const hips = V(-s.crouch * .1 - D * .25, hipY, 0);
    const twist = lerp(s.aim * .45, .2, D) + Math.sin(ph) * .12 * run * (1 - s.aim * .7);
    const e = (x, y, z, o = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
    // Падение: всё тело поворачивается на спину
    const back = D * 1.5, qF = e(this.fall * D * .5, 0, back);
    const hq = qF.clone().multiply(e(0, -twist * .35, -lean * .5));
    b[0].position.copy(hips); b[0].quaternion.copy(hq);
    const cq = qF.clone().multiply(e(-s.side * run * .08, -twist, -lean - s.pitch * -.35 * s.aim)), cp = hips.clone().add(V(0, .14, 0).applyQuaternion(hq));
    b[1].position.copy(cp); b[1].quaternion.copy(cq);
    const inChest = v => v.sub(REST.chest).applyQuaternion(cq).add(cp);
    const neck = inChest(REST.head.clone()).add(V(0, br, 0));
    b[2].position.copy(neck); b[2].quaternion.copy(D > .01 ? qF.clone().multiply(e(this.fall, this.fall * 1.4, .15)) : e(.1 * s.aim, 0, s.pitch - .1 * s.aim));

    // Оружие
    const g = this.rifle, gq = new THREE.Quaternion(); let hR, hL;
    if (custom) { hR = custom.R.clone(); hL = custom.L.clone(); }
    else {
      const aimP = V(.2 - s.kick * .05, 0, .085).add(inChest(V(0, 1.415, .02))), carry = inChest(V(.24, 1.17, .06));
      const gp = carry.lerp(aimP, s.aim); gq.copy(e(0, lerp(.75, 0, s.aim), lerp(-.35, s.pitch + s.kick * .06, s.aim)));
      if (D > 0) { gp.lerp(V(.35 + this.fall * .4, .07, .55), D); gq.slerp(e(1.5, .6 + this.fall, 0), D); }
      if (g) { g.position.copy(gp); g.quaternion.copy(gq); }
      hR = V(-.07, -.055, 0).applyQuaternion(gq).add(gp); hL = V(.27, -.02, 0).applyQuaternion(gq).add(gp);
      if (D > 0) { hR.lerp(inChest(V(.12, 1.2, .62)), D); hL.lerp(inChest(V(.05, 1.62, -.5)), D); }
    }
    for (const [i, k, h] of [[3, -1, hL], [5, 1, hR]]) {
      const sh = inChest(REST.sh(k)), pole = (D > .5 ? V(0, .3, k) : V(-.25, -1, k * .55)).applyQuaternion(custom ? cq : new THREE.Quaternion()), el = joint(sh, h, UA, FA, pole);
      const pl = D > .5 ? V(0, 1, 0) : X.clone().lerp(V(0, 1, 0), .8).normalize();
      b[i].position.copy(sh); b[i].quaternion.copy(segQ(sh, el, pl)); b[i + 1].position.copy(el); b[i + 1].quaternion.copy(segQ(el, h, pl));
    }
    // Ноги: цикл шага либо стойка
    for (const [i, k] of [[7, -1], [10, 1]]) {
      const p = ph + (k > 0 ? Math.PI : 0), hp = V(0, -.05, .095 * k).applyQuaternion(hq).add(hips), sw = Math.sin(p), up = Math.max(0, Math.cos(p));
      const st = V(k < 0 ? .17 + s.crouch * .1 : -.13 - s.crouch * .16, .09 + (k > 0 ? s.crouch * .06 : 0), (.13 + s.aim * .02) * k);
      const go = V(sw * .4 * run * s.fwd, .09 + up * (.12 + .2 * run), .085 * k + sw * .3 * run * s.side), an = st.lerp(go, clamp(run * 2.4, 0, 1));
      if (D > 0) an.lerp(V(.62 + this.fall * .1 * k, .07, .16 * k + this.fall * .1), D);
      if (custom?.feet) an.copy(custom.feet[k < 0 ? 0 : 1]);
      const kn = joint(hp, an, TH, SH, D > .5 ? V(.1, 1, .4 * k) : V(1, .15, .16 * k)), pl = D > .5 ? V(0, 1, 0) : V(1, .25, 0).normalize();
      b[i].position.copy(hp); b[i].quaternion.copy(segQ(hp, kn, pl)); b[i + 1].position.copy(kn); b[i + 1].quaternion.copy(segQ(kn, an, pl));
      b[i + 2].position.copy(an); b[i + 2].quaternion.copy(e(0, -.12 * k, D > 0 ? D * 1.2 : -Math.max(0, -sw) * .7 * run - (k > 0 ? s.crouch * .8 : 0)));
    }
    s.kick = Math.max(0, s.kick - dt * 9);
    this.root.updateMatrixWorld(true);
    this.head.copy(V(.01, .11, 0)).applyMatrix4(b[2].matrixWorld); this.chest.copy(V(0, .17, 0)).applyMatrix4(b[1].matrixWorld);
    if (g) this.muzzle.set(.62, .012, 0).applyMatrix4(g.matrixWorld);
  }
}
