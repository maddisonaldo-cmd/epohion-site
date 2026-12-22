// Весь звук синтезируется: выстрелы, взрывы, прибой, мотор
import { clamp, rand } from './util.js';
let ctx, out, rev, nb, engine, ear = { x: 0, y: 0, z: 0, yaw: 0 };
export let muted = false;

export function initAudio() {
  if (ctx) { ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 7;
    out = ctx.createGain(); out.gain.value = .8; out.connect(comp); comp.connect(ctx.destination);
    nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3.2); }
    rev = ctx.createConvolver(); rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = .5; rev.connect(rg); rg.connect(out);
    // Прибой и ветер
    for (const [f, q, g, r] of [[420, .4, .09, .09], [900, .5, .035, .13], [160, .6, .1, .05]]) {
      const n = noiseSrc(true), b = filt('bandpass', f, q), a = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      a.gain.value = g; l.frequency.value = r; lg.gain.value = g * .7; l.connect(lg); lg.connect(a.gain); l.start(); n.connect(b); b.connect(a); a.connect(out); n.start();
    }
  } catch (e) { ctx = null; }
}
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : .8; if (loopGain) loopGain.gain.value = m ? 0 : 1.75; }
export function listen(p, yaw) { ear.x = p.x; ear.y = p.y; ear.z = p.z; ear.yaw = yaw; }
const noiseSrc = loop => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = !!loop; s.loopStart = 0; return s; };
const filt = (t, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; };

function bus(p, vol, reach, wet) {
  const g = ctx.createGain(); let v = vol, pan = 0, cut = 18000;
  if (p) { const dx = p.x - ear.x, dz = p.z - ear.z, d = Math.hypot(dx, dz, p.y - ear.y); v /= 1 + (d / reach) ** 1.4; cut = 18000 / (1 + d / 55); const a = Math.atan2(dz, dx) - ear.yaw; pan = Math.sin(a) * clamp(d / 6, 0, .8); }
  if (v < .004) return null;
  g.gain.value = v; const f = filt('lowpass', cut), s = ctx.createStereoPanner(); s.pan.value = pan; g.connect(f); f.connect(s); s.connect(out);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; s.connect(w); w.connect(rev); }
  return g;
}
function burst(b, type, f0, f1, vol, dur, q = .7, at = 0) {
  const t = ctx.currentTime + at, n = noiseSrc(), f = filt(type, f0, q), g = ctx.createGain();
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); n.connect(f); f.connect(g); g.connect(b); n.start(t, Math.random() * 1.5); n.stop(t + dur);
}
function tone(b, type, f0, f1, vol, dur, at = 0) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 10), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(b); o.start(t); o.stop(t + dur);
}
const S = {
  shot(p, v = 1) { const b = bus(p, .55 * v, 40, .5); if (!b) return; burst(b, 'highpass', 1800, 900, .9, .05); burst(b, 'lowpass', 3800 * rand(.9, 1.1), 260, 1, .2); tone(b, 'sine', 165, 45, 1.1, .13); },
  enemy(p) { const b = bus(p, .7, 34, .9); if (!b) return; burst(b, 'bandpass', 1500 * rand(.85, 1.15), 300, 1.6, .16); tone(b, 'sine', 130, 40, .8, .1); },
  boom(p, v = 1) { const b = bus(p, 1.5 * v, 75, 1); if (!b) return; burst(b, 'lowpass', 1500, 60, 1.7, 1.5); burst(b, 'highpass', 900, 500, .5, .12); tone(b, 'sine', 95, 22, 1.7, .9); },
  splash(p) { const b = bus(p, .7, 60, .3); if (!b) return; burst(b, 'bandpass', 900, 300, 1, 1.1, .4); },
  reload() { const b = bus(null, .4); for (const [t, f] of [[.12, 2600], [.18, 1400], [.95, 1900], [1.02, 900], [1.42, 3000], [1.5, 1700]]) burst(b, 'bandpass', f, f * .6, 1.3, .05, 2, t); },
  empty() { burst(bus(null, .3), 'bandpass', 3000, 2000, 1, .03, 3); },
  mark(p, head) { const b = bus(null, .28); tone(b, 'triangle', head ? 1900 : 1150, head ? 1500 : 900, .9, .07); burst(b, 'highpass', 3000, 3000, .3, .02); },
  hurt() { const b = bus(null, .6); burst(b, 'lowpass', 700, 90, 1.2, .16); tone(b, 'sine', 90, 45, 1, .18); },
  pick() { const b = bus(null, .25); tone(b, 'triangle', 520, 540, .8, .12); tone(b, 'triangle', 780, 800, .8, .2, .1); },
  step(p, v = 1) { const b = bus(p, .14 * v, 10); if (b) burst(b, 'lowpass', 900 * rand(.7, 1.2), 200, 1, .11); },
  zip() { const b = bus(null, .35); burst(b, 'bandpass', 4200, 1500, 1, .09, 5); },
  whistle(p) { const b = bus(p, .3, 80, .2); if (b) tone(b, 'sine', 1700, 650, .8, 1.5); },
  metal(p) { const b = bus(p, .4, 25, .4); if (b) { tone(b, 'triangle', rand(1400, 2600), 900, .5, .12); burst(b, 'highpass', 3000, 2000, .5, .05); } }
};
export function sfx(name, p, v) { if (ctx && !muted) try { S[name](p, v); } catch (e) { /* звук не критичен */ } }
// Запись, которая без остановки играет на лодке
let loopBuf, loopOn = false, loopSrc = null, loopGain = null;
export function boatLoop(on) {
  loopOn = on; if (!ctx) return;
  if (on && !loopBuf) { loopBuf = fetch('sound/boat.wav').then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b)).then(b => { loopBuf = b; boatLoop(loopOn); }).catch(() => { loopBuf = null; }); return; }
  if (on && !loopSrc && loopBuf instanceof AudioBuffer) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = loopBuf; s.loop = true; g.gain.value = muted ? 0 : 1.75; loopGain = g; s.connect(g); g.connect(ctx.destination); /* мимо общего сжатия, иначе запись глохнет под взрывами */ s.start(); loopSrc = s; }
  if (!on && loopSrc) { loopSrc.stop(); loopSrc = null; }
}
export const loopPlaying = () => !!loopSrc;
export function motor(on, power = 0) {
  if (!ctx) return;
  if (on && !engine) {
    const g = ctx.createGain(), f = filt('lowpass', 420, 1.2), a = ctx.createOscillator(), b = ctx.createOscillator(), n = noiseSrc(true), ng = ctx.createGain();
    a.type = 'sawtooth'; b.type = 'square'; ng.gain.value = .35; g.gain.value = 0; a.connect(f); b.connect(f); n.connect(ng); ng.connect(f); f.connect(g); g.connect(out); a.start(); b.start(); n.start(); engine = { g, f, a, b, n };
  }
  if (!engine) return;
  const t = ctx.currentTime;
  if (!on) { const e = engine; engine = null; e.g.gain.setTargetAtTime(0, t, .15); setTimeout(() => { e.a.stop(); e.b.stop(); e.n.stop(); }, 900); return; }
  engine.a.frequency.setTargetAtTime(42 + power * 60, t, .15); engine.b.frequency.setTargetAtTime(21 + power * 30.4, t, .15); engine.f.frequency.setTargetAtTime(300 + power * 700, t, .15); engine.g.gain.setTargetAtTime(.05 + power * .045, t, .15);
}
