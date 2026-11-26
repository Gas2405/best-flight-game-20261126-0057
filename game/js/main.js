// SKYWARD POST — the game itself: boot the renderer and world, then run
// the state machine (title attract loop → briefing → flying → debrief)
// around the flight model, the mission director, the HUD and the two
// cameras. Also poses the deterministic ?shot= scenes the screenshots
// are taken from, and the ?auto=1 relief-pilot mode the playtest uses.

import { VIEWS } from './config.js';
import { buildWorld } from './terrain.js';
import { buildAircraft } from './aircraft.js';
import { createFlightModel } from './flight-model.js';
import { createMissionDirector, MISSION_DEFS } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createCockpit } from './cockpit.js';
import { createCameraRig } from './camera.js';
import { createAutopilot } from './autopilot.js';

const THREE = window.THREE;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const autoMode = params.get('auto') === '1';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('scene-container').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 9000);
camera.position.set(0, 140, 1000);

const world = buildWorld(scene);
const aircraft = buildAircraft();
aircraft.group.rotation.order = 'YXZ';
scene.add(aircraft.group);

const flightModel = createFlightModel(world);
const director = createMissionDirector(scene, world, flightModel);
const input = createInput(window);
const audio = createAudio();
const hud = createHud();
const cockpit = createCockpit();
const rig = createCameraRig(camera, world);
const autopilot = createAutopilot(flightModel);

const overlays = {
  title: document.getElementById('title-screen'),
  briefing: document.getElementById('briefing-panel'),
  end: document.getElementById('end-panel'),
};

let gameState = 'title'; // title | briefing | flying | paused | ended | shot
let briefingMission = 0;
let endTimer = -1;
let crashPlayed = false;
let attractAngle = 0.6;
let pausedFrom = null;

function showOverlay(name) {
  overlays.title.classList.toggle('hidden', name !== 'title');
  overlays.briefing.classList.toggle('hidden', name !== 'briefing');
  overlays.end.classList.toggle('hidden', name !== 'end');
}

function setView(view) {
  rig.setView(view);
  aircraft.setCockpitMode(view === VIEWS.COCKPIT);
  cockpit.setVisible(view === VIEWS.COCKPIT && (gameState === 'flying' || gameState === 'shot' || gameState === 'paused'));
  document.body.classList.toggle('cockpit-on', view === VIEWS.COCKPIT);
}

// --- Title attract loop: the relief pilot circles Kestrel Cay. ---
function startAttract() {
  pausedFrom = null;
  world.setWeather('day');
  flightModel.setWeather('day');
  flightModel.placeAirborne({ x: 430, y: 150, z: 650, headingDeg: 90, speed: 44, throttle: 0.6, gearDown: false });
  attractAngle = Math.atan2(650 - 650, 430 - 0);
  autopilot.setTarget({ x: 0, y: 150, z: 220, speed: 44 });
  gameState = 'title';
  showOverlay('title');
  hud.hide();
  cockpit.setVisible(false);
}

function attractStep(dt) {
  const target = autopilot.step(dt);
  flightModel.step(dt, target);
  const s = flightModel.state;
  const dx = s.x - 0;
  const dz = s.z - 650;
  if (Math.hypot(dx, dz) > 620 || Math.hypot(dx, dz) < 200) {
    // Re-aim at the next point on the circle if she wanders off it.
    attractAngle = Math.atan2(dz, dx) + 0.55;
    autopilot.setTarget({ x: Math.cos(attractAngle) * 430, y: 150, z: 650 + Math.sin(attractAngle) * 430, speed: 44 });
  }
  if (s.crashed) startAttract();
}

// --- Mission flow ---
function showBriefing(missionIndex) {
  briefingMission = missionIndex;
  const def = MISSION_DEFS[missionIndex];
  document.getElementById('brief-kicker').textContent = def.kicker;
  document.getElementById('brief-title').textContent = def.title;
  document.getElementById('brief-body').textContent = def.brief;
  gameState = 'briefing';
  showOverlay('briefing');
}

function launchMission(missionIndex, keepScore) {
  pausedFrom = null;
  director.start(missionIndex, keepScore);
  crashPlayed = false;
  endTimer = -1;
  gameState = 'flying';
  showOverlay(null);
  hud.show();
  setView(rig.view);
  rig.snapBehind(flightModel.state);
}

