// Ход игры, управление, бой, обстрел лодки, интерфейс
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { V, clamp, lerp, damp, rand, smooth, angDiff, ground, wave, setAniso, ZONES, ZONE0, ZLEN, PIER, FAR } from './util.js';
import { patchFog, makeSky, makeWater, SUN } from './sky.js';
import { makeMats, World } from './world.js';
import { Soldier } from './soldier.js';
import { ViewGun, thirdRifle } from './weapon.js';
import { Boat } from './boat.js';
import { Fx } from './fx.js';
import { initAudio, sfx, listen, motor, boatLoop, loopPlaying, setMuted } from './audio.js';

// ------------------------------------------------------------- Настройки игры
const CFG = {
  // Обойма бесконечная: патроны не тратятся, перезарядки нет
  first: [3, 4, 4, 4, 5, 5], second: [3, 3, 4, 5, 5, 6], holdTime: 45, holdEvery: 12, holdWave: 3,
  dmg: 36, head: 4, rate: .1, nades: 3, enemyDmg: 5, enemyAcc: .45,
  shellFar: 3.2, shellNear: 2.2, shellDmg: 14, shellR: 5.2, shellSpeed: 130, warn: 3.4, mgRange: 650, mgDmg: 1
};
const $ = id => document.getElementById(id), store = { get(k) { try { return localStorage.getItem('bereg.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('bereg.' + k, v); } catch { /* память недоступна */ } } };
const coarse = matchMedia('(pointer:coarse)').matches;
let gfx = store.get('gfx') || 'auto', low = gfx === 'low' || (gfx === 'auto' && coarse), sens = +(store.get('sens') || 1);

// ------------------------------------------------------------------- Графика
patchFog();
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance', antialias: false });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; setAniso(low ? 2 : 8);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(75, 1, .05, 2600); cam.rotation.order = 'YXZ'; scene.add(cam);
const sky = makeSky(renderer, scene); sky.sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 0 : 4 }), comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .32, .7, 1.05); comp.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, hurt: { value: 0 }, dead: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float t,hurt,dead;varying vec2 u;
  vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
  void main(){vec2 c=u-.5;float r=dot(c,c);vec2 k=c*r*(.006+hurt*.03);vec3 x=vec3(texture2D(tDiffuse,u+k).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-k).b);
  x=aces(x*1.38);float l=dot(x,vec3(.3,.59,.11));x=mix(vec3(l),x,mix(.8,.1,dead));x+=vec3(-.012,.0,.022)*(1.-smoothstep(0.,.45,l));x*=1.-r*.62;
  x=mix(x*12.92,1.055*pow(max(x,0.),vec3(1./2.4))-.055,step(.0031308,x));
  float g=fract(sin(dot(gl_FragCoord.xy+t*61.,vec2(12.9898,78.233)))*43758.5453);gl_FragColor=vec4(x+(g-.5)*.022,1.);}`
}); comp.addPass(grade);
let scale = 1;
function resize() { const w = innerWidth || 1280, h = innerHeight || 720, base = Math.min(devicePixelRatio || 1, low ? 1 : 1.5), px = Math.min(1, Math.sqrt((low ? 1.0e6 : 2.6e6) / (w * h * base * base))); renderer.setPixelRatio(base * px * scale); renderer.setSize(w, h, false); comp.setPixelRatio(base * px * scale); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ---------------------------------------------------------------- Управление
const keys = {}, hit = {}, inp = { fwd: 0, side: 0, sprint: false, dx: 0, dy: 0 }; let locked = false, free = false, touch = false, idle = 9;
const CODE = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD', ShiftRight: 'ShiftLeft', ControlLeft: 'KeyC' };
const press = k => { if (!keys[k]) hit[k] = true; keys[k] = true; }, took = k => { const v = hit[k]; hit[k] = false; return v; };
addEventListener('keydown', e => { if (e.target.matches?.('input,select')) return; const k = CODE[e.code] || e.code; if (playing() && !(e.metaKey || e.ctrlKey && k !== 'KeyC')) e.preventDefault(); if (!e.repeat) press(k); });
addEventListener('keyup', e => { keys[CODE[e.code] || e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const btn = b => b === 0 ? 'fire' : b === 2 ? 'aim' : 'mid';
$('view').addEventListener('mousedown', e => { if (!playing() || touch) return; if (!locked && !free) { grab(); return; } press(btn(e.button)); });
addEventListener('mouseup', e => { keys[btn(e.button)] = false; }); addEventListener('contextmenu', e => e.preventDefault());
let mx = 0, my = 0;
addEventListener('mousemove', e => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; if (playing() && (locked || free) && !touch && Math.abs(e.movementX) < 400) { inp.dx += e.movementX; inp.dy += e.movementY; if (e.movementX || e.movementY) idle = 0; } });
function grab() {
  if (touch) return; const c = $('view'), fail = () => { if (!locked) { free = true; document.body.style.cursor = 'none'; } };
  try { const p = c.requestPointerLock(); p?.catch?.(fail); setTimeout(fail, 600); } catch { fail(); }
}
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === $('view'); if (locked) { free = false; } else if (was && playing() && S.stage !== 'win') pause(true); });
document.addEventListener('pointerlockerror', () => { free = true; });
// Сенсорный экран: левая половина двигает, правая поворачивает
const T = { move: null, look: null, sx: 0, sy: 0 };
function useTouch() { if (touch) return; touch = true; document.body.classList.add('touch'); $('pad').hidden = !playing(); }
$('view').addEventListener('touchstart', e => { useTouch(); e.preventDefault(); for (const t of e.changedTouches) if (t.clientX < innerWidth * .42 && T.move === null) { T.move = t.identifier; const r = $('stick').getBoundingClientRect(); T.cx = r.left + r.width / 2; T.cy = r.top + r.height / 2; stick(t); } else if (T.look === null) { T.look = t.identifier; T.lx = t.clientX; T.ly = t.clientY; } }, { passive: false });
const stick = t => { const x = clamp((t.clientX - T.cx) / 58, -1, 1), y = clamp((t.clientY - T.cy) / 58, -1, 1); T.sx = x; T.sy = y; $('stick').firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
addEventListener('touchmove', e => { for (const t of e.changedTouches) { if (t.identifier === T.move) stick(t); if (t.identifier === T.look) { inp.dx += (t.clientX - T.lx) * 2.6; inp.dy += (t.clientY - T.ly) * 2.6; idle = 0; T.lx = t.clientX; T.ly = t.clientY; } } }, { passive: true });
const endT = e => { for (const t of e.changedTouches) { if (t.identifier === T.move) { T.move = null; T.sx = T.sy = 0; $('stick').firstElementChild.style.transform = ''; } if (t.identifier === T.look) T.look = null; } }; addEventListener('touchend', endT); addEventListener('touchcancel', endT);
const PAD = { fire: 'fire', nade: 'KeyG', jump: 'Space', boost: 'ShiftLeft', pause: 'KeyP' };
for (const b of $('pad').querySelectorAll('button')) {
  const k = b.dataset.k; let id = null, x, y;
  b.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; x = e.clientX; y = e.clientY; if (k === 'aim' || k === 'crouch') { const n = k === 'aim' ? 'aim' : 'KeyC'; keys[n] = !keys[n]; b.classList.toggle('on', keys[n]); } else { press(PAD[k]); b.classList.add('on'); } });
  b.addEventListener('pointermove', e => { if (e.pointerId === id && k === 'fire') { inp.dx += (e.clientX - x) * 2.6; inp.dy += (e.clientY - y) * 2.6; x = e.clientX; y = e.clientY; } });
  for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { id = null; if (k !== 'aim' && k !== 'crouch') { keys[PAD[k]] = false; b.classList.remove('on'); } });
}
$('use').addEventListener('click', () => press('KeyE'));

// ----------------------------------------------------------------- Состояние
const S = { stage: 'menu', zone: 0, wave: 0, queue: [], hold: 0, holdT: 0, msgT: 0, time: 0, kills: 0, deaths: 0, deadT: 0, before: 'fight', paused: false, shellT: 0, gunT: 0, burst: 0, gun: 0, t: 0 };
const P = { p: V(), v: V(), yaw: 0, pitch: 0, hp: 100, nades: 3, eye: 1.62, land: 0, ground: true, aim: 0, cd: 0, since: 9, red: 0, step: 0, shake: 0, rec: 0, climb: 0, roll: 0 };
let world, gun, boat, fx, water, mats, enemies = [], nades = [], shells = [], bullets = [], boxes = [], boxModel, rifle;
const playing = () => S.stage !== 'menu' && !S.paused && S.stage !== 'win';
const onFoot = () => S.stage !== 'boat' && !(S.stage === 'dead' && S.before === 'boat') && S.stage !== 'win';
const say = (m, s = 4) => { $('msg').textContent = m; $('msg').style.opacity = 1; S.msgT = s; };
const barX = z => ZONE0 + (z + 1) * ZLEN;

// --------------------------------------------------------------------- Враги
class Enemy {
  constructor(kind, p, post, rush) {
    this.m = new Soldier(kind, mats, rifle.clone()); this.p = p.clone(); this.p.y = ground(p.x, p.z); this.post = post; this.rush = rush; this.hp = 100; this.yaw = Math.PI; this.mood = 'run'; this.left = 0; this.shot = 0; this.burst = 0; this.seen = 0; this.vy = 0; this.spd = 0; this.stuck = 0; this.dodge = 0; this.side = 1; this.deadT = 0; this.look = rand(.2); this.sees = false; this.pc = 0; scene.add(this.m.root); this.pose(0);
  }
  pose(dt) { const s = this.m.s; s.move = damp(s.move, clamp(this.spd / 4.2, 0, 1), 9, dt); s.crouch = damp(s.crouch, this.mood === 'hide' ? 1 : this.mood === 'shoot' && this.post && !this.rush ? .1 : 0, 7, dt); s.aim = damp(s.aim, this.mood === 'run' && !this.sees ? 0 : 1, 6, dt); this.m.root.position.copy(this.p); this.m.root.rotation.y = -this.yaw; this.m.pose(dt); }
  tick(dt) {
    const s = this.m.s;
    if (this.hp <= 0) { this.deadT += dt; s.dead = Math.min(1, this.deadT / .62); s.move = damp(s.move, 0, 8, dt); this.p.y = damp(this.p.y, ground(this.p.x, this.p.z), 10, dt); if (this.deadT > 9) this.p.y -= (this.deadT - 9) * .12; if (this.deadT < 1.2 || this.deadT > 9) { this.m.root.position.copy(this.p); this.m.root.rotation.y = -this.yaw; if (this.deadT < 1.2) this.m.pose(dt); } return this.deadT < 13; }
    const eye = cam.position, to = P.p.clone().sub(this.p), d = Math.hypot(to.x, to.z), alive = P.hp > 0 && onFoot();
    this.look -= dt; if (this.look < 0) { this.look = .16; const h = this.m.head, dir = eye.clone().sub(h), L = dir.length(); this.sees = alive && L < 88 && world.ray(h, dir.divideScalar(L), L).t > L - .4; }
    this.seen = this.sees ? this.seen + dt : 0; this.left -= dt; let want = null; this.spd = damp(this.spd, 0, 12, dt);
    if (this.mood === 'run') {
      const g = this.rush ? P.p : this.post.p, L = Math.hypot(g.x - this.p.x, g.z - this.p.z);
      if (L < (this.rush ? 11 : .6) && (!this.rush || this.sees)) { this.mood = 'shoot'; this.left = rand(2, 3.5); this.shot = rand(.3, .8); this.burst = 0; }
      else { want = this.walk(g, dt); if (this.rush && this.sees && d < 45 && this.left < -2.5) { this.mood = 'shoot'; this.left = 1.6; this.shot = .3; this.burst = 0; } }
    } else if (this.mood === 'shoot') {
      this.shot -= dt; if (this.sees && this.seen > .45 && this.shot <= 0) { if (this.burst <= 0) this.burst = Math.floor(rand(2, 5)); this.fire(); this.burst--; this.shot = this.burst > 0 ? .13 : rand(.9, 1.8); }
      if (this.left <= 0) { this.mood = this.rush ? 'run' : 'hide'; this.left = this.rush ? 0 : rand(.9, 2.2); }
    } else if (this.left <= 0) { this.mood = 'shoot'; this.left = rand(2.2, 4); this.shot = rand(.3, .8); if (!this.sees && Math.random() < .2) { this.rush = true; this.mood = 'run'; } }
    const ty = want ?? Math.atan2(to.z, to.x); this.yaw += angDiff(ty - this.yaw) * (1 - Math.exp(-8 * dt)); s.pitch = damp(s.pitch, want === null ? Math.atan2(eye.y - .1 - (this.p.y + 1.42), d) : 0, 8, dt); s.fwd = 1;
    const fl = world.solve(this.p, .34, this.p.y); this.vy -= 16 * dt; this.p.y += this.vy * dt; if (this.p.y <= fl + .02) { this.p.y = Math.max(fl, this.p.y > fl - .4 ? fl : this.p.y); this.p.y = damp(this.p.y, fl, 20, dt); this.vy = 0; }
    this.pose(dt); return true;
  }
  walk(g, dt) {
    let dx = g.x - this.p.x, dz = g.z - this.p.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    if (this.dodge > 0) { this.dodge -= dt; const x = dx * .25 - dz * this.side, z = dz * .25 + dx * this.side; dx = x; dz = z; }
    const ox = this.p.x, oz = this.p.z; this.p.x += dx * 4.2 * dt; this.p.z += dz * 4.2 * dt; this.p.z = clamp(this.p.z, -47, 5); this.spd = 4.2; world.solve(this.p, .34, this.p.y);
    if (Math.hypot(this.p.x - ox, this.p.z - oz) < 1.4 * dt) { this.stuck += dt; if (this.stuck > .35) { this.stuck = 0; this.dodge = rand(.6, 1.3); this.side = Math.random() < .5 ? 1 : -1; if (this.vy === 0) this.vy = 5.4; } } else this.stuck = 0;
    return Math.atan2(dz, dx);
  }
  fire() {
    const a = this.m.muzzle.clone(), aim = cam.position.clone().add(V(0, -.2, 0)), d = a.distanceTo(aim); this.m.s.kick = 1; const dir = aim.clone().sub(a).normalize(); fx.muzzle(a, dir); sfx('enemy', a);
    let c = clamp(CFG.enemyAcc * (1 - d / 95), .08, CFG.enemyAcc); if (Math.hypot(P.v.x, P.v.z) > 3.5) c *= .6; if (P.eye < 1.2) c *= .75;
    if (Math.random() < c) { fx.tracer(a, aim); hurt(CFG.enemyDmg, a); }
    else { const m = aim.add(V(rand(-1, 1), rand(-.8, .8), rand(-1, 1)).normalize().multiplyScalar(rand(.7, 1.8))), v = m.sub(a).normalize(), r = world.ray(a, v, d + 40); fx.tracer(a, r.p); if (r.kind) fx.hit(r.p, r.n, r.kind); if (Math.random() < .5) sfx('zip'); }
  }
  hurt(n, from) {
    if (this.hp <= 0) return; this.hp -= n; if (this.hp > 0) { if (this.mood === 'hide') this.left = Math.max(this.left, .6); return; }
    this.yaw = Math.atan2(-from.z, -from.x); S.kills++; if (this.post?.u === this) this.post.u = null; this.m.mesh.castShadow = true;
  }
  // Попадание луча: 2 — голова, 1 — тело
  test(o, d, max) {
    const sp = (c, r) => { const v = c.clone().sub(o), t = v.dot(d); if (t < 0 || t > max) return -1; return v.lengthSq() - t * t < r * r ? t : -1; };
    let t = sp(this.m.head, .17); if (t > 0) return [t, 2]; const h = this.m.bones[0].getWorldPosition(V()), k = this.m.bones[8].getWorldPosition(V()), k2 = this.m.bones[11].getWorldPosition(V()), c = this.m.chest;
    for (const [q, r] of [[c, .27], [c.clone().lerp(h, .5), .25], [h, .22], [h.clone().lerp(k, .5), .15], [h.clone().lerp(k2, .5), .15], [k, .12], [k2, .12]]) { t = sp(q, r); if (t > 0) return [t, 1]; } return null;
  }
}
const alive = () => enemies.reduce((n, e) => n + (e.hp > 0), 0);
function spawn(set, inCover) {
  const cv = world.covers[set], fr = cv.filter(c => !c.u || c.u.hp <= 0), c = (fr.length ? fr : cv)[Math.floor(rand((fr.length ? fr : cv).length))], rush = !inCover && Math.random() < .4;
  const x = set < ZONES ? barX(set) - 2.6 : PIER + 54, p = inCover ? c.p.clone() : V(x + rand(-.5, .5), 0, -31 + rand(-1, 1)); const e = new Enemy(rush ? 'assault' : 'enemy', p, c, rush); c.u = e; enemies.push(e);
}
function wavef(set, n, inCover) { for (let i = 0; i < n; i++) if (inCover) spawn(set, true); else S.queue.push({ set, d: .3 + i * .8 }); }
function clearFoes() { for (const e of enemies) dropFoe(e); enemies = []; S.queue = []; for (const s of world.covers) for (const c of s) c.u = null; }
function dropFoe(e) { scene.remove(e.m.root); e.m.mesh.skeleton.dispose(); }

// --------------------------------------------------------------------- Этапы
function box(x, z) { const g = boxModel.clone(); g.position.set(x, ground(x, z), z); g.rotation.y = .4; scene.add(g); boxes.push(g); }
function startZone(z) { S.zone = z; S.wave = 0; S.stage = 'fight'; store.set('zone', z); box(ZONE0 + z * ZLEN - 3, -20); wavef(z, CFG.first[z], true); }
function place(x, z, yaw = 0) { Object.assign(P, { hp: 100, nades: CFG.nades, yaw, pitch: 0, aim: 0, red: 0, since: 9, eye: 1.62, shake: 0 }); P.p.set(x, ground(x, z), z); P.v.set(0, 0, 0); gun.root.visible = true; }
function beginAt(z) { clearFoes(); clearShots(); for (const b of boxes) scene.remove(b); boxes = []; for (let i = 0; i < z; i++) world.open(i); place(ZONE0 + z * ZLEN - (z ? 7 : 26), -21); startZone(z); say(z ? `Рубеж ${z + 1} из ${ZONES}` : 'Пробейтесь к лодке\nна дальнем причале', z ? 3 : 5); }
function clearShots() { for (const s of shells) { scene.remove(s.g); scene.remove(s.ring); } shells = []; bullets = []; for (const n of nades) scene.remove(n.g); nades = []; fx.clear(); }
function crossing() {
  clearFoes(); clearShots(); for (let i = 0; i < ZONES; i++) world.open(i); world.resetSea(); boat.reset(); boat.on = true; S.stage = 'boat'; S.shellT = 3; S.gunT = 2; S.burst = 0; P.yaw = Math.PI / 2; P.pitch = -.16; gun.root.visible = false; store.set('zone', 'boat'); cam.fov = 70; cam.updateProjectionMatrix(); camPos = null;
  say('Уходите из красных кругов:\nтуда упадёт снаряд', 6); B.t = 0; B.shore = false; talk('start', true); boatLoop(true);
}
function die() { if (S.stage === 'dead' || S.stage === 'win') return; S.before = S.stage; S.stage = 'dead'; S.deadT = 0; S.deaths++; motor(false); boatLoop(false); }
function retry() { if (S.before === 'boat') return crossing(); if (S.before === 'fight') return beginAt(S.zone); clearFoes(); clearShots(); for (const b of boxes) scene.remove(b); boxes = []; place(PIER - 19, -18); box(PIER - 4, -17); S.stage = 'go'; }
function hurt(n, from) {
  if (P.hp <= 0 || !onFoot()) return; P.hp -= n; P.since = 0; P.red = Math.min(1, P.red + .4); P.shake = Math.min(1, P.shake + .25 + n / 60); sfx('hurt');
  if (from) { const i = document.createElement('i'), a = angDiff(Math.atan2(from.z - P.p.z, from.x - P.p.x) - P.yaw); i.style.transform = `rotate(${a}rad)`; $('dirs').append(i); i.animate([{ opacity: 1 }, { opacity: 0 }], 900).onfinish = () => i.remove(); }
  if (P.hp <= 0) { P.hp = 0; die(); }
}
function hurtBoat(n) {
  if (!boat.on || S.stage !== 'boat') return; boat.hp -= n; boat.flash = Math.min(1, boat.flash + .2 + n / 40); boat.shake = Math.min(1, boat.shake + n / 25); if (n > 3) { sfx('hurt'); if (boat.hp > 0) talk(boat.hp < 35 ? 'low' : 'hit', true); } else sfx('metal', boat.p);
  if (boat.hp <= 0) { boat.hp = 0; boat.on = false; fx.boom(boat.p.clone(), 1.6); fx.splash(boat.p, 1.4); sfx('boom', boat.p, 1.3); boat.hull.visible = false; die(); }
}

// --------------------------------------------------------------- Игрок и бой
function shoot() {
  P.cd = CFG.rate; gun.fire(); const mv = Math.hypot(P.v.x, P.v.z) / 6.8, sp = lerp(.024 + mv * .03 + P.rec * .012, .0022 + mv * .006, P.aim); P.rec = Math.min(1.6, P.rec + .22);
  const o = cam.position.clone(), d = V(0, 0, -1).applyQuaternion(cam.quaternion), a = rand(6.28), r = Math.sqrt(Math.random()) * sp, R = V(1, 0, 0).applyQuaternion(cam.quaternion), U = V(0, 1, 0).applyQuaternion(cam.quaternion); d.addScaledVector(R, Math.cos(a) * r).addScaledVector(U, Math.sin(a) * r).normalize();
  const w = world.ray(o, d, 320); let best = w.t, foe = null; for (const e of enemies) if (e.hp > 0) { const h = e.test(o, d, best); if (h) { best = h[0]; foe = [e, h[1]]; } }
  const end = o.clone().addScaledVector(d, best), tip = gun.muzzle.clone(); fx.muzzle(tip, d, true); fx.tracer(tip.clone().addScaledVector(d, .8), end, 300, .8); sfx('shot'); fx.casing(gun.port, R.clone().multiplyScalar(rand(1.4, 2.4)).addScaledVector(U, rand(1.2, 2)).add(P.v));
  if (foe) { const hd = foe[1] === 2; foe[0].hurt(CFG.dmg * (hd ? CFG.head : 1), d); fx.blood(end); mark(hd, foe[0].hp <= 0); sfx('mark', null, hd); }
  else if (w.kind) { fx.hit(end, w.n, w.kind); if (w.kind === 'metal') sfx('metal', end); }
  const up = lerp(.0074, .0046, P.aim) * (1 - P.climb / .055); P.climb += up; P.pitch = Math.min(1.45, P.pitch + up); P.yaw += rand(-.003, .003);
}
const mark = (head, kill) => { const m = $('mark'); m.style.color = head || kill ? '#ff5a30' : '#fff'; m.getAnimations().forEach(a => a.cancel()); m.animate([{ opacity: 1, transform: `scale(${kill ? 1.5 : 1.1})` }, { opacity: 0, transform: 'scale(.9)' }], kill ? 380 : 220); };
function boom(p, k, r, dmg) {
  fx.boom(p, k); sfx('boom', p); const d = cam.position.distanceTo(p); P.shake = Math.min(1.4, P.shake + 5 * k / (d + 3));
  for (const e of enemies) if (e.hp > 0) { const q = e.m.chest.distanceTo(p); if (q < r) { e.hurt(dmg * (1 - .6 * q / r), e.p.clone().sub(p).normalize()); if (e.hp <= 0) mark(false, true); } } const q = P.p.distanceTo(p); if (q < r * .6 && onFoot()) hurt(70 * (1 - q / (r * .6)), p);
}
function player(dt) {
  const live = P.hp > 0; P.since += dt; P.red = Math.max(0, P.red - dt * 1.5); P.rec = Math.max(0, P.rec - dt * 3.5); const back = P.climb * (1 - Math.exp(-(keys.fire ? .8 : 6) * dt)); P.climb -= back; P.pitch -= back; if (live && P.since > 5) P.hp = Math.min(100, P.hp + 14 * dt);
  const ms = .0021 * sens * lerp(1, .5, P.aim), gx = inp.dx, gy = inp.dy; if (live) { P.yaw += gx * ms; P.pitch = clamp(P.pitch - gy * ms, -1.45, 1.45); }
  const crouch = live && keys.KeyC, sprint = live && inp.sprint && inp.fwd > .3 && P.aim < .2 && !keys.fire && !crouch, sp = crouch ? 2.2 : sprint ? 6.8 : lerp(4.3, 2.6, P.aim), f = V(Math.cos(P.yaw), 0, Math.sin(P.yaw)), s = V(-f.z, 0, f.x);
  const w = live ? f.multiplyScalar(inp.fwd).addScaledVector(s, inp.side) : V(); if (w.length() > 1) w.normalize(); w.multiplyScalar(sp); const k = 1 - Math.exp(-(P.ground ? 11 : 2) * dt); P.v.x += (w.x - P.v.x) * k; P.v.z += (w.z - P.v.z) * k;
  if (live && took('Space') && P.ground && !crouch) { P.v.y = 4.9; P.ground = false; sfx('step', null, 1.4); }
  P.p.x += P.v.x * dt; P.p.z += P.v.z * dt; P.v.y -= 14 * dt; P.p.y += P.v.y * dt;
  const onP = Math.abs(P.p.x - PIER) < 1.9 && P.p.z > -8; P.p.x = clamp(P.p.x, -16, PIER + 62); P.p.z = clamp(P.p.z, -51, onP ? 9.6 : 8.5); if (P.p.z > 1 && onP && P.p.y > .3) P.p.x = clamp(P.p.x, PIER - 1.85, PIER + 1.85);
  const fl = world.solve(P.p, .36, P.p.y); if (P.p.y <= fl) { if (!P.ground && P.v.y < -5) { P.land = Math.min(.25, -P.v.y * .022); sfx('step', null, 2); } P.p.y = fl; P.v.y = 0; P.ground = true; } else if (P.ground && P.p.y - fl < .35 && P.v.y <= 0) { P.p.y = fl; P.v.y = 0; } else P.ground = false;
  const hs = Math.hypot(P.v.x, P.v.z); if (P.ground) { P.step += hs * dt; if (P.step > (sprint ? 2.5 : 1.9)) { P.step = 0; sfx('step', null, P.p.z > 0 ? 1.7 : 1); if (sprint) fx.dust(P.p); if (P.p.z > 1.5) fx.hit(P.p.clone(), V(0, 1, 0), 'water'); } }
  P.eye = damp(P.eye, live ? crouch ? .98 : 1.62 : .28, live ? 11 : 5, dt); P.land = damp(P.land, 0, 9, dt); P.shake = Math.max(0, P.shake - dt * 2.4); P.roll = damp(P.roll, live ? -inp.side * .012 : .55, 5, dt);
  if (live) {
    P.aim = clamp(P.aim + (keys.aim && !sprint ? 6 : -7) * dt, 0, 1); P.cd -= dt;
    { if (took('KeyG') && P.nades > 0) throwNade(); if (keys.fire && P.cd <= 0) { shoot(); } }
  }
  const q = P.shake * P.shake * .05, bob = P.step / 1.9 * Math.PI; cam.position.set(P.p.x, P.p.y + P.eye - P.land + Math.sin(bob * 2) * .016 * Math.min(hs / 4, 1.3), P.p.z); cam.rotation.set(P.pitch + rand(-q, q), -P.yaw - Math.PI / 2 + rand(-q, q), P.roll + rand(-q, q));
  const fov = lerp(75 + (sprint ? 5 : 0), 48, smooth(0, 1, P.aim)); if (Math.abs(cam.fov - fov) > .05) { cam.fov = damp(cam.fov, fov, 16, dt); cam.updateProjectionMatrix(); }
  gun.root.visible = live; gun.tick(dt, { aim: P.aim, speed: P.ground ? hs : 0, sprint, dx: gx, dy: gy, reload: 0 }); P.sp = hs;
}
function throwNade() { P.nades--; const d = V(0, 0, -1).applyQuaternion(cam.quaternion), g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CapsuleGeometry(.04, .05, 6, 14), nadeMat), Object.assign(new THREE.Mesh(new THREE.CylinderGeometry(.012, .015, .05, 8), nadeMat), {})); g.children[1].position.y = .07; g.children[0].castShadow = true; scene.add(g); nades.push({ g, p: cam.position.clone().addScaledVector(d, .5), v: d.multiplyScalar(16).add(V(0, 4, 0)).addScaledVector(P.v, .5), t: 2.4 }); }
const nadeMat = new THREE.MeshStandardMaterial({ color: 0x39422a, roughness: .6, metalness: .3 });
function tickNades(dt) {
  nades = nades.filter(n => {
    n.t -= dt; if (n.t <= 0) { scene.remove(n.g); boom(n.p.clone(), 1, 6.8, 200); return false; }
    n.v.y -= 9.8 * dt; const L = n.v.length() * dt; if (L > 1e-4) { const d = n.v.clone().normalize(), r = world.ray(n.p, d, L + .05); if (r.t < L + .04 && r.kind !== 'water') { n.p.copy(r.p).addScaledVector(r.n, .06); n.v.addScaledVector(r.n, -2 * n.v.dot(r.n)).multiplyScalar(.42); } else n.p.addScaledVector(n.v, dt); if (n.p.y < ground(n.p.x, n.p.z) + .05) n.p.y = ground(n.p.x, n.p.z) + .05; }
    n.g.position.copy(n.p); n.g.rotation.x += dt * 7 * Math.min(1, L * 20); n.g.rotation.z += dt * 4 * Math.min(1, L * 20); return true;
  });
}

// ----------------------------------------------------------------- Переправа
// Реплики своих над лодкой: по событию или просто по ходу пути
const TALK = {
  start: ['Держитесь, свои! Отчаливаем!'],
  way: ['Там свои, нас ждут!', 'Не сбавляй ход!', 'Свои рядом, прорвёмся!', 'Смотри в оба, тут мины!', 'Ещё немного, братцы!', 'Держи курс на берег!', 'Все целы? Плывём дальше!'],
  near: ['Ух, рядом легло!', 'Мимо! Крути руль!', 'Чуть не накрыло!'], hit: ['Попали! Держитесь!', 'Нас зацепило!', 'Пробоина! Не тормози!'],
  low: ['Тонем! Ищи ящик с флажком!', 'Лодка еле держится!'], kit: ['Залатали! Полный вперёд!'], wreck: ['Осторожно, обломки!'], shore: ['Вижу берег! Там свои!'], win: ['Доплыли! Здесь свои!']
};
const B = { t: 0, next: 0, last: '', shore: false };
function talk(k, force) { if (!force && B.t > .8) return; const a = TALK[k].filter(x => x !== B.last || TALK[k].length === 1); B.last = a[Math.floor(rand(a.length))]; B.t = 3.2; B.next = rand(1.5, 3.5); $('talk').textContent = B.last; }
function bubble(dt) {
  const e = $('talk'), on = S.stage === 'boat' || S.stage === 'win'; B.t -= dt; if (S.stage === 'boat' && B.t <= 0 && (B.next -= dt) <= 0) talk(boat.hp < 35 ? 'low' : 'way');
  e.hidden = !on || B.t <= 0; if (e.hidden) return; const v = boat.p.clone().add(V(0, 3.1, 0)); cam.updateMatrixWorld(); v.project(cam); const w = innerWidth, half = e.offsetWidth / 2 + 10; e.style.left = clamp((v.x * .5 + .5) * w, half, w - half) + 'px'; e.style.top = clamp((.5 - v.y * .5) * innerHeight, 110, innerHeight - 40) + 'px';
}
let camPos = null; const ringMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u;uniform float t;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float k;void main(){float r=length(u),a=atan(u.y,u.x);float e=smoothstep(.86,.9,r)*(1.-smoothstep(.97,1.,r)),i=smoothstep(.02,.0,abs(r-k*.88)),f=.16*(1.-smoothstep(.9,.95,r)),d=smoothstep(.0,.3,sin(a*12.))*smoothstep(.72,.74,r)*(1.-smoothstep(.79,.81,r));float z=max(max(e,i*.9),max(f,d*.7));if(r>1.)discard;gl_FragColor=vec4(vec3(2.6,.16,.05),z);}' }), ringG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const shellG = new THREE.SphereGeometry(.5, 12, 8), shellM = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.4, .9), fog: false });
function predict(from, speed) { const a = boat.p.clone(); for (let i = 0; i < 3; i++) { const T = Math.hypot(from.x - a.x, from.z - a.z) / speed; a.copy(boat.p).addScaledVector(boat.v, T); } return a; }
function fireShell(from, to) { const T = Math.max(.5, Math.hypot(from.x - to.x, from.z - to.z) / CFG.shellSpeed), g = new THREE.Mesh(shellG, shellM); g.scale.set(2.4, 1, 1); scene.add(g); const ring = new THREE.Mesh(ringG, ringMat.clone()); ring.scale.setScalar(CFG.shellR); ring.visible = false; ring.renderOrder = 4; scene.add(ring); shells.push({ from, to, T, t: 0, g, ring, v: V((to.x - from.x) / T, (to.y - from.y) / T + 4.9 * T, (to.z - from.z) / T) }); fx.f.add({ p: from.clone(), v: V(), s0: 9, s1: 16, life: .16, c: [9, 5, 1.8], a: 1 }); fx.smoke(from, 1.4); }
function sea(dt) {
  const b = boat, prog = clamp((b.p.z - 15) / (FAR - 15), 0, 1); boat.tick(S.t, dt, inp, fx); motor(b.on, clamp(Math.abs(b.speed) / 15, 0, 1.4));
  if (b.on) {
    if (FAR - b.p.z < 7) { S.stage = 'win'; b.on = false; motor(false); boatLoop(false); clearShots(); talk('win', true); store.set('zone', ''); setTimeout(win, 900); return; }
    S.shellT -= dt; if (S.shellT <= 0) { S.shellT = lerp(CFG.shellFar, CFG.shellNear, prog); const n = prog > .5 ? 3 : 2; for (let i = 0; i < n; i++) { const from = world.guns[Math.floor(rand(world.guns.length))].clone(), to = predict(from, CFG.shellSpeed), s = i ? 26 : 4.5; to.x += rand(-s, s); to.z = Math.min(to.z + rand(-s, s), FAR - 5); to.y = 0; fireShell(from, to); } }
    if (FAR - b.p.z < CFG.mgRange) { S.gunT -= dt; if (S.gunT <= 0) { if (S.burst <= 0) { S.burst = 9; S.gun = Math.floor(rand(world.guns.length)); } const o = world.guns[S.gun].clone().add(V(2, -1.4, 3)), a = predict(o, 220).add(V(rand(-4.2, 4.2), rand(0, 1.8), 0)), d = a.clone().sub(o).normalize(); bullets.push({ p: o, d, t: 0 }); fx.tracer(o, o.clone().addScaledVector(d, Math.min(o.distanceTo(a) + 12, 700)), 220, 1.6); fx.f.add({ p: o.clone(), v: V(), s0: 1.6, s1: 2.4, life: .06, c: [9, 5, 1.8], a: 1 }); if (S.burst % 2) sfx('enemy', b.p.clone().lerp(o, .12)); S.burst--; S.gunT = S.burst > 0 ? .11 : rand(1.3, 2.4); } }
    if (!B.shore && FAR - b.p.z < 330) { B.shore = true; talk('shore', true); }
    const f = b.fwd; for (const o of world.sea) {
      if (!o.on) continue; const dx = o.x - b.p.x, dz = o.z - b.p.z; if (Math.abs(dx) + Math.abs(dz) > 24) continue; const k = clamp(dx * f.x + dz * f.z, -2.8, 3), ex = dx - f.x * k, ez = dz - f.z * k, d = Math.hypot(ex, ez); if (d > o.r) continue;
      if (o.kind === 'mine') { o.on = false; o.g.visible = false; const p = V(o.x, .5, o.z); fx.boom(p, 1.7, [.8, .78, .76]); fx.splash(p, 1.5); sfx('boom', p, 1.3); hurtBoat(25); }
      else if (o.kind === 'kit') { o.on = false; o.g.visible = false; b.hp = Math.min(100, b.hp + 30); sfx('pick'); say('Лодка подлатана: +30', 2); talk('kit', true); }
      else { const l = Math.hypot(dx, dz) || 1, ax = -dx / l, az = -dz / l; b.p.x += ax * .3; b.p.z += az * .3; b.v.set(ax * 6, 0, az * 6); b.speed = Math.min(b.speed, 2.5); if (S.t > (b.crash || 0)) { b.crash = S.t + 1.2; hurtBoat(10); sfx('metal', b.p); if (b.on) talk('wreck', true); } }
      if (!b.on) break;
    }
  }
  shells = shells.filter(s => {
    s.t += dt; const l = s.T - s.t; s.g.position.set(s.from.x + s.v.x * s.t, s.from.y + s.v.y * s.t - 4.9 * s.t * s.t, s.from.z + s.v.z * s.t); const big = 1 + s.g.position.distanceTo(cam.position) * .006; s.g.scale.set(2.4 * big, big, big); s.g.rotation.set(0, Math.atan2(-s.v.z, s.v.x), Math.atan2(s.v.y - 9.8 * s.t, Math.hypot(s.v.x, s.v.z)));
    if (Math.random() < dt * 24) fx.n.add({ p: s.g.position.clone(), v: V(), s0: .5, s1: 2.4, life: .9, c: [.4, .37, .34], a: .35 });
    if (l < CFG.warn) { s.ring.visible = true; s.ring.position.set(s.to.x, wave(s.to.x, s.to.z, S.t) + .5, s.to.z); s.ring.material.uniforms.k.value = 1 - l / CFG.warn; } if (!s.w && l < 1.4) { s.w = true; sfx('whistle', s.to); } if (l > 0) return true;
    scene.remove(s.g); scene.remove(s.ring); s.ring.material.dispose(); fx.splash(s.to, 1.9); fx.light(s.to.clone().add(V(0, 2, 0)), 700, 60, .3); fx.f.add({ p: s.to.clone().add(V(0, 1, 0)), v: V(), s0: 4, s1: 9, life: .14, c: [9, 5, 1.8], a: 1 }); sfx('boom', s.to); const d = Math.hypot(s.to.x - b.p.x, s.to.z - b.p.z); b.shake = Math.min(1, b.shake + 4 / (d + 4)); if (d >= CFG.shellR && d < 13 && b.on && Math.random() < .35) talk('near'); if (d < CFG.shellR) hurtBoat(CFG.shellDmg * (1 - .5 * d / CFG.shellR)); return false;
  });
  bullets = bullets.filter(q => { q.t += dt; const a = q.p.clone(); q.p.addScaledVector(q.d, 220 * dt); const c = b.p.clone().add(V(0, .9, 0)), k = clamp(c.clone().sub(a).dot(q.d), 0, 220 * dt); if (b.on && a.clone().addScaledVector(q.d, k).distanceTo(c) < 1.9) { hurtBoat(CFG.mgDmg); fx.hit(c.add(V(rand(-1, 1), rand(-.4, .4), rand(-1, 1))), V(0, 1, 0), 'metal'); return false; } if (q.p.y < 0) { fx.hit(V(q.p.x, .1, q.p.z), V(0, 1, 0), 'water'); return false; } return q.t < 5; });
  if (b.hp < 40 && b.on && Math.random() < dt * 7) fx.n.add({ p: b.p.clone().addScaledVector(b.fwd, -3).add(V(0, 1.4, 0)), v: V(0, 2, 0), s0: .5, s1: 3.4, life: 2, c: [.07, .065, .06], a: .6 });
}
function boatCam(dt) {
  const b = boat, ms = .0021 * sens; P.yaw += inp.dx * ms; P.pitch = clamp(P.pitch - inp.dy * ms, -.9, .2); idle += dt; if (idle > 1.2 && b.on) { P.yaw += angDiff(b.yaw - P.yaw) * (1 - Math.exp(-2.4 * dt)); P.pitch = damp(P.pitch, -.17, 2.2, dt); }
  const narrow = clamp(1.25 / cam.aspect, 1, 1.7), d = 11.5 * narrow, f = V(Math.cos(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), Math.sin(P.yaw) * Math.cos(P.pitch)), t = b.p.clone().add(V(0, 2.3, 0)); const w = t.clone().addScaledVector(f, -d); w.y = Math.max(w.y, wave(w.x, w.z, S.t) + .8);
  if (!camPos) camPos = w.clone(); camPos.lerp(w, 1 - Math.exp(-14 * dt)); cam.position.copy(camPos); const q = b.shake * b.shake * .035; cam.lookAt(t.addScaledVector(b.fwd, 3)); cam.rotation.x += rand(-q, q); cam.rotation.y += rand(-q, q); cam.rotation.z += rand(-q, q) - b.steer * .02;
  const fv = 66 + (b.boosting ? 9 : 0); cam.fov = damp(cam.fov, fv, 3, dt); cam.updateProjectionMatrix(); bubble(dt);
}

// ---------------------------------------------------------------- Ход миссии
function mission(dt) {
  S.time += dt; S.queue = S.queue.filter(q => { q.d -= dt; if (q.d <= 0) { spawn(q.set, false); return false; } return true; }); const n = alive();
  if (S.stage === 'fight') {
    if (S.wave === 0 && n <= 1) { S.wave = 1; wavef(S.zone, CFG.second[S.zone], false); say('К противнику идёт подкрепление', 3); }
    else if (S.wave === 1 && n === 0 && !S.queue.length) {
      const x = world.open(S.zone); if (x) for (let i = 0; i < 5; i++) { const z = -44 + i * 10; fx.boom(V(x, ground(x, z), z), .8); } sfx('boom', V(x, 1, -20), 1.2); P.shake = 1;
      if (S.zone + 1 < ZONES) { startZone(S.zone + 1); say(`Рубеж взят, проход открыт\nРубеж ${S.zone + 1} из ${ZONES}`, 4); } else { S.stage = 'go'; box(PIER - 4, -17); say('Берег очищен!\nБегите к причалу с красным флагом', 5); }
    }
  } else if (S.stage === 'go') { if (Math.hypot(P.p.x - PIER, P.p.z + 9) < 13) { S.stage = 'hold'; S.hold = CFG.holdTime; S.holdT = 1; say('Мотор не заводится!\nУдержите причал', 5); } }
  else if (S.stage === 'hold') { S.hold -= dt; S.holdT -= dt; if (S.holdT <= 0 && S.hold > 8) { S.holdT = CFG.holdEvery; wavef(ZONES, CFG.holdWave, false); } if (S.hold <= 0) { S.stage = 'board'; say('Мотор заведён! В лодку!', 5); } }
  else if (S.stage === 'board') { const c = nearBoat(); $('use').hidden = !c; if (took('KeyE') && c) crossing(); }
  if (S.stage !== 'board') $('use').hidden = true;
  boxes = boxes.filter(b => { if (P.hp > 0 && Math.hypot(b.position.x - P.p.x, b.position.z - P.p.z) < 1.7 && (P.nades < CFG.nades || P.hp < 100)) { P.nades = CFG.nades; P.hp = 100; sfx('pick'); say('Гранаты и здоровье пополнены', 2); scene.remove(b); return false; } return true; });
}
const nearBoat = () => Math.hypot(P.p.x - boat.p.x, P.p.z - boat.p.z) < 11.5;

// ----------------------------------------------------------------- Интерфейс
const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function hud(dt) {
  S.msgT -= dt; if (S.msgT <= 0) $('msg').style.opacity = 0; const st = S.stage, foot = onFoot(), foes = alive() + S.queue.length;
  set('goal', st === 'fight' ? `Рубеж ${S.zone + 1}/${ZONES}. Врагов: ${foes + (S.wave ? 0 : CFG.second[S.zone])}` : st === 'go' ? 'Доберитесь до причала с красным флагом' : st === 'hold' ? `Удерживайте причал: ${Math.max(0, Math.ceil(S.hold))} с` : st === 'board' ? 'Пройдите по причалу к лодке' : st === 'boat' ? 'Переплывите на другой берег' : '');
  const g = st === 'fight' ? V(barX(S.zone), 0, -20) : st === 'board' ? boat.p : V(PIER, 0, -9), m = st === 'boat' ? FAR - boat.p.z : Math.hypot(g.x - P.p.x, g.z - P.p.z), a = angDiff((st === 'boat' ? Math.PI / 2 : Math.atan2(g.z - P.p.z, g.x - P.p.x)) - P.yaw);
  set('dist', st === 'dead' ? '' : `${Math.abs(a) > 2.3 ? '↓' : a > .45 ? '→' : a < -.45 ? '←' : '↑'} ${Math.max(0, Math.round(m))} м`); $('cross').hidden = st !== 'boat'; if (st === 'boat') $('cross').firstElementChild.style.width = clamp((boat.p.z - 15) / (FAR - 15), 0, 1) * 100 + '%';
  const hp = foot ? P.hp : boat.hp; set('lifeName', (foot ? 'Здоровье ' : 'Лодка ') + Math.ceil(hp)); const bar = $('life').querySelector('.bar'); bar.firstElementChild.style.width = hp + '%'; bar.classList.toggle('low', hp < 35);
  set('mag', foot ? '∞' : Math.round(boat.boost * 100) + '%'); set('nade', foot ? `Гранаты: ${P.nades}` : touch ? 'Форсаж' : 'Форсаж: Shift');
  const ch = $('aim'), gap = 6 + (P.sp || 0) * 2.2 + P.rec * 7; ch.style.opacity = foot && P.hp > 0 ? 1 - P.aim : 0; const c = ch.children; c[0].style.left = gap + 'px'; c[1].style.left = -gap - 9 + 'px'; c[2].style.top = gap + 'px'; c[3].style.top = -gap - 9 + 'px';
  const red = foot ? clamp(P.red * .8 + clamp(.45 - P.hp / 100, 0, .45) * 1.2, 0, 1) : boat.flash * .7; $('hurt').style.opacity = red; grade.uniforms.hurt.value = red;
  if (touch) for (const b of $('pad').querySelectorAll('button')) { const k = b.dataset.k; b.hidden = k === 'pause' ? false : foot ? k === 'boost' : k !== 'boost'; }
}
function screen(title, text, main, cont) { $('menu').hidden = false; $('hud').hidden = true; $('pad').hidden = true; document.querySelector('h1').textContent = title; $('lead').textContent = text; $('go').textContent = main; $('cont').hidden = !cont; $('sea').hidden = S.stage !== 'menu' && S.stage !== 'win'; $('keys').hidden = S.stage === 'dead'; free = false; document.body.style.cursor = ''; if (locked) document.exitPointerLock(); }
function pause(on) { if (on === S.paused || S.stage === 'menu' || S.stage === 'win' || (S.stage === 'dead' && S.deadT > 1.4)) return; S.paused = on; if (on) { motor(false); boatLoop(false); screen('Пауза', 'Бой подождёт.', 'Продолжить', false); } else show(); }
function win() { const s = Math.round(S.time); screen('Берег достигнут', `Время ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. Убито врагов: ${S.kills}. Гибелей: ${S.deaths}.`, 'Сыграть ещё раз', false); }
function show() { $('menu').hidden = true; $('hud').hidden = false; $('pad').hidden = !touch; for (const k in hit) hit[k] = false; keys.fire = false; }
function start(fn) { initAudio(); setMuted(!$('snd').checked); show(); grab(); fn(); }
function fresh() { S.time = S.kills = S.deaths = 0; for (const b of world.barriers) { b.g.visible = true; for (const c of world.cols) if (c.tag === b.tag) c.on = true; } boat.reset(); }
$('go').onclick = () => { if (S.paused) return start(() => { S.paused = false; if (S.stage === 'boat') boatLoop(true); }); if (S.stage === 'dead') return start(retry); start(() => { fresh(); beginAt(0); }); };
$('cont').onclick = () => start(() => { const z = store.get('zone'); fresh(); if (z === 'boat') crossing(); else beginAt(clamp(+z || 0, 0, ZONES - 1)); });
$('sea').onclick = () => start(() => { fresh(); crossing(); });
$('gfx').value = gfx; $('gfx').onchange = e => { store.set('gfx', e.target.value); location.reload(); }; $('sens').value = sens; $('sens').oninput = e => { sens = +e.target.value; store.set('sens', sens); }; $('snd').onchange = e => setMuted(!e.target.checked);
document.addEventListener('visibilitychange', () => { if (document.hidden && playing()) pause(true); });

// --------------------------------------------------------------- Главный цикл
let last = 0, slow = 0, fast = 0, amb = 3;
function frame(now) { requestAnimationFrame(frame); const raw = Math.min((now - last) / 1000, .25); last = now; tune(raw); step(Math.min(raw, .05)); if (scale < .8) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = odd = !odd; } comp.render(); }
let odd = false;
// Подстройка чёткости под скорость компьютера
function tune(dt) { if (gfx === 'high' || document.hidden || S.stage === 'menu') return; slow = dt > 1 / 42 ? slow + dt : Math.max(0, slow - dt * .5); fast = dt < 1 / 56 ? fast + dt : 0; if (slow > 1.2 && scale > .5) { scale = Math.max(.5, scale - .12); slow = 0; fast = 0; resize(); } else if (fast > 14 && scale < 1) { scale = Math.min(1, scale + .08); fast = 0; resize(); } }
function step(dt) {
  inp.fwd = clamp((keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - T.sy, -1, 1); inp.side = clamp((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + T.sx, -1, 1); inp.sprint = keys.ShiftLeft || (onFoot() && T.sy < -.95);
  if (free && playing()) { const e = .06, s = 620 * dt; if (mx < e) inp.dx -= s; if (mx > 1 - e) inp.dx += s; if (my < e) inp.dy -= s * .6; if (my > 1 - e) inp.dy += s * .6; }
  if (took('KeyP') && S.stage !== 'menu') { if (S.paused) $('go').click(); else pause(true); } if (S.paused) { inp.dx = inp.dy = 0; return; }
  S.t += dt; const t = S.t;
  if (S.stage === 'menu') { const a = t * .045; cam.position.set(ZONE0 + 13 + Math.sin(a) * 5, 2.35 + Math.sin(a * 1.7) * .25, -14 + Math.cos(a) * 2); cam.lookAt(ZONE0 + 38, 2.5, 3); boat.tick(t, dt, inp, fx); for (const e of enemies) { e.pose(dt); } }
  else if (S.stage === 'win') { boat.tick(t, dt, { fwd: 0, side: 0 }, fx); P.yaw += dt * .06; idle = 0; boatCam(dt); }
  else {
    if (S.stage === 'dead') { S.deadT += dt; if (S.deadT > 1.5 && $('menu').hidden) screen(S.before === 'boat' ? 'Лодка потоплена' : 'Вы погибли', S.before === 'boat' ? 'Попробуйте ещё раз: меняйте курс, как только видите красный круг.' : 'Участок начнётся заново. Держитесь за мешками и лечитесь в укрытии.', 'Ещё раз', false); }
    if (onFoot()) { player(dt); if (S.stage !== 'dead') mission(dt); boat.tick(t, dt, { fwd: 0, side: 0 }, fx); } else { if (S.stage === 'boat') S.time += dt; sea(dt); boatCam(dt); }
    enemies = enemies.filter(e => e.tick(dt) || (dropFoe(e), false)); tickNades(dt); hud(dt);
  }
  grade.uniforms.dead.value = damp(grade.uniforms.dead.value, S.stage === 'dead' ? 1 : 0, 3, dt); inp.dx = inp.dy = 0;
  amb -= dt; if (amb < 0) { amb = rand(2.5, 6); const s = world.ships[Math.floor(rand(world.ships.length))], p = s.position.clone().add(V(rand(-30, 30), 12, 0)); fx.f.add({ p, v: V(), s0: 14, s1: 26, life: .2, c: [6, 3, 1.1], a: 1 }); if (cam.position.z < 60) { const q = V(cam.position.x + rand(-30, 100), 0, rand(38, 95)); fx.splash(q, 1.5); sfx('boom', q, .5); } }
  world.tick(t, dt, cam.position, fx); fx.tick(dt, cam.position); water.tick(t, cam.position); sky.mat.uniforms.t.value = t; sky.dome.position.copy(cam.position); const d = V(0, 0, -1).applyQuaternion(cam.quaternion); sky.follow(cam.position, d.x, d.z); listen(cam.position, Math.atan2(d.z, d.x)); grade.uniforms.t.value = t % 10;
}
async function boot() {
  let n = 0; const tick = async () => { n++; $('load').firstElementChild.style.width = Math.min(100, n / 20 * 100) + '%'; await new Promise(r => setTimeout(r, 0)); };
  mats = await makeMats(tick); world = new World(scene, mats, low); await world.build(tick); fx = new Fx(scene); rifle = thirdRifle(mats);
  gun = new ViewGun(mats); gun.root.visible = false; const holder = new THREE.Group(); holder.scale.setScalar(.35); holder.add(gun.root); cam.add(holder);
  const nt = mats._tex.sand.normalMap, wn = mats._tex.water = waterNoise(); void nt; water = makeWater(scene, wn); boat = new Boat(scene, mats, wn, rifle);
  const { Batch, M, rbox } = await import('./geo.js'), b = new Batch(); b.add('wood', rbox(.95, .42, .55, .02), 0x6f7a45, M([0, .22, 0]), null, .9); for (const s of [-.3, .3]) b.add('steel', rbox(.04, .44, .57, .004), 0x33352c, M([s, .22, 0])); b.add('paint', rbox(.34, .012, .1, .003), 0xc2211a, M([0, .435, 0])); b.add('paint', rbox(.1, .013, .34, .003), 0xc2211a, M([0, .435, 0])); b.add('paint', rbox(.44, .006, .44, .003), 0xe4ddcc, M([0, .43, 0])); boxModel = b.build(mats);
  // Группа у бункера для заставки
  for (const [x, z, y, k, m] of [[25, -11, 2.6, 'enemy', 0], [27.5, -7.4, 2.9, 'assault', 1], [33, -5.5, 2.2, 'enemy', 0]]) { const e = new Enemy(k, V(ZONE0 + x, 0, z), { p: V() }, false); e.yaw = y; e.mood = m ? 'run' : 'shoot'; e.sees = !m; enemies.push(e); e.m.s.aim = m ? .3 : .55; }
  resize(); await tick(); last = performance.now(); step(.016); await renderer.compileAsync(scene, cam); comp.render(); $('load').hidden = true; $('acts').hidden = $('opts').hidden = false; $('cont').hidden = !store.get('zone'); if (coarse) useTouch(); requestAnimationFrame(frame);
}
function waterNoise() { // нормали мелкой ряби в RG, пена в B
  const S = 256, h = new Float32Array(S * S), d = new Uint8Array(S * S * 4), f = noiseF(S); for (let i = 0; i < S * S; i++) h[i] = f[0][i]; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const g = (a, b) => h[((b + S) % S) * S + (a + S) % S], i = (y * S + x) * 4; d[i] = clamp(.5 + (g(x - 1, y) - g(x + 1, y)) * 3.4, 0, 1) * 255; d[i + 1] = clamp(.5 + (g(x, y - 1) - g(x, y + 1)) * 3.4, 0, 1) * 255; d[i + 2] = f[1][y * S + x] * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
import { fbm } from './util.js';
function noiseF(S) { const a = new Float32Array(S * S), b = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S; a[y * S + x] = (1 - Math.abs(fbm(u * 8, v * 8, 4, 8, 3) * 2 - 1)) * .7 + fbm(u * 16, v * 16, 3, 16, 8) * .4; const c = Math.abs(fbm(u * 7, v * 7, 4, 7, 12) * 2 - 1), e = fbm(u * 20, v * 20, 3, 20, 15); b[y * S + x] = clamp(1.05 - c * 3.1 + (e - .5) * .7, 0, 1); } return [a, b]; }
window.game = { S, P, CFG, cam, scene, renderer, get enemies() { return enemies; }, get boat() { return boat; }, get world() { return world; }, get fx() { return fx; }, get gun() { return gun; }, get shells() { return shells; }, keys, loopPlaying, step, crossing, beginAt, start, show, render: () => comp.render(), hurt, boom };
boot().catch(e => { console.error(e); $('load').innerHTML = ''; $('load').textContent = 'Не удалось запустить 3D. Откройте игру в свежем Chrome, Edge или Firefox и проверьте, что включено аппаратное ускорение.'; $('load').style.height = 'auto'; });
