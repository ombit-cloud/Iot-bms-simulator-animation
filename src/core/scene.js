import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { $, DEG } from './utils.js';

const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);

const labelRenderer = new CSS2DRenderer({ element: $('#labels') });
labelRenderer.setSize(window.innerWidth, window.innerHeight);

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 2, 9000);
camera.position.set(0, 600, 900);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 40;
controls.maxDistance = 3200;
controls.maxPolarAngle = 88 * DEG;
controls.screenSpacePanning = true;

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

function makeBg(top, bottom) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, top);
  gr.addColorStop(1, bottom);
  g.fillStyle = gr;
  g.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const mainScene = new THREE.Scene();
mainScene.background = makeBg('#1a1f25', '#08090b');
mainScene.environment = envTex;
const labScene = new THREE.Scene();
labScene.background = makeBg('#171c22', '#07090b');
labScene.environment = envTex;

function addLights(scene, span) {
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1410, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff3e6, 2.1);
  key.position.set(-span * 0.55, span * 1.25, span * 0.8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -span;
  sc.right = span;
  sc.top = span;
  sc.bottom = -span;
  sc.near = 10;
  sc.far = span * 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.6;
  key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.7);
  rim.position.set(span, span * 0.6, -span);
  scene.add(rim);
  return { hemi, key, rim };
}
const mainLights = addLights(mainScene, 700);
const labLights = addLights(labScene, 900);

/* composer + outline */
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  samples: 4,
  type: THREE.HalfFloatType,
});
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const renderPass = new RenderPass(mainScene, camera);
composer.addPass(renderPass);
const outline = new OutlinePass(new THREE.Vector2(window.innerWidth, window.innerHeight), mainScene, camera);
outline.edgeStrength = 4;
outline.edgeGlow = 0.6;
outline.edgeThickness = 1.4;
outline.pulsePeriod = 0;
outline.visibleEdgeColor.set('#f2b878');
outline.hiddenEdgeColor.set('#5a3f22');
composer.addPass(outline);
const alertOutline = new OutlinePass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  mainScene,
  camera,
);
alertOutline.edgeStrength = 6;
alertOutline.edgeGlow = 1;
alertOutline.edgeThickness = 2;
alertOutline.pulsePeriod = 1.1;
alertOutline.visibleEdgeColor.set('#ff3b3b');
alertOutline.hiddenEdgeColor.set('#7a1010');
composer.addPass(alertOutline);
composer.addPass(new OutputPass());

function setActiveScene(scene) {
  renderPass.scene = scene;
  outline.renderScene = scene;
  alertOutline.renderScene = scene;
  outline.selectedObjects = [];
  alertOutline.selectedObjects = [];
}

window.addEventListener('resize', () => {
  const w = window.innerWidth,
    h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  labelRenderer.setSize(w, h);
  outline.setSize(w, h);
  alertOutline.setSize(w, h);
});

export {
  stage,
  renderer,
  labelRenderer,
  camera,
  controls,
  pmrem,
  envTex,
  makeBg,
  mainScene,
  labScene,
  addLights,
  mainLights,
  labLights,
  rt,
  composer,
  renderPass,
  outline,
  alertOutline,
  setActiveScene,
};
