import './styles/main.css';
import { CAMS, cam, updateFly } from './app/camera.js';
import { camera, composer, controls, labScene, labelRenderer, mainScene, renderer } from './core/scene.js';
import {
  DEFAULT_CAM,
  MODE,
  bindControls,
  markSimButtons,
  setGhost,
  setIso,
  setMode,
  updateCallouts,
} from './app/modes.js';
import { buildLab, labLabelRenderer, labSel, selectLab, startDemo, updateDemo } from './app/lab.js';
import { downXY } from './app/info.js';
import { R, asm, buildAssembly, buildSetup, ext, updateAssembly } from './assembly/assembly.js';
import {
  SIM,
  clearCondition,
  drawDashboard,
  drawOLED,
  resetFault,
  simSetMode,
  simStep,
  triggerFault,
  updateSimUI,
} from './sim/simulation.js';
import { buildFlows, updateSimVisuals } from './app/flows.js';
import { updateTour } from './app/tour.js';
import { $, V3 } from './core/utils.js';

/* ============================== LOOP + INIT ============================== */
let last = performance.now(),
  frames = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateFly(dt);
  controls.update();
  if (MODE === 'lab') {
    if (labSel && !downXY) labSel.turn.rotation.y += dt * 0.3;
    updateDemo(dt);
  } else updateAssembly(dt);
  simStep(dt);
  const flowsOn = (MODE === 'sim' || MODE === 'final') && asm.turn < 0.02 && asm.explode < 0.02;
  updateSimVisuals(dt, flowsOn, MODE === 'sim' && camera.position.distanceTo(controls.target) < 620);
  if (MODE === 'sim') updateSimUI();
  updateCallouts();
  updateTour(dt);
  composer.render();
  if (MODE === 'lab') labLabelRenderer.render(labScene, camera);
  else labelRenderer.render(mainScene, camera);
  if (++frames === 3) {
    $('#loading').classList.add('done');
  }
  requestAnimationFrame(loop);
}
async function init() {
  bindControls();
  try {
    await Promise.race([
      Promise.all(
        [
          '500 20px "IBM Plex Mono"',
          '600 20px "IBM Plex Mono"',
          '600 20px "IBM Plex Sans"',
          '800 20px "Archivo"',
        ].map((f) => document.fonts.load(f)),
      ),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (e) {}
  $('#loadMsg').textContent = 'placing components…';
  await new Promise((r) => setTimeout(r, 20));
  buildAssembly();
  buildSetup();
  [ext.base, ext.qr, ext.plaque, ext.loadLabel].forEach((o) =>
    o.traverse((m) => {
      m.userData.pickInfo = 'base';
    }),
  );
  buildFlows();
  buildLab();
  drawOLED();
  drawDashboard();
  simSetMode('normal');
  markSimButtons();
  const h = (location.hash || '').slice(1);
  const start = ['lab', 'explode', 'sim', 'final'].includes(h) ? h : 'final';
  setMode(start, { force: true, noCam: true });
  const c = CAMS[DEFAULT_CAM[start]];
  camera.position.copy(c[0]).add(V3(160, 220, 380));
  controls.target.copy(c[1]);
  cam(DEFAULT_CAM[start], 2.2);
  requestAnimationFrame(loop);
}
// Debug handles for the browser console (dev server only).
if (import.meta.env.DEV)
  window.__bms = {
    renderer,
    SIM,
    setMode,
    cam,
    asm,
    selectLab,
    startDemo,
    simSetMode,
    simStep,
    triggerFault,
    clearCondition,
    resetFault,
    R,
    composer,
    labScene,
    mainScene,
    setIso,
    setGhost,
  };
init();
