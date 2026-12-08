import * as THREE from 'three';

/* ============================== CORE ============================== */
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const DEG = Math.PI / 180;
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export { $, $$, V3, clamp, lerp, ease, easeOut, DEG, REDUCED };
