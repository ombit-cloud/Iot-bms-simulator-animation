<div align="center">

# IoT BMS Viva Explorer

**An interactive 3D model and real-time simulation of an ESP32-based IoT Battery Management System for a 4S LiFePO4 pack.**

[![CI](https://github.com/ombit-cloud/Iot-bms-simulator-animation/actions/workflows/ci.yml/badge.svg)](https://github.com/ombit-cloud/Iot-bms-simulator-animation/actions/workflows/ci.yml)
[![Deploy](https://github.com/ombit-cloud/Iot-bms-simulator-animation/actions/workflows/deploy.yml/badge.svg)](https://github.com/ombit-cloud/Iot-bms-simulator-animation/actions/workflows/deploy.yml)
![three.js](https://img.shields.io/badge/three.js-r160-black?logo=threedotjs)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

### [▶ Live demo](https://ombit-cloud.github.io/Iot-bms-simulator-animation/)

![Final assembly on the presentation table](docs/final.jpg)

</div>

Built by **Om Sharma** to present an IoT-enabled BMS (B.Tech EEE major project) at the final-year viva. It shows every one of the
44 components in 3D, takes the enclosure apart, and simulates the electronics live: current flow, cell
balancing, CC-CV charging and seven protection faults, with the same telemetry the real ESP32 publishes over MQTT.

Every 3D model is generated in code from real component dimensions. There are no imported 3D files, images or
textures; PCB silkscreen, labels and screens are all drawn at runtime.

---

## Features

| View | What you can do |
| --- | --- |
| **1 · Component lab** | 44 parts on turntables, grouped by subsystem. Click one for specs, purpose, failure modes and a 20-second viva answer. Each has an **animated working principle** (e.g. the see-through PC817 optocoupler, the CC→CV charging curve, a fuse blowing) and labelled **terminals**. |
| **2 · Exploded view** | Animated explode/assemble of the full enclosure, transparent shell, internal wiring, and **subsystem isolation** (battery, measurement, protection, balancing, charging, logic power, UI). |
| **3 · Working simulation** | Live particle flows for power, ground, measurement, control and WiFi. Four operating modes (discharge, charging, balancing, fault) and **7 fault scenarios**: over-voltage, under-voltage, over-current, short circuit, over-temperature, sensor failure and an ESP32-crash fail-safe. Each fault plays out step by step: sensor → ESP32 → optocoupler → MOSFET → load → alarm → MQTT. |
| **4 · Final assembly** | The prototype on its display base with the adapter, LED demo load, laptop dashboard and QR card. Open the lid, turn the device, run demos in place. |
| **Guided presentation** | An 11-step auto-playing tour that drives the camera, the simulation and the info panels for a hands-free viva walkthrough. |
| **IoT dashboard** | An MQTT-style dashboard drawn on a canvas that also appears as a live texture on the 3D laptop screen. |

<table>
<tr>
<td><img src="docs/explode.jpg" alt="Exploded view"></td>
<td><img src="docs/sim-charge.jpg" alt="Charging simulation with CC-CV curve"></td>
</tr>
<tr>
<td><img src="docs/lab.jpg" alt="Component lab"></td>
<td><img src="docs/dashboard.jpg" alt="IoT dashboard"></td>
</tr>
</table>

## Technical highlights

- **Procedural 3D modelling.** Around 50 parametric part builders (ESP32 DevKit, ADS1115, INA226, XL4015,
  TO-220/TO-92 packages, 18650 cells, XT60, enclosure with real panel cut-outs…) built from three.js primitives,
  extrusions and merged geometries to keep draw calls low.
- **Runtime-generated textures.** PCB silkscreen, chip markings, resistor colour bands, the engraved front panel,
  the 128×64 OLED and the dashboard are all drawn with the Canvas 2D API and updated live.
- **Rendering pipeline.** PBR materials with a PMREM room environment, soft shadows, ACES tone mapping, an
  `EffectComposer` with two `OutlinePass`es (selection and a pulsing fault highlight), and CSS2D labels.
- **Signal-flow particle system.** Additive point sprites animated along Catmull-Rom/polyline curves that follow
  the actual wire geometry. Direction and speed follow the sign and size of the simulated current.
- **Battery model** ([`src/sim/battery-model.js`](src/sim/battery-model.js)), free of three.js and fully unit-tested:
  - LiFePO4 OCV-vs-SOC curve and internal-resistance terminal-voltage model
  - CC-CV charging (0.75 A / 14.40 V) with C/20 termination
  - Coulomb counting
  - Passive balancing rules (> 3.40 V, > 5 mV spread, at most 2 channels)
  - Protection limits with hysteresis and latching
- **State-machine fault sequencing** with a manual-reset rule: reset is refused while the fault condition persists.
- **Accessibility and responsiveness.** Respects `prefers-reduced-motion`, has keyboard focus styles and ARIA
  roles, and adapts the layout for tablets and phones.

## The hardware being modelled

| | |
| --- | --- |
| Pack | 4 × IFR18650 LiFePO4 in series. 12.8 V nominal, 1500 mAh (14.40 V full / 10.00 V empty) |
| Controller | ESP32 DevKit V1 running FreeRTOS: protection at 20 Hz on core 1, MQTT on core 0, EKF state-of-charge estimate |
| Measurement | ADS1115 16-bit ADC with 0.1 % dividers (cell voltages, ±3 mV target), INA226 + 10 mΩ shunt (current), 3 × DS18B20 |
| Protection | Back-to-back IRLZ44N MOSFETs driven through PC817 optocouplers, fail-safe 100 kΩ gate pull-downs, 5 A fuse |
| Balancing | Passive, 4 × (PC817 → 2N7000 → 33 Ω 1 W), about 110 mA bleed per cell |
| Charging | 19 V adapter → P-MOSFET switch → XL4015 CC-CV buck → Schottky diode, with a PWM voltage trim |
| IoT | JSON telemetry over MQTT to a dashboard (Mosquitto broker on a laptop for the demo) |

Values the reference design doesn't specify are tagged **illustrative** in the UI.

## Architecture

```mermaid
flowchart LR
  main[main.js<br/>render loop + init] --> modes[app/modes<br/>4 views + controls]
  main --> sim[sim/simulation<br/>state, faults, OLED, dashboard]
  sim --> model[sim/battery-model<br/>pure physics ✔ tested]
  main --> asm[assembly/<br/>enclosure + wiring]
  asm --> parts[models/parts<br/>procedural 3D parts]
  modes --> lab[app/lab<br/>component lab + demos]
  modes --> flows[app/flows<br/>particles + indicators]
  flows --> fx[effects/<br/>Flow, Heat, Rings]
  lab --> data[data/components<br/>44 dossiers]
  main --> tour[app/tour<br/>guided presentation]
  parts --> core[core/<br/>scene, materials, helpers]
```

```
src/
├── main.js                 entry: render loop and start-up
├── core/                   renderer, scenes, post-processing, materials, canvas-texture helpers
├── models/parts.js         parametric builders for every electronic part
├── assembly/assembly.js    enclosure, PCB placement, wiring harness, presentation table, explode logic
├── data/components.js      specs, how-it-works text and viva answers for all 44 components
├── sim/
│   ├── battery-model.js    pure battery and protection model (unit-tested)
│   └── simulation.js       simulation state machine, fault sequences, OLED and dashboard drawing
├── effects/effects.js      particle flow, heat shimmer and ring effects
├── app/                    modes, component lab + demos, info panel, picking, camera, guided tour
├── ui/log.js               event log toasts
└── styles/main.css
tests/battery-model.test.js 23 unit tests (Vitest)
```

## Getting started

Requires Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run lint
npm run build      # production build in dist/
npm run preview    # serve the production build
```

Open `/#lab`, `/#explode`, `/#sim` or `/#final` to start in a particular view.

## Deployment

Every push to `main` runs lint, tests and the build ([`ci.yml`](.github/workflows/ci.yml)), then publishes `dist/`
to GitHub Pages ([`deploy.yml`](.github/workflows/deploy.yml)). To turn it on, go to **Settings → Pages →
Build and deployment → Source** and choose **GitHub Actions**.

## Roadmap

- [ ] Drive the dashboard from a real MQTT broker over WebSockets (`mqtt.js`) when the hardware is online
- [ ] Port the remaining modules to TypeScript
- [ ] Add Playwright visual-regression tests for each view

## License

[MIT](LICENSE) © 2026 Om Sharma