function showEnd() {
  const outcome = director.outcome;
  const kicker = document.getElementById('end-kicker');
  const title = document.getElementById('end-title');
  const body = document.getElementById('end-body');
  const primary = document.getElementById('btn-primary');
  const retry = document.getElementById('btn-retry');
  if (pausedFrom) {
    kicker.textContent = 'PAUSED';
    title.textContent = 'Holding Pattern';
    body.textContent = 'The mail waits. Press P or the button below to fly on.';
    primary.textContent = 'RESUME';
    retry.classList.add('hidden');
  } else if (outcome && outcome.success && director.isLastMission) {
    kicker.textContent = 'CAMPAIGN COMPLETE';
    title.textContent = 'The Mail Got Through';
    body.textContent = `${outcome.lines.join(' ')} Campaign total: ${director.totalScore} points. Kestrel Cay salutes its post pilot.`;
    primary.textContent = 'BACK TO TITLE';
    retry.classList.remove('hidden');
    retry.textContent = 'REFLY THE STORM';
  } else if (outcome && outcome.success) {
    kicker.textContent = 'MISSION COMPLETE';
    title.textContent = outcome.headline;
    body.textContent = outcome.lines.join(' ');
    primary.textContent = 'NEXT MISSION';
    retry.classList.remove('hidden');
    retry.textContent = 'REFLY MISSION';
  } else {
    kicker.textContent = 'SORTIE FAILED';
    title.textContent = outcome ? outcome.headline : 'Down';
    body.textContent = outcome ? outcome.lines.join(' ') : '';
    primary.textContent = 'REFLY MISSION';
    retry.classList.add('hidden');
  }
  gameState = pausedFrom ? 'paused' : 'ended';
  showOverlay('end');
}

document.getElementById('btn-fly').addEventListener('click', () => { audio.unlock(); showBriefing(0); });
document.getElementById('btn-launch').addEventListener('click', () => {
  audio.unlock();
  launchMission(briefingMission, briefingMission > 0);
});
document.getElementById('btn-primary').addEventListener('click', () => {
  audio.unlock();
  if (pausedFrom) {
    pausedFrom = null;
    gameState = 'flying';
    showOverlay(null);
    return;
  }
  const outcome = director.outcome;
  if (outcome && outcome.success && !director.isLastMission) showBriefing(director.missionIndex + 1);
  else if (outcome && outcome.success && director.isLastMission) startAttract();
  else launchMission(director.missionIndex, true);
});
document.getElementById('btn-retry').addEventListener('click', () => {
  audio.unlock();
  launchMission(director.missionIndex, true);
});
document.getElementById('btn-title').addEventListener('click', () => { audio.unlock(); startAttract(); });

// --- Shot scenes: deterministic poses for the screenshots. ---
function setupShot(name) {
  hud.show();
  showOverlay(null);
  gameState = 'shot';
  if (name === 'cover') {
    director.start(0, false);
    flightModel.placeAirborne({ x: 120, y: 128, z: 500, headingDeg: 30, pitchDeg: 2, rollDeg: 17, speed: 47, throttle: 0.66, gearDown: false });
    autopilot.setTarget({ x: 330, y: 130, z: 180, speed: 47 });
    setView(VIEWS.CHASE);
  } else if (name === 'cockpit') {
    director.start(1, false);
    director.completeGuides();
    const runway = world.runways.find((r) => r.id === 'far');
    const rad = (runway.headingDeg * Math.PI) / 180;
    flightModel.placeAirborne({
      x: runway.cx - Math.sin(rad) * 660 + 4,
      y: runway.elev + 52,
      z: runway.cz + Math.cos(rad) * 660,
      headingDeg: runway.headingDeg, speed: 31, throttle: 0.32, gearDown: true,
    });
    autopilot.setApproach(runway);
    setView(VIEWS.COCKPIT);
  } else if (name === 'storm') {
    director.start(2, false);
    flightModel.placeAirborne({ x: -640, y: 165, z: -300, headingDeg: 318, pitchDeg: -1, rollDeg: -9, speed: 45, throttle: 0.6, gearDown: false, fuel: 38 });
    autopilot.setTarget({ x: -880, y: 160, z: -560, speed: 45 });
    setView(VIEWS.CHASE);
  } else if (name === 'landing') {
    director.start(1, false);
    director.completeGuides();
    const runway = world.runways.find((r) => r.id === 'far');
    const rad = (runway.headingDeg * Math.PI) / 180;
    flightModel.placeAirborne({
      x: runway.cx - Math.sin(rad) * 470,
      y: runway.elev + 33,
      z: runway.cz + Math.cos(rad) * 470,
      headingDeg: runway.headingDeg, pitchDeg: -3, speed: 30, throttle: 0.3, gearDown: true,
    });
    autopilot.setApproach(runway);
    setView(VIEWS.CHASE);
  }
  rig.snapBehind(flightModel.state);
}

