// Частицы, трассеры, вспышки, гильзы
import * as THREE from 'three';
import { V, rand, fbm, clamp, ground, lerp, wave } from './util.js';
import { SKY_GLSL, FOG_FN } from './sky.js';

function puffTexture() {
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const q = (x >= S / 2 ? 1 : 0) + (y >= S / 2 ? 2 : 0), u = (x % (S / 2)) / (S / 2) * 2 - 1, v = (y % (S / 2)) / (S / 2) * 2 - 1;
    const r = Math.hypot(u, v), n = fbm(u * 2.4 + 9 + q * 7, v * 2.4 + 5, 5, undefined, 21 + q), i = (y * S + x) * 4;
    const a = clamp((1 - r) * 1.7 + (n - .56) * 2.4, 0, 1) * clamp((1 - r) * 5, 0, 1);
    d[i] = d[i + 1] = d[i + 2] = clamp(.55 + (n - .5) * 1.3 - v * .22, 0, 1) * 255; d[i + 3] = a * a * (3 - 2 * a) * 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

class Pool {
  constructor(scene, max, additive, tex) {
    this.max = max; this.list = []; this.sort = !additive;
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a = at('ip', 4); this.b = at('ic', 4); this.c = at('ir', 2);
    this.g = g; g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { m: { value: tex } },
      vertexShader: 'attribute vec4 ip,ic;attribute vec2 ir;varying vec4 c;varying vec2 u;varying vec3 w;void main(){c=ic;float s=sin(ir.x),k=cos(ir.x);vec2 p=mat2(k,s,-s,k)*position.xy*ip.w;vec4 q=viewMatrix*vec4(ip.xyz,1.);w=ip.xyz;q.xy+=p;float n=ir.y;u=(uv+vec2(mod(n,2.),floor(n/2.)))*.5;gl_Position=projectionMatrix*q;}',
      fragmentShader: SKY_GLSL + FOG_FN + `uniform sampler2D m;varying vec4 c;varying vec2 u;varying vec3 w;void main(){vec4 t=texture2D(m,u);vec3 v=w-cameraPosition;float L=length(v),f=fogK(L);
        float a=t.a*c.a*smoothstep(.3,1.6,L);if(a<.004)discard;${additive ? 'gl_FragColor=vec4(c.rgb*t.r*(1.-f*.8),a);' : 'vec3 k=c.rgb*(t.r*1.25)*(vec3(.62,.6,.62)+vec3(1.1,.65,.35)*pow(max(dot(v/L,SUN),0.),4.));gl_FragColor=vec4(mix(k,haze(v/L),f),a);'}}`
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5; scene.add(this.mesh);
  }
  add(o) { if (this.list.length >= this.max) this.list.shift(); o.age = 0; o.rot = rand(6.28); o.spin = o.spin ?? rand(-.5, .5); o.n = Math.floor(rand(4)); this.list.push(o); }
  tick(dt, cam) {
    let l = this.list;
    for (const p of l) { p.age += dt; p.v.y -= (p.g || 0) * dt; const k = Math.exp(-(p.drag || 0) * dt); p.v.multiplyScalar(k); p.p.addScaledVector(p.v, dt); p.rot += p.spin * dt; }
    l = this.list = l.filter(p => p.age < p.life);
    if (this.sort) { for (const p of l) p.d = p.p.distanceToSquared(cam); l.sort((a, b) => b.d - a.d); }
    for (let i = 0; i < l.length; i++) {
      const p = l[i], k = p.age / p.life, s = lerp(p.s0, p.s1, 1 - (1 - k) ** 2), fade = (p.fin ? clamp(p.age / p.fin, 0, 1) : 1) * (1 - k) ** (p.pow || 1);
      this.a.setXYZW(i, p.p.x, p.p.y, p.p.z, s); this.b.setXYZW(i, p.c[0], p.c[1], p.c[2], p.a * fade); this.c.setXY(i, p.rot, p.n);
    }
    this.g.instanceCount = l.length; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}

const SAND = [.42, .33, .22], SOOT = [.09, .08, .075], FOAM = [.8, .78, .76], FIRE = [5, 1.7, .35], HOT = [9, 5, 1.8];

export class Fx {
  constructor(scene) {
    this.scene = scene; const tex = puffTexture();
    this.n = new Pool(scene, 900, false, tex); this.f = new Pool(scene, 500, true, tex);
    // Пара источников света на всю игру: включаем их при вспышках
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffa050, 0, 40, 1.7); scene.add(l); return { l, t: 0, life: 1, i: 0 }; });
    const tg = new THREE.CylinderGeometry(.01, .018, 1, 5); tg.rotateX(Math.PI / 2);
    this.tr = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.2, 1.3), fog: false }), 160);
    this.tr.frustumCulled = false; this.tr.count = 0; scene.add(this.tr); this.tracers = [];
    this.db = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.1, 0), new THREE.MeshStandardMaterial({ color: 0x4a3c2a, roughness: 1 }), 120);
    this.db.count = 0; this.db.frustumCulled = false; scene.add(this.db); this.debris = [];
    this.cs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.006, .006, .034, 7), new THREE.MeshStandardMaterial({ color: 0xc89040, metalness: 1, roughness: .3 }), 40);
    this.cs.count = 0; this.cs.frustumCulled = false; scene.add(this.cs); this.cases = [];
    this.shake = 0;
  }
  light(p, i, dist, life) { const s = this.lights.reduce((a, b) => (a.life - a.t < b.life - b.t ? a : b)); s.l.position.copy(p); s.l.distance = dist; s.i = i; s.life = life; s.t = 0; }
  tracer(a, b, speed = 230, w = 1) { const d = a.distanceTo(b); if (d > 3 && this.tracers.length < 160) this.tracers.push({ a: a.clone(), d: b.clone().sub(a).normalize(), L: d, s: 0, speed, w }); }
  casing(p, v) { if (this.cases.length > 38) this.cases.shift(); this.cases.push({ p: p.clone(), v, r: V(rand(6), rand(6), 0), t: 0 }); }

  muzzle(p, d, near) {
    const s = near ? .5 : 1;
    this.f.add({ p: p.clone().addScaledVector(d, .12 * s), v: d.clone().multiplyScalar(1), s0: .34 * s, s1: .5 * s, life: .05, c: HOT, a: 1 });
    this.f.add({ p: p.clone().addScaledVector(d, .3 * s), v: d.clone().multiplyScalar(2), s0: .2 * s, s1: .4 * s, life: .05, c: FIRE, a: 1 });
    this.n.add({ p: p.clone().addScaledVector(d, .3), v: d.clone().multiplyScalar(1.6).add(V(0, .3, 0)), s0: .1, s1: .7, life: .7, c: [.5, .48, .46], a: near ? .1 : .25, drag: 3 });
    this.light(p, near ? 14 : 30, near ? 9 : 16, .06);
  }
  hit(p, n, kind) {
    const c = kind === 'metal' ? [.35, .33, .3] : kind === 'stone' ? [.45, .43, .4] : kind === 'water' ? FOAM : SAND;
    if (kind === 'water') { for (let i = 0; i < 4; i++) this.n.add({ p: p.clone(), v: V(rand(-.4, .4), rand(2, 4.5), rand(-.4, .4)), g: 9, s0: .15, s1: .5, life: .6, c, a: .7 }); return; }
    for (let i = 0; i < 5; i++) this.n.add({ p: p.clone(), v: n.clone().multiplyScalar(rand(.5, 3.4)).add(V(rand(-.7, .7), rand(.2, 1.6), rand(-.7, .7))), g: 2, drag: 2.5, s0: .1, s1: rand(.45, 1), life: rand(.4, 1), c, a: .6 });
    if (kind === 'metal' || kind === 'stone') for (let i = 0; i < 5; i++) this.f.add({ p: p.clone(), v: n.clone().multiplyScalar(rand(2, 6)).add(V(rand(-3, 3), rand(0, 4), rand(-3, 3))), g: 9, s0: .05, s1: .02, life: rand(.15, .4), c: HOT, a: 1 });
  }
  blood(p) { for (let i = 0; i < 5; i++) this.n.add({ p: p.clone(), v: V(rand(-1, 1), rand(-.2, 1.2), rand(-1, 1)), g: 4, s0: .08, s1: .32, life: .4, c: [.22, .02, .015], a: .6 }); }
  boom(p, k = 1, col = SAND) {
    this.light(p.clone().add(V(0, 1.5, 0)), 900 * k, 60 * k, .35);
    this.f.add({ p: p.clone().add(V(0, .8 * k, 0)), v: V(), s0: 2.5 * k, s1: 8 * k, life: .13, c: HOT, a: 1 });
    for (let i = 0; i < 12; i++) { const a = rand(6.28), e = rand(.2, 1.3), r = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      this.f.add({ p: p.clone().addScaledVector(r, .5 * k), v: r.clone().multiplyScalar(rand(4, 11) * k), drag: 4, s0: 1.4 * k, s1: 3.2 * k, life: rand(.25, .55), c: FIRE, a: .8 });
      this.n.add({ p: p.clone().addScaledVector(r, .6 * k), v: r.clone().multiplyScalar(rand(3, 9) * k), drag: 2.4, g: -.6, s0: 1.4 * k, s1: rand(4, 7.5) * k, life: rand(1.8, 4.2), c: i % 2 ? SOOT : col, a: .75, fin: .08 }); }
    for (let i = 0; i < 9; i++) this.n.add({ p: p.clone(), v: V(rand(-2.4, 2.4), rand(9, 19), rand(-2.4, 2.4)).multiplyScalar(Math.sqrt(k)), g: 15, s0: .5 * k, s1: 2 * k, life: rand(1, 1.7), c: col, a: .85 });
    for (let i = 0; i < 14; i++) { if (this.debris.length > 118) this.debris.shift(); this.debris.push({ p: p.clone(), v: V(rand(-7, 7), rand(5, 14), rand(-7, 7)), r: V(rand(6), rand(6), 0), s: rand(.4, 1.6) * k, t: 0 }); }
  }
  splash(p, k = 1) {
    for (let i = 0; i < 20; i++) this.n.add({ p: p.clone().add(V(rand(-1, 1) * k, 0, rand(-1, 1) * k)), v: V(rand(-2, 2) * k, rand(5, 19) * Math.sqrt(k), rand(-2, 2) * k), g: 13, s0: 1.1 * k, s1: rand(2.4, 4.4) * k, life: rand(1.1, 2.3), c: FOAM, a: .8 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; this.n.add({ p: p.clone(), v: V(Math.cos(a) * 8 * k, .5, Math.sin(a) * 8 * k), drag: 2, s0: 1 * k, s1: 4.5 * k, life: 1.8, c: FOAM, a: .5 }); }
  }
  smoke(p, k = 1) { this.n.add({ p: p.clone().add(V(rand(-.5, .5), 0, rand(-.5, .5))), v: V(rand(.4, 1.3), rand(1.6, 2.8), rand(-1.5, -.6)), s0: 1.2 * k, s1: rand(6, 10) * k, life: rand(6, 9), c: [.06, .055, .052], a: .62, fin: .5, spin: rand(-.2, .2) }); }
  flame(p, k = 1) { this.f.add({ p: p.clone().add(V(rand(-.5, .5) * k, 0, rand(-.5, .5) * k)), v: V(.2, rand(1, 2.4), -.2), s0: 1 * k, s1: .25 * k, life: rand(.4, .8), c: [3, .95, .16], a: .7, fin: .1 }); }
  dust(p) { this.n.add({ p: p.clone(), v: V(rand(-.4, .4), rand(.2, .7), rand(-.4, .4)), drag: 2, s0: .2, s1: .9, life: .8, c: SAND, a: .28 }); }
  wake(p, v, k) { this.n.add({ p: p.clone(), v, g: 7, s0: .35 * k, s1: 1.7 * k, life: rand(.5, 1), c: FOAM, a: .55 }); }

  tick(dt, cam) {
    this.n.tick(dt, cam); this.f.tick(dt, cam);
    for (const s of this.lights) { s.t += dt; s.l.intensity = s.t < s.life ? s.i * (1 - s.t / s.life) : 0; }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = V(0, 0, 1), sc = V(), e = new THREE.Euler();
    this.tracers = this.tracers.filter(t => (t.s += t.speed * dt) < t.L);
    this.tracers.forEach((t, i) => { const l = Math.min(7, t.L - t.s, t.s), far = 1 + t.a.clone().addScaledVector(t.d, t.s).distanceTo(cam) * .035; m.compose(t.a.clone().addScaledVector(t.d, t.s - l / 2), q.setFromUnitVectors(z, t.d), sc.set(t.w * far, t.w * far, Math.max(l, .1))); this.tr.setMatrixAt(i, m); });
    this.tr.count = this.tracers.length; this.tr.instanceMatrix.needsUpdate = true;
    this.debris = this.debris.filter(d => (d.t += dt) < 2.6);
    this.debris.forEach((d, i) => { d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt); const g = d.p.z > 0 ? -1 : ground(d.p.x, d.p.z); if (d.p.y < g) { d.p.y = g; d.v.set(0, 0, 0); } else { d.r.x += dt * 8; d.r.y += dt * 5; } m.compose(d.p, q.setFromEuler(e.set(d.r.x, d.r.y, 0)), sc.setScalar(d.s)); this.db.setMatrixAt(i, m); });
    this.db.count = this.debris.length; this.db.instanceMatrix.needsUpdate = true;
    this.cases = this.cases.filter(d => (d.t += dt) < 4);
    this.cases.forEach((d, i) => { d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); const g = ground(d.p.x, d.p.z) + .01; if (d.p.y < g) { d.p.y = g; d.v.multiplyScalar(0); } else { d.r.x += dt * 20; d.r.y += dt * 13; } m.compose(d.p, q.setFromEuler(e.set(d.r.x, d.r.y, 0)), sc.setScalar(1)); this.cs.setMatrixAt(i, m); });
    this.cs.count = this.cases.length; this.cs.instanceMatrix.needsUpdate = true;
  }
  clear() { this.tracers = []; }
}
