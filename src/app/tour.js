import { $, clamp } from '../core/utils.js';
import { MODE, layoutCallouts, markSimButtons, setMode } from './modes.js';
import { asm } from '../assembly/assembly.js';
import { SIM, clearCondition, resetFault, simSetMode, triggerFault } from '../sim/simulation.js';
import { cam } from './camera.js';
import { closeInfo, selectPartsByInfo } from './info.js';

/* ============================== GUIDED PRESENTATION ============================== */
const TOUR = [
  {
    t: 'Our project',
    mode: 'final',
    cam: 'finAll',
    sim: 'normal',
    text: 'Sir, this is our IoT-enabled battery management system for a 4S LiFePO4 pack, built on an ESP32. I will show you each part, how the subsystems work together, and how everything fits in the final prototype on this table.',
  },
  {
    t: 'The battery pack',
    mode: 'sim',
    cam: 'cells',
    sel: 'cell',
    text: 'Four IFR18650 LiFePO4 cells in series give 12.8 V nominal and 1500 mAh: 14.40 V when full and 10.00 V when empty. A 5 A fast-blow fuse is the first thing on the pack positive, and a backup LiFePO4 BMS board stays in series during development.',
  },
  {
    t: 'The ESP32 — the brain',
    mode: 'sim',
    cam: 'esp',
    sel: 'esp32',
    text: 'The ESP32 runs six FreeRTOS tasks. Protection runs 20 times a second on core 1; networking runs on core 0. Every output reaches the power side through an optocoupler, and if the ESP32 ever crashes, the pull-down resistors switch the pack off — it fails safe.',
  },
  {
    t: 'The measurement system',
    mode: 'sim',
    cam: 'meas',
    sel: 'ads1115',
    text: 'The ADS1115 reads the four cell nodes through 100 kΩ 0.1 % dividers to within about 3 mV. The INA226 measures pack current through a 10 mΩ shunt, and three DS18B20s measure two pack temperatures and the MOSFET heatsink. Blue particles show the measurement signals.',
  },
  {
    t: 'The protection system',
    mode: 'sim',
    cam: 'fets',
    sel: 'irlz44n',
    fetx: true,
    text: 'Two IRLZ44N MOSFETs sit back-to-back in the negative line: Q1 blocks charging, Q2 blocks discharging. Each is driven by a PC817 optocoupler with a 100 kΩ pull-down. One FET alone would still conduct through its body diode; two opposed diodes block both directions.',
  },
  {
    t: 'Cell balancing',
    mode: 'sim',
    cam: 'fets',
    sim: 'balance',
    sel: 'bleed',
    text: 'Here cell 3 is about 45 mV higher than the others. The ESP32 lights its optocoupler, the 2N7000 switches on and the 33 Ω resistor bleeds about 110 mA from that cell only, as heat, until all four match. Bleeds switch off briefly before every measurement.',
  },
  {
    t: 'Charging',
    mode: 'sim',
    cam: 'xl',
    sim: 'charge',
    sel: 'xl4015',
    text: 'The 19 V adapter feeds the P-channel switch, then the XL4015 CC-CV module, then the Schottky diode into the pack. It charges at a constant 0.75 A, then holds 14.40 V while the current tapers. The ESP32 can trim the voltage with PWM or cut the charger completely.',
  },
  {
    t: 'IoT monitoring',
    mode: 'sim',
    cam: 'simLaptop',
    sim: 'normal',
    sel: 'laptop',
    text: 'Every five seconds the ESP32 publishes a JSON message over MQTT. For the viva the broker runs locally on this laptop, so a campus network outage cannot break the demo. The dashboard shows cell voltages, current, SOC, temperatures and fault status live.',
  },
  {
    t: 'The assembled prototype',
    mode: 'final',
    cam: 'finAll',
    text: 'In the final build the cells sit on the left under the clear lid, the black PCB stands on brass standoffs on the right, and the hot parts — MOSFETs and bleed resistors — are at the back next to the vents. The engraved front panel carries the OLED, status LEDs, switch, reset button, fuse and the two XT60 connectors.',
  },
  {
    t: 'A fault, live',
    mode: 'sim',
    cam: 'simBox',
    sim: 'fault',
    scen: 'ot',
    trigger: 1.0,
    text: 'Now an over-temperature fault, as if we warmed the pack sensor with a hot-air gun. Watch: the sensor reading rises, the ESP32 detects it, the optocoupler LEDs go dark, both MOSFETs switch off, the LED load goes dark, the fault LED and buzzer come on, and the dashboard reports it.',
  },
  {
    t: 'Clear and reset',
    mode: 'sim',
    cam: 'simAll',
    action: 'recover',
    text: 'Once the pack has cooled below the recovery threshold, pressing RESET clears the latch. If the condition were still present, the reset would be refused. The FETs switch back on and the system returns to normal operation.',
  },
];
const tour = { on: false, i: 0, t: 0, auto: false, timers: [] };
function tourStep(i) {
  tour.timers.forEach(clearTimeout);
  tour.timers = [];
  tour.i = clamp(i, 0, TOUR.length - 1);
  tour.t = 0;
  const s = TOUR[tour.i];
  $('#tStep').textContent = `Step ${tour.i + 1} of ${TOUR.length}`;
  $('#tTitle').textContent = s.t;
  $('#tText').textContent = s.text;
  setMode(s.mode, { noCam: true, keepInfo: false, force: MODE !== s.mode });
  if (s.mode === 'final') {
    asm.lidTarget = 0;
    asm.turnTarget = 0;
  }
  if (s.sim) {
    if (s.scen) SIM.scen = s.scen;
    if (SIM.mode !== s.sim || s.sim === 'fault') simSetMode(s.sim);
    markSimButtons();
  }
  if (s.trigger) tour.timers.push(setTimeout(triggerFault, s.trigger * 1000));
  if (s.action === 'recover') {
    if (SIM.mode === 'fault') {
      clearCondition();
      tour.timers.push(setTimeout(() => resetFault(), 4200));
      tour.timers.push(
        setTimeout(() => {
          simSetMode('normal');
          markSimButtons();
        }, 7000),
      );
    } else {
      simSetMode('normal');
      markSimButtons();
    }
  }
  $('#fetx').hidden = !s.fetx;
  layoutCallouts();
  if (s.cam) cam(s.cam, 1.4);
  if (s.sel)
    tour.timers.push(
      setTimeout(() => {
        selectPartsByInfo(s.sel, false);
      }, 600),
    );
  else closeInfo();
}
function startTour() {
  tour.on = true;
  $('#tour').hidden = false;
  tourStep(0);
}
function stopTour() {
  if (!tour.on) return;
  tour.on = false;
  tour.auto = false;
  $('#tPlay').textContent = 'Auto ▷';
  tour.timers.forEach(clearTimeout);
  $('#tour').hidden = true;
  $('#fetx').hidden = true;
}
$('#btnTour').onclick = () => (tour.on ? stopTour() : startTour());
$('#tNext').onclick = () => {
  if (tour.i >= TOUR.length - 1) stopTour();
  else tourStep(tour.i + 1);
};
$('#tPrev').onclick = () => tourStep(tour.i - 1);
$('#tExit').onclick = stopTour;
$('#tPlay').onclick = () => {
  tour.auto = !tour.auto;
  $('#tPlay').textContent = tour.auto ? 'Pause ❚❚' : 'Auto ▷';
  tour.t = 0;
};
function updateTour(dt) {
  if (!tour.on) return;
  tour.t += dt;
  const dur = TOUR[tour.i].trigger || TOUR[tour.i].action ? 14 : 12;
  $('#tBar').style.width = (tour.auto ? clamp(tour.t / dur, 0, 1) * 100 : 0) + '%';
  if (tour.auto && tour.t > dur) {
    if (tour.i < TOUR.length - 1) tourStep(tour.i + 1);
    else {
      tour.auto = false;
      $('#tPlay').textContent = 'Auto ▷';
    }
  }
}

export { TOUR, tour, tourStep, startTour, stopTour, updateTour };
