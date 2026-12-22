// Винтовка: общая модель и вид от первого лица с руками
import * as THREE from 'three';
import { V, lerp, damp, smooth, clamp } from './util.js';
import { Batch, M, rbox, extrude, cyl, prep, mergeGeometries } from './geo.js';

const STEEL = 0x3c3d40, DARK = 0x1d1e20, WOOD = 0xa9835a;
// Ствол смотрит по +x, рукоять в нуле
function parts(b, fine) {
  const n = fine ? 20 : 8, R = Math.PI / 2;
  // Ствольная коробка: штампованный профиль
  b.add('steel', extrude([[-.13, .03], [-.125, .052], [-.05, .062], [.15, .062], [.17, .05], [.17, .005], [.03, .0], [-.06, .004], [-.13, .01]], .04, .004), STEEL, null, null, 6);
  b.add('steel', rbox(.13, .012, .03, .003), DARK, M([.05, .066, 0]), null, 6);
  // Приклад и рукоять
  b.add('wood', extrude([[-.125, .04], [-.2, .035], [-.36, .02], [-.375, -.075], [-.36, -.095], [-.24, -.03], [-.17, -.002], [-.125, .005]], .038, .008), WOOD, null, null, 3);
  b.add('steel', extrude([[-.36, .024], [-.372, .024], [-.388, -.078], [-.374, -.1]], .04, .003), DARK);
  b.add('wood', extrude([[-.07, .006], [-.03, .004], [-.045, -.05], [-.063, -.092], [-.1, -.088], [-.09, -.045]], .034, .007), WOOD, null, null, 3);
  // Скоба и спуск
  b.add('steel', new THREE.TorusGeometry(.027, .0035, 6, n, Math.PI), STEEL, M([0, -.002, 0], [0, 0, Math.PI]));
  b.add('steel', rbox(.006, .024, .007, .002), DARK, M([-.004, -.012, 0], [0, 0, .25]));
  // Цевьё с накладками
  b.add('wood', extrude([[.17, .045], [.185, .054], [.36, .05], [.375, .035], [.365, .004], [.19, -.004], [.17, .004]], .046, .011), WOOD, null, null, 3);
  if (fine) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.add('steel', rbox(.02, .006, .003, .001), 0x0c0c0d, M([.215 + i * .032, .034, .0225 * s]));
  // Ствол, газовая трубка, мушка, дульный тормоз
  b.add('steel', cyl(.0095, .3, n), STEEL, M([.47, .028, 0], [0, 0, R])); b.add('steel', cyl(.007, .12, n), STEEL, M([.43, .05, 0], [0, 0, R]));
  b.add('steel', rbox(.026, .04, .022, .004), DARK, M([.49, .042, 0])); b.add('steel', cyl(.0135, .05, n), DARK, M([.625, .028, 0], [0, 0, R]));
  b.add('steel', rbox(.022, .03, .012, .003), DARK, M([.575, .046, 0])); b.add('steel', cyl(.0018, .024, 8), DARK, M([.575, .07, 0]));
  for (const s of [-1, 1]) b.add('steel', rbox(.014, .026, .0025, .001), DARK, M([.575, .072, .0095 * s], [.25 * s, 0, 0]));
  // Целик
  b.add('steel', rbox(.045, .012, .02, .003), DARK, M([.155, .068, 0], [0, 0, .1]));
  for (const s of [-1, 1]) b.add('steel', rbox(.008, .014, .0055, .001), DARK, M([.14, .078, .0062 * s]));
  // Затвор и окно выброса
  b.add('steel', rbox(.075, .017, .004, .001), 0x6d6f73, M([.055, .042, .0205])); b.add('steel', cyl(.005, .03, 10), 0x55575b, M([.105, .042, .036], [R, 0, 0]));
}
const magPts = [[.075, .004], [.122, .004], [.132, -.055], [.152, -.115], [.176, -.16], [.13, -.178], [.102, -.125], [.083, -.06]];
export function thirdRifle(mats) { const b = new Batch(); parts(b, false); b.add('steel', extrude(magPts, .026, .004), DARK); return b.build(mats); }

function glove(side) {
  // Кисть, обхватывающая предмет вдоль оси x; тыльная сторона наружу по z
  const g = [], add = (geo, m, c) => { geo = prep(geo, c, 5); geo.applyMatrix4(m); g.push(geo); }, L = 0x7d6a52, K = 0x665440;
  add(rbox(.082, .03, .074, .013), M([0, -.034, 0]), L);
  for (let i = 0; i < 4; i++) {
    const x = -.032 + i * .0215, r = i === 3 || i === 0 ? .0088 : .0096;
    add(new THREE.CapsuleGeometry(r, .026, 4, 10), M([x, -.022, .037 * side], [.25 * side, 0, 0]), L);
    add(new THREE.CapsuleGeometry(r * .95, .02, 4, 10), M([x, .006, .031 * side], [-.62 * side, 0, 0]), K);
    add(new THREE.CapsuleGeometry(r * .88, .012, 4, 10), M([x, .021, .017 * side], [-1.25 * side, 0, 0]), L);
  }
  add(new THREE.CapsuleGeometry(.0105, .03, 4, 10), M([.012, -.014, -.036 * side], [-.35 * side, 0, -.5]), L);
  add(new THREE.CapsuleGeometry(.0098, .02, 4, 10), M([.03, .009, -.032 * side], [.5 * side, 0, -.6]), K);
  return g;
}
function arm(side, wrist, elbow, mats) {
  const grp = new THREE.Group(), gl = mergeGeometries(glove(side)); const gm = new THREE.Mesh(gl, mats.leather); grp.add(gm);
  const d = elbow.clone().sub(wrist), L = d.length(), pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pts.push(new THREE.Vector2(lerp(.037, .062, t) + Math.sin(i * 1.9) * .0022 + (t < .06 ? .004 : 0), t * L)); }
  pts.unshift(new THREE.Vector2(.001, 0)); const sl = prep(new THREE.LatheGeometry(pts, 22), 0xb5a982, 2); sl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); sl.translate(wrist.x, wrist.y, wrist.z);
  const cuff = prep(new THREE.CylinderGeometry(.034, .03, .05, 18), 0x4c3520, 4); cuff.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)); cuff.translate(wrist.x, wrist.y, wrist.z);
  grp.add(new THREE.Mesh(sl, mats.camo), new THREE.Mesh(cuff, mats.leather)); return grp;
}

