// Случайные числа, шум, рельеф, волны и процедурные текстуры
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const angDiff = a => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + f() * (b - a);
  return f;
}

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Шум с периодом p, чтобы текстуры повторялись без швов
export function noise(x, y, p = 1 << 20, s = 1) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const m = v => ((v % p) + p) % p;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
  return lerp(lerp(hash(x0, y0, s), hash(x1, y0, s), ux), lerp(hash(x0, y1, s), hash(x1, y1, s), ux), uy);
}
export function fbm(x, y, oct = 4, p = 1 << 20, s = 1) {
  let a = 0.5, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) { sum += a * noise(x, y, p, s + i); n += a; a *= 0.5; x *= 2; y *= 2; p *= 2; }
  return sum / n;
}

// ------------------------------------------------------------ Рельеф (метры)
// x: вдоль берега, z: в сторону моря, y: вверх
export const ZONES = 6, ZONE0 = 30, ZLEN = 90;
export const PIER = ZONE0 + ZONES * ZLEN + 25;
export const FAR = 1400;
const craters = [];
{ const r = rng(4242); for (let i = 0; i < 52; i++) craters.push({ x: r.range(12, PIER - 14), z: r.range(-41, -5), r: r.range(2.6, 5), d: r.range(.45, .95) }); }
export { craters };

export function ground(x, z) {
  if (z > FAR * .5) {
    const d = z - FAR;
    if (d < 0) return Math.max(d * .06, -7);
    const n = fbm(x * .012, z * .012, 4, undefined, 9);
    return d * .05 + clamp((d - 46) * .55, 0, 46) * (.35 + n * 1.1) + n * Math.min(d / 20, 1.5);
  }
  const d = -z;
  if (d < 0) return Math.max(d * .06, -7);
  const n = fbm(x * .045, z * .045, 3, undefined, 3), k = Math.min(d / 12, 1);
  let h = d * .045 + ((n - .5) * 1.5 + Math.sin(x * .11 + z * .17) * .2) * k;
  const edge = 43 + (noise(x * .05, 7, undefined, 5) - .5) * 7;
  h += smooth(0, 16, d - edge) * (7 + 7 * fbm(x * .02, z * .03, 3, undefined, 11));
  for (const c of craters) {
    const q = ((x - c.x) ** 2 + (z - c.z) ** 2) / (c.r * c.r);
    if (q < 1.9) h += q < 1 ? -c.d * (1 - q) ** 1.5 + .18 * q * q : .18 * (1.9 - q) / .9;
  }
  return Math.max(h, Math.min(d * .05, .32));
}
export function groundN(x, z, e = .5) {
  return V(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize();
}

// Та же формула продублирована в шейдере воды
export const swash = t => .1 + .13 * Math.sin(t * .55);
export function wave(x, z, t) {
  const a = smooth(1, 40, z) * (1 - smooth(FAR - 40, FAR - 1, z)) * .9 + .1;
  return swash(t) * (1 - smooth(10, 60, z)) + a * (Math.sin(x * .11 + t * 1.0) * .17 + Math.sin(z * .16 - t * 1.35 + x * .03) * .24 + Math.sin((x * .7 + z) * .31 + t * 1.9) * .09);
}

// ------------------------------------------------------- Процедурные текстуры
export let aniso = 4;
export const setAniso = a => { aniso = a; };
export function pbr(size, bump, fn) {
  const h = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nr = new Uint8Array(size * size * 4), ro = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = fn(x / size, y / size);
    h[i] = o[0];
    for (let c = 0; c < 3; c++) col[i * 4 + c] = clamp(o[1 + c], 0, 1) * 255;
    col[i * 4 + 3] = 255;
    ro[i * 4] = 255; ro[i * 4 + 1] = clamp(o[4], 0, 1) * 255; ro[i * 4 + 2] = clamp(o[5] || 0, 0, 1) * 255; ro[i * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const g = (a, b) => h[((b + size) % size) * size + (a + size) % size];
    let nx = (g(x - 1, y) - g(x + 1, y)) * bump, ny = (g(x, y - 1) - g(x, y + 1)) * bump;
    const l = 1 / Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    nr[i] = (nx * l * .5 + .5) * 255; nr[i + 1] = (ny * l * .5 + .5) * 255; nr[i + 2] = (l * .5 + .5) * 255; nr[i + 3] = 255;
  }
  const tex = (d, srgb) => {
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: tex(col, true), normalMap: tex(nr), roughnessMap: tex(ro) };
}
