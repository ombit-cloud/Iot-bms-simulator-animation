import * as THREE from 'three';
import { R, asm, ext, refreshLooks } from '../assembly/assembly.js';
import { $, $$ } from '../core/utils.js';
import { cam } from './camera.js';
import {
  SCEN,
  SIM,
  clearCondition,
  drawCCCV,
  drawDashboard,
  resetFault,
  simSetMode,
  triggerFault,
} from '../sim/simulation.js';
import { clearTerms, labLabelRenderer, labOverview, stopDemo } from './lab.js';
import { closeInfo } from './info.js';
import { alertOutline, camera, labScene, mainLights, mainScene, setActiveScene } from '../core/scene.js';
import { stopTour } from './tour.js';

/* ============================== MODES ============================== */
let MODE = null;
const DEFAULT_CAM = { lab: 'lab', explode: 'explode', sim: 'simAll', final: 'finAll' };
function setGhost(on) {
  asm.ghost = on;
  $('#btnGhost').setAttribute('aria-pressed', on);
  refreshLooks();
}
function setIso(k) {
  asm.iso = k;
  $$('#isoChips .chip').forEach((c) =>
    c.setAttribute('aria-pressed', String((c.dataset.k || null) === (k || null))),
  );
  refreshLooks();
}
function setMode(m, o = {}) {
  if (MODE === m && !o.force) {
    if (!o.noCam) cam(DEFAULT_CAM[m]);
    return;
  }
  const prev = MODE;
  MODE = m;
  $$('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
  $$('#dock [data-for]').forEach((s) => (s.hidden = s.dataset.for !== m));
  $('#faultCard').hidden = !(m === 'sim' && SIM.mode === 'fault');
  stopDemo();
  clearTerms();
  if (!o.keepInfo) closeInfo();
  const lab = m === 'lab';
  setActiveScene(lab ? labScene : mainScene);
  $('#labels').style.display = lab ? 'none' : '';
  labLabelRenderer.domElement.style.display = lab ? '' : 'none';
  $('#legend').hidden = !(m === 'sim' || m === 'final');
  alertOutline.selectedObjects = [];
  if (!lab) {
    const showTable = m !== 'explode';
    [ext.table, ext.base, ext.qr, ext.plaque, ext.laptop, ext.loadLabel, ext.mains].forEach(
      (o) => (o.visible = showTable),
    );
    ext.stage.visible = !showTable;
    ext.grid.visible = !showTable;
    R.lidPart.obj.visible = m !== 'sim';
    if (m !== 'explode') {
      asm.explodeTarget = 0;
      setIso(null);
      setGhost(false);
    }
    if (m !== 'final') {
      asm.turnTarget = 0;
      asm.lidTarget = 0;
      $('#lidLbl').textContent = 'Open the lid';
      $('#turnLbl').textContent = 'Turn the device around';
    }
    if (m === 'explode') {
      asm.turnTarget = 0;
      asm.lidTarget = 0;
    }
    mainLights.key.shadow.camera.updateProjectionMatrix();
  }
  if (m === 'sim' && (prev === 'lab' || prev === null)) {
    /* keep running */
  }
  if (!o.noCam) cam(DEFAULT_CAM[m]);
  layoutCallouts();
  try {
    history.replaceState(null, '', '#' + m);
  } catch (e) {}
}
function markSimButtons() {
  $$('[data-sim]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sim === SIM.mode)));
  $('#faultCard').hidden = !(MODE === 'sim' && SIM.mode === 'fault');
  $$('#scenList button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === SIM.scen)));
  $('#clearLbl').textContent = SCEN[SIM.scen].clear;
  $('#scenNote').textContent =
    SCEN[SIM.scen].note +
    ' The detection → trip steps are slowed down so each one can be seen; the firmware acts within one 50 ms protection cycle. Trip limits are illustrative unless stated in the guide.';
}
function onSimModeCam(m) {
  if (MODE !== 'sim') return;
  if (m === 'charge') cam('xl');
  else if (m === 'balance') cam('fets');
  else if (m === 'fault') cam('simBox');
  else cam('simAll');
  $('#fetx').hidden = m !== 'fault' || $('#fetx').hidden;
}

/* Wire up every DOM control. Called once from main.js after the scene is built. */
function bindControls() {
  $$('#tabs button').forEach(
    (b) =>
      (b.onclick = () => {
        stopTour();
        setMode(b.dataset.mode);
      }),
  );
  $('#btnReset').onclick = () => {
    if (MODE === 'lab') labOverview();
    else {
      closeInfo();
      setIso(null);
      if (MODE === 'explode') {
        asm.explodeTarget = 0;
        setGhost(false);
      }
      cam(DEFAULT_CAM[MODE]);
    }
  };
  $('#labOverview').onclick = labOverview;
  $('#dockToggle').onclick = () => $('#dock').classList.toggle('collapsed');

  /* explode controls */
  $('#btnExplode').onclick = () => {
    asm.explodeTarget = 1;
    closeInfo();
    cam('explode');
  };
  $('#btnAssemble').onclick = () => {
    asm.explodeTarget = 0;
  };
  $('#btnGhost').onclick = () => setGhost(!asm.ghost);
  $('#btnWires').onclick = () => {
    asm.wiresOn = !asm.wiresOn;
    $('#btnWires').setAttribute('aria-pressed', asm.wiresOn);
  };
  const ISO = [
    [null, 'All'],
    ['battery', 'Battery'],
    ['pcb', 'PCB'],
    ['measure', 'Measurement'],
    ['protect', 'Protection'],
    ['balance', 'Balancing'],
    ['charge', 'Charging'],
    ['power', 'Logic power'],
    ['ui', 'User interface'],
    ['enclosure', 'Enclosure'],
  ];
  ISO.forEach(([k, n]) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = n;
    if (k) b.dataset.k = k;
    b.setAttribute('aria-pressed', String(!k));
    b.onclick = () => setIso(k);
    $('#isoChips').appendChild(b);
  });

  /* sim controls */
  $$('[data-sim]').forEach(
    (b) =>
      (b.onclick = () => {
        simSetMode(b.dataset.sim);
        markSimButtons();
        onSimModeCam(b.dataset.sim);
      }),
  );
  Object.entries(SCEN).forEach(([k, s]) => {
    const b = document.createElement('button');
    b.dataset.s = k;
    b.textContent = s.name;
    b.onclick = () => {
      SIM.scen = k;
      simSetMode('fault');
      markSimButtons();
    };
    $('#scenList').appendChild(b);
  });
  $('#btnTrigger').onclick = triggerFault;
  $('#btnClear').onclick = clearCondition;
  $('#btnResetFault').onclick = resetFault;
  $('#btnWhyFet').onclick = () => {
    $('#fetx').hidden = !$('#fetx').hidden;
    layoutCallouts();
  };
  $('#fetxClose').onclick = () => {
    $('#fetx').hidden = true;
  };
  $('#tgLoad').onchange = (e) => {
    SIM.loadOn = e.target.checked;
  };
  $$('[data-cam]').forEach((b) => (b.onclick = () => cam(b.dataset.cam)));
  $$('[data-open="dash"]').forEach(
    (b) =>
      (b.onclick = () => {
        drawDashboard();
        $('#dashModal').hidden = false;
      }),
  );
  $('#dashClose').onclick = () => ($('#dashModal').hidden = true);
  $('#dashModal').onclick = (e) => {
    if (e.target.id === 'dashModal') $('#dashModal').hidden = true;
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $('#dashModal').hidden = true;
    }
  });

  /* final controls */
  $('#btnLid').onclick = () => {
    asm.lidTarget = asm.lidTarget ? 0 : 1;
    $('#lidLbl').textContent = asm.lidTarget ? 'Close the lid' : 'Open the lid';
  };
  $('#btnTurn').onclick = () => {
    asm.turnTarget = asm.turnTarget ? 0 : 1;
    $('#turnLbl').textContent = asm.turnTarget ? 'Turn it back to the front' : 'Turn the device around';
    if (asm.turnTarget) cam('finAll');
  };
  $('#btnToExplode').onclick = () => {
    setMode('explode');
    setTimeout(() => {
      asm.explodeTarget = 1;
    }, 400);
  };
  $$('[data-final]').forEach(
    (b) =>
      (b.onclick = () => {
        const m = b.dataset.final;
        if (m === 'fault') {
          SIM.scen = 'ot';
          simSetMode('fault');
          setTimeout(triggerFault, 900);
          cam('finFront');
        } else {
          simSetMode(m);
          if (m === 'charge') cam('finAll');
        }
        markSimButtons();
      }),
  );
  document.querySelector('[data-cam="finTop"]').onclick = () => {
    asm.lidTarget = 1;
    $('#lidLbl').textContent = 'Close the lid';
    cam('finTop');
  };
}

