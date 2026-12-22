// Лодка: корпус, рулевой, движение по волнам, пенный след
import * as THREE from 'three';
import { V, clamp, lerp, damp, wave, smooth } from './util.js';
import { Batch, M, rbox, cyl, prep, mergeGeometries } from './geo.js';
import { Soldier } from './soldier.js';

export class Boat {
  constructor(scene, mats, noiseTex, rifle) {
    this.root = new THREE.Group(); this.hull = new THREE.Group(); this.root.add(this.hull); scene.add(this.root);
    const b = new Batch(), G = 0x68736a, D = 0x4a524c, R = Math.PI / 2;
    // Обводы корпуса: сечения от кормы к носу
    const st = [[-3.3, .95, .05, .9], [-2.4, 1.05, -.12, .88], [-1, 1.12, -.2, .88], [.4, 1.12, -.2, .92], [1.6, .98, -.13, 1.0], [2.6, .66, .05, 1.12], [3.3, .3, .34, 1.24], [3.75, .04, .72, 1.34]], mk = (inn) => {
      const P = [], I = [], n = 9; for (const [x, w, k, t] of st) for (let j = 0; j < n; j++) { const a = j / (n - 1) * 2 - 1, s = Math.abs(a); const ww = Math.max(w - inn, .01); let y, z; if (s < .55) { const q = s / .55; z = ww * .74 * q; y = k + inn + (.3) * q * q * (w > .3 ? 1 : w); } else { const q = (s - .55) / .45; z = ww * lerp(.74, 1, Math.sqrt(q)); y = lerp(k + inn + .3 * (w > .3 ? 1 : w), t, q); } P.push(x - (x > 3.3 ? inn : 0), y, z * Math.sign(a)); }
      for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, c = a + n; inn ? I.push(a, a + 1, c, c, a + 1, c + 1) : I.push(a, c, a + 1, c, c + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
    b.add('paint', mk(0), G, null, null, .5); b.add('paint', mk(.09), D, null, null, .5);
    // Планширь и отбойник
    for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3(st.map(q => V(q[0], q[3] + .01, (q[1] - .03) * s))); b.add('gear', new THREE.TubeGeometry(c, 40, .055, 8), 0x2b2a28); const c2 = new THREE.CatmullRomCurve3(st.map(q => V(q[0], q[3] - .2, (q[1] + .01) * s))); b.add('gear', new THREE.TubeGeometry(c2, 40, .035, 6), 0x9c907a); }
    b.add('paint', rbox(.12, .86, 1.86, .03), G, M([-3.27, .5, 0])); for (let i = 0; i < 7; i++) b.add('wood', rbox(4.9, .04, .22, .008), i % 2 ? 0x8a7050 : 0x7b6347, M([-.75, .2, -.72 + i * .24]), null, .7);
    b.add('paint', rbox(1.9, .07, 1.3, .03), D, M([2.2, .92, 0], [0, 0, .06])); b.add('gear', rbox(.3, .08, .3, .02), 0x2b2a28, M([2.8, 1.03, 0])); for (const s of [-1, 1]) b.add('steel', cyl(.025, .5, 8), 0x999999, M([1.7, 1.1, .8 * s]));
    // Пульт, ветровое стекло, щиты
    b.add('paint', rbox(.55, .85, 1.15, .06), G, M([.78, .64, 0])); b.add('paint', rbox(.5, .06, 1.2, .02), D, M([.72, 1.1, 0], [0, 0, .25])); b.add('steel', new THREE.TorusGeometry(.2, .018, 8, 26), 0x22211f, M([.42, 1.08, 0], [0, R, 0]).multiply(M([0, 0, 0], [-.45, 0, 0]))); for (let i = 0; i < 3; i++) b.add('steel', cyl(.008, .4, 6), 0x777777, M([.42, 1.08, 0], [0, R, 0]).multiply(M([0, 0, 0], [-.45, 0, i * 1.05])));
    for (const s of [-1, 1]) { b.add('steel', cyl(.018, .55, 8), 0x55585a, M([.92, 1.36, .56 * s], [0, 0, .3])); b.add('paint', rbox(.03, .5, .32, .01), G, M([1.03, 1.3, .8 * s], [0, .3 * s, .1])); } b.add('steel', cyl(.018, 1.14, 8), 0x55585a, M([.84, 1.62, 0], [R, 0, 0]));
    // Мотор
    b.add('paint', rbox(.55, .55, .48, .1), 0x2c3033, M([-3.6, 1.12, 0], [0, 0, .06])); b.add('paint', rbox(.5, .1, .44, .03), 0x9c2a1c, M([-3.6, 1.38, 0], [0, 0, .06])); b.add('steel', rbox(.2, 1.3, .12, .04), 0x33373a, M([-3.62, .3, 0])); b.add('steel', cyl(.02, .7, 8), 0x222222, M([-3.1, 1.2, .12], [0, 0, R]));
    // Груз: ящики, канистры, верёвка, спасательный круг, антенна
    b.add('wood', rbox(.85, .45, .6, .02), 0x6d7048, M([-1.9, .45, .52], [0, .1, 0]), null, .9); b.add('wood', rbox(.8, .4, .55, .02), 0x7a6040, M([-1.95, .85, .5], [0, -.12, 0]), null, .9); for (let i = 0; i < 3; i++) b.add('paint', rbox(.18, .48, .36, .03), i === 1 ? 0x7d2f22 : 0x5b6038, M([-1.4 - i * .24, .46, -.62]));
    for (let i = 0; i < 4; i++) b.add('gear', new THREE.TorusGeometry(.2 - i * .015, .022, 6, 20), 0xa89468, M([-2.75, .26 + i * .04, 0], [R, 0, 0])); b.add('paint', new THREE.TorusGeometry(.27, .065, 10, 28), 0xc9592a, M([-.6, .72, -1.02], [.1, 0, 0])); b.add('steel', cyl(.008, 2.6, 6), 0x222222, M([.55, 2.2, .5], [.04, 0, .1]));
    // Пробоины и заплаты
    for (const [x, y, z] of [[-1.2, .62, 1.12], [1.1, .7, 1.03], [-2.3, .55, -1.06]]) b.add('metal', rbox(.4, .3, .03, .01), 0x8a7468, M([x, y, z], [z > 0 ? -.15 : .15, 0, .1]));
    this.hull.add(b.build(mats));
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .48), new THREE.MeshPhysicalMaterial({ color: 0xaec4c4, transparent: true, opacity: .22, roughness: .05, side: THREE.DoubleSide })); gl.position.set(.9, 1.36, 0); gl.rotation.set(0, R, 0); gl.rotateX(-.3); this.hull.add(gl);
    this.man = new Soldier('ally', mats, null); this.man.root.position.set(-.05, .2, 0); this.hull.add(this.man.root); Object.assign(this.man.s, { aim: 0, crouch: .12 });
    // Свои на борту
    this.crew = [[-.95, -.45, -.5], [-.95, .5, .5]].map(([x, z, yaw], i) => { const c = new Soldier('ally', mats, rifle.clone()); c.root.position.set(x, .22, z); c.root.rotation.y = -yaw; Object.assign(c.s, { crouch: 1, aim: i ? .9 : .5 }); this.hull.add(c.root); return c; });
    // Пенный след
    const N = this.N = 90, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 4), 2)); g.setAttribute('a', new THREE.BufferAttribute(new Float32Array(N * 2), 1)); const I = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } g.setIndex(I);
    this.trail = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { n: { value: noiseTex } }, vertexShader: 'attribute float a;varying float A;varying vec2 u;void main(){A=a;u=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D n;varying float A;varying vec2 u;void main(){float e=abs(u.x*2.-1.),f=texture2D(n,vec2(u.x*.5,u.y*.06)).z*.6+texture2D(n,vec2(u.x*1.3,u.y*.17)).z*.5;float k=smoothstep(.72-A*.45,.9,f+smoothstep(.5,.95,e)*.22)*(1.-smoothstep(.9,1.,e))*A;gl_FragColor=vec4(vec3(.8,.74,.68),k*.85);}' })); this.trail.frustumCulled = false; this.trail.renderOrder = 2; scene.add(this.trail);
    this.reset();
  }
  reset() { this.p = V(PIER_X(), 0, 15.5); this.yaw = Math.PI / 2; this.v = V(); this.speed = 0; this.steer = 0; this.hp = 100; this.boost = 1; this.flash = 0; this.shake = 0; this.on = false; this.pts = []; this.pt = 0; this.pitch = 0; this.roll = 0; this.dead = false; this.hull.visible = true; }
  get fwd() { return V(Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  tick(t, dt, inp, fx) {
    const f = this.fwd, sd = V(-f.z, 0, f.x), p = this.p;
    if (this.on) {
      const boosting = inp.fwd > 0 && inp.sprint && this.boost > .02; this.boost = clamp(this.boost + (boosting ? -.33 : .12) * dt, 0, 1); this.boosting = boosting;
      const w = inp.fwd > 0 ? (boosting ? 21 : 15) * Math.min(1, inp.fwd * 1.2) : inp.fwd < 0 ? -4.5 : 0, k = (inp.fwd < 0 ? 13 : inp.fwd > 0 ? 9 : 3.5) * dt; this.speed += clamp(w - this.speed, -k, k); this.steer = damp(this.steer, inp.side, 5, dt);
      this.yaw += this.steer * 1.01 * clamp(Math.abs(this.speed) / 7, 0, 1) * Math.sign(this.speed || 1) * dt; const q = 1 - Math.exp(-3.2 * dt); this.v.x += (f.x * this.speed - this.v.x) * q; this.v.z += (f.z * this.speed - this.v.z) * q; p.addScaledVector(this.v, dt); p.x = clamp(p.x, PIER_X() - 80, PIER_X() + 80); p.z = Math.max(p.z, 15);
    } else this.v.multiplyScalar(Math.exp(-dt));
    const h = (a, s) => wave(p.x + f.x * a + sd.x * s, p.z + f.z * a + sd.z * s, t), bw = h(3, 0), sn = h(-3, 0), fast = clamp(this.speed / 15, 0, 1.4), slam = Math.sin(t * 7.3) * .02 * fast;
    p.y = damp(p.y, (bw + sn) / 2 - .12 + fast * .12 + Math.abs(slam) * 2, 9, dt); this.pitch = damp(this.pitch, Math.atan2(bw - sn, 6) + fast * .085 + slam, 6, dt); this.roll = damp(this.roll, Math.atan2(h(0, -1.1) - h(0, 1.1), 2.2) * .6 + this.steer * fast * .24, 5, dt);
    this.root.position.copy(p); this.root.rotation.y = -this.yaw; this.hull.rotation.set(this.roll, 0, this.pitch, 'YZX');
    const m = this.man; m.s.pitch = 0; m.pose(dt, { R: V(.42, .98, .16 + this.steer * .05), L: V(.42, .98 , -.16 + this.steer * .05), feet: [V(.12, .09, -.17), V(-.12, .09, .17)] });
    for (const c of this.crew) c.pose(dt);
    this.flash = Math.max(0, this.flash - dt * 1.4); this.shake = Math.max(0, this.shake - dt * 1.8);
    if (fx && this.on && Math.abs(this.speed) > 3) { this.sp = (this.sp || 0) - dt * Math.abs(this.speed); if (this.sp < 0) { this.sp = .55; for (const s of [-1, 1]) fx.wake(p.clone().addScaledVector(f, 1.9).addScaledVector(sd, s * .95).add(V(0, .15, 0)), sd.clone().multiplyScalar(s * (1 + fast * 2.2)).add(V(0, 1 + fast * 2, 0)).addScaledVector(this.v, .55), .5 + fast * .55); fx.wake(p.clone().addScaledVector(f, -3.7), V(0, 1.6 + fast * 1.6, 0).addScaledVector(this.v, .25), .9); } }
    // След
    this.pt -= dt; if (this.pt < 0 && Math.abs(this.speed) > 1) { this.pt = .12; this.pts.unshift({ p: p.clone().addScaledVector(f, -3), s: sd.clone(), t: 0, k: fast, u: this.uc = (this.uc || 0) + 1 }); if (this.pts.length > this.N - 1) this.pts.pop(); }
    const A = this.trail.geometry.attributes, all = [{ p: p.clone().addScaledVector(f, -2.4), s: sd, t: 0, k: fast, u: (this.uc || 0) + 1 - clamp(this.pt / .12, 0, 1) }, ...this.pts]; for (let i = 0; i < this.N; i++) { const q = all[Math.min(i, all.length - 1)]; if (i > 0 && i < all.length) q.t += dt; const w = .8 + q.t * .75, a = clamp(1 - q.t / 9, 0, 1) * Math.min(1, q.k) * (i < all.length ? 1 : 0); for (const s of [0, 1]) { const x = q.p.x + q.s.x * w * (s * 2 - 1), z = q.p.z + q.s.z * w * (s * 2 - 1); A.position.setXYZ(i * 2 + s, x, wave(x, z, t) + .06, z); A.uv.setXY(i * 2 + s, s, (q.u || 0) * 1.8); A.a.setX(i * 2 + s, a); } } A.position.needsUpdate = A.uv.needsUpdate = A.a.needsUpdate = true;
  }
}
import { PIER } from './util.js';
const PIER_X = () => PIER;
