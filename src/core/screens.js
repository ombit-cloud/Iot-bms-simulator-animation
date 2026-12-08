import * as THREE from 'three';
import { $ } from './utils.js';

/* ============================== SCREENS: OLED + DASHBOARD ============================== */
const oledCanvas = document.createElement('canvas');
oledCanvas.width = 256;
oledCanvas.height = 128;
const oledTex = new THREE.CanvasTexture(oledCanvas);
oledTex.colorSpace = THREE.SRGBColorSpace;
oledTex.magFilter = THREE.NearestFilter;
const dashCanvas = $('#dashCanvas');
const dashTex = new THREE.CanvasTexture(dashCanvas);
dashTex.colorSpace = THREE.SRGBColorSpace;
dashTex.anisotropy = 8;

export { oledCanvas, oledTex, dashCanvas, dashTex };