/* callouts */
const _pv = new THREE.Vector3();
function layoutCallouts() {
  const f = $('#fetx');
  if (!f.hidden) {
    const right = $('#info').hidden ? 16 : 420;
    f.style.left = Math.max(290, window.innerWidth - right - 340) + 'px';
    f.style.top = (window.innerWidth < 860 ? 120 : 70) + 'px';
  }
}
window.addEventListener('resize', layoutCallouts);
function updateCallouts() {
  const ccv = $('#ccv');
  const want = (MODE === 'sim' || MODE === 'final') && SIM.base === 'charge' && asm.turn < 0.02;
  if (want) {
    R.xl4015.getWorldPosition(_pv);
    _pv.y += 34;
    _pv.project(camera);
    const vis = _pv.z < 1 && Math.abs(_pv.x) < 1.1 && Math.abs(_pv.y) < 1.1;
    ccv.hidden = !vis;
    if (vis) {
      ccv.style.left = ((_pv.x + 1) / 2) * window.innerWidth + 'px';
      ccv.style.top = ((1 - _pv.y) / 2) * window.innerHeight - 8 + 'px';
      drawCCCV();
    }
  } else ccv.hidden = true;
  // FET explainer animation
  const f = $('#fetx');
  if (!f.hidden) {
    const st = ((performance.now() / 2800) | 0) % 3;
    if (st !== f._st) {
      f._st = st;
      const arrow = $('#fArrow'),
        t = $('#fTxt');
      if (st === 0) {
        arrow.setAttribute('d', 'M20 128 L290 128');
        arrow.setAttribute('stroke', '#3ddc84');
        t.textContent = 'Both ON: the pack can charge and discharge';
        $('#fq1 rect').setAttribute('stroke', '#3ddc84');
        $('#fq2 rect').setAttribute('stroke', '#3ddc84');
      }
      if (st === 1) {
        arrow.setAttribute('d', 'M290 128 L20 128');
        arrow.setAttribute('stroke', '#ffab2e');
        t.textContent = 'Only Q2 OFF: discharge blocked, charge still flows via its diode';
        $('#fq1 rect').setAttribute('stroke', '#3ddc84');
        $('#fq2 rect').setAttribute('stroke', '#ff3b3b');
      }
      if (st === 2) {
        arrow.setAttribute('d', 'M20 128 L120 128');
        arrow.setAttribute('stroke', '#ff3b3b');
        t.textContent = 'Both OFF: the body diodes oppose, no current either way';
        $('#fq1 rect').setAttribute('stroke', '#ff3b3b');
        $('#fq2 rect').setAttribute('stroke', '#ff3b3b');
      }
    }
  }
}

export {
  MODE,
  DEFAULT_CAM,
  setGhost,
  setIso,
  setMode,
  markSimButtons,
  onSimModeCam,
  bindControls,
  _pv,
  layoutCallouts,
  updateCallouts,
};