export class ViewGun {
  constructor(mats) {
    this.root = new THREE.Group(); this.gun = new THREE.Group(); this.root.add(this.gun);
    const b = new Batch(); parts(b, true); this.gun.add(b.build(mats));
    const m = new Batch(); m.add('steel', extrude(magPts, .027, .004), 0x2a2b2e, null, null, 6); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.add('steel', rbox(.004, .11, .002, .001), 0x17181a, M([.108 + i * .012, -.085, .0135 * s], [0, 0, .28])); this.mag = m.build(mats); this.gun.add(this.mag);
    this.right = arm(1, V(-.06, -.05, .01), V(-.36, -.25, .13), mats); this.right.position.set(-.068, -.032, 0); this.right.rotation.set(0, 0, -.95); this.gun.add(this.right);
    this.left = arm(-1, V(-.045, -.055, -.02), V(-.38, -.27, -.17), mats); this.left.position.set(.285, .012, 0); this.gun.add(this.left);
    // Рука уже повёрнута вместе с рукоятью, вернём предплечье вниз-назад
    this.right.children[1].rotation.z = this.right.children[2].rotation.z = 0;
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; } });
    this.kick = 0; this.kv = 0; this.bob = 0; this.swayX = 0; this.swayY = 0; this.sprint = 0; this.tilt = 0; this.muzzle = V(); this.port = V(); this.leftHome = this.left.position.clone();
  }
  fire() { this.kv += 1; }
  tick(dt, s) {
    this.kv = Math.max(0, this.kv - dt * 13); this.kick = damp(this.kick, Math.min(this.kv, 1.4), 38, dt);
    this.bob += dt * s.speed * 1.75; this.sprint = damp(this.sprint, s.sprint ? 1 : 0, 9, dt);
    this.swayX = damp(this.swayX, clamp(s.dx * .0035, -.05, .05), 9, dt); this.swayY = damp(this.swayY, clamp(s.dy * .0035, -.05, .05), 9, dt);
    const a = smooth(0, 1, s.aim), bs = (.35 + s.speed * .16) * (1 - a * .88), h = this.sprint, t = performance.now() / 1000;
    const p = V(lerp(.17, .0, a), lerp(-.172, -.0835, a), lerp(-.44, -.3, a));
    p.x += Math.sin(this.bob) * .013 * bs + this.swayX * (1 - a * .7) + Math.sin(t * .9) * .0016 * (1 - a * .7); p.y += -Math.abs(Math.cos(this.bob)) * .016 * bs - this.swayY * .7 * (1 - a * .7) + Math.sin(t * 1.5) * .0018 * (1 - a * .7); p.z += this.kick * .045;
    let rx = this.kick * lerp(.05, .012, a) + this.swayY * 1.2 * (1 - a), ry = lerp(.045, 0, a) + this.swayX * 1.3 * (1 - a), rz = Math.sin(this.bob) * .012 * bs;
    p.x -= h * .05; p.y -= h * .04; ry += h * .75; rx -= h * .28; rz += h * .22;
    // Перезарядка: наклон, магазин вниз, новый вверх, затвор
    const r = s.reload; let md = 0, lh = 0;
    if (r > 0) { const k = 1 - r, tilt = smooth(0, .14, k) * (1 - smooth(.84, 1, k)); rx += tilt * .3; rz -= tilt * .5; p.y -= tilt * .035; p.x -= tilt * .03; md = smooth(.16, .32, k) * (1 - smooth(.46, .62, k)); lh = smooth(.04, .16, k) * (1 - smooth(.66, .8, k)); }
    this.mag.position.set(-md * .05, -md * .34, -md * .06); this.mag.rotation.z = md * .5;
    this.left.position.set(lerp(this.leftHome.x, .13 - md * .05, lh), lerp(this.leftHome.y, -.1 - md * .34, lh), lerp(0, -.01 - md * .06, lh)); this.left.rotation.z = lh * .55;
    this.root.position.copy(p); this.root.rotation.set(rx, ry + Math.PI / 2, 0, 'YXZ'); this.gun.rotation.set(-rz, 0, rx); this.root.rotation.x = 0;
    this.root.updateWorldMatrix(true, true); this.muzzle.set(.66, .028, 0).applyMatrix4(this.gun.matrixWorld); this.port.set(.05, .045, .025).applyMatrix4(this.gun.matrixWorld);
  }
}