// --- Per-frame ---
function handlePressedKeys() {
  for (const code of input.drainPressed()) {
    if (code === 'KeyM') audio.setMuted(!audio.muted);
    if (gameState === 'flying' || gameState === 'shot') {
      if (code === 'KeyC') setView(rig.toggle());
      if (code === 'KeyG' && !flightModel.state.crashed) {
        flightModel.state.gearDown = !flightModel.state.gearDown;
        audio.play('gear');
      }
      if (code === 'KeyP' && gameState === 'flying') {
        pausedFrom = 'flying';
        showEnd();
      }
    } else if (gameState === 'paused' && code === 'KeyP') {
      pausedFrom = null;
      gameState = 'flying';
      showOverlay(null);
    } else if (gameState === 'title' && code === 'Enter') {
      audio.unlock();
      showBriefing(0);
    } else if (gameState === 'briefing' && code === 'Enter') {
      audio.unlock();
      launchMission(briefingMission, briefingMission > 0);
    } else if (gameState === 'ended' && (code === 'KeyR' || code === 'Enter')) {
      audio.unlock();
      document.getElementById('btn-primary').click();
    }
  }
}

function syncAircraft(dt, controls) {
  const s = flightModel.state;
  aircraft.group.position.set(s.x, s.y, s.z);
  aircraft.group.rotation.set(s.pitch, -s.heading, -s.roll);
  const rpm = s.fuel <= 0 && !s.onGround ? 0.22 : 0.15 + s.throttle * 0.85;
  aircraft.update(dt, {
    rpm: s.crashed ? 0 : rpm,
    pitchIn: controls ? controls.pitchIn : 0,
    rollIn: controls ? controls.rollIn : 0,
    gearDown: s.gearDown,
    elapsed: s.elapsed,
  });
}

// The relief pilot's control computation, shared by the frame loop and
// the playtest handle below: aim at the director's current target, or
// fly the approach when the target is a runway.
function autoControls(dt) {
  const target = director.currentTarget();
  if (target && target.kind === 'runway') autopilot.setApproach(target.runway);
  else if (target) autopilot.setTarget({ x: target.x, y: target.y, z: target.z, speed: target.kind === 'ring' ? 46 : 44 });
  return autopilot.step(dt);
}

const clock = new THREE.Clock();

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  handlePressedKeys();
  if (input.interacted) audio.unlock();

  let controls = null;
  if (gameState === 'title' || gameState === 'briefing') {
    attractStep(dt);
  } else if (gameState === 'flying' || gameState === 'shot') {
    if (autoMode || gameState === 'shot') {
      controls = autoControls(dt);
    } else {
      controls = input.readControls();
    }
    flightModel.step(dt, controls);
    director.update(dt);
    for (const event of director.drainEvents()) {
      if (event.type === 'popup') hud.popup(event.text);
      if (event.type === 'sound') audio.play(event.name);
    }
    if (flightModel.state.crashed && !crashPlayed) {
      crashPlayed = true;
      audio.play('crash');
    }
    hud.update(flightModel.state, director, rig.view);
    if (director.finished && endTimer < 0) endTimer = 1.4;
    if (endTimer > 0) {
      endTimer -= dt;
      if (endTimer <= 0 && gameState !== 'shot') showEnd();
    }
  }
  syncAircraft(dt, controls);
  rig.update(dt, flightModel.state, input.lookOffset());
  input.decayLook(dt);
  world.update(dt, elapsed, camera.position);
  audio.update(flightModel.state);
  cockpit.draw(flightModel.state);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Boot: a shot scene, an autopilot demo, or the title attract loop.
if (shotName) setupShot(shotName);
else if (autoMode) {
  launchMission(0, false);
} else {
  startAttract();
}
frame();
setTimeout(() => { window.__SHOT_READY = true; }, 900);

// Handle for the automated playtest: read state, start missions, step
// the simulation directly (headless browsers render too slowly for
// real-time flight), and force the crash the game-over path needs.
window.SKYWARD_POST = {
  state: flightModel.state,
  director,
  flightModel,
  startMission(i) { launchMission(i, false); },
  stepWith(controls, seconds) {
    const sub = 1 / 30;
    const steps = Math.round(seconds / sub);
    for (let i = 0; i < steps; i += 1) {
      flightModel.step(sub, controls);
      director.update(sub);
    }
  },
  fastForward(seconds) {
    const sub = 1 / 30;
    const steps = Math.round(seconds / sub);
    for (let i = 0; i < steps; i += 1) {
      flightModel.step(sub, autoControls(sub));
      director.update(sub);
    }
  },
  forceCrash() {
    const s = flightModel.state;
    flightModel.placeAirborne({ x: s.x, y: Math.max(26, s.y * 0.4), z: s.z, headingDeg: (s.heading * 180) / Math.PI, pitchDeg: -38, speed: 62, throttle: 0.8 });
  },
  get gameState() { return gameState; },
};
