// SKYWARD POST — the flight model. An arcade-honest simulation: throttle
// and turn discipline matter because the wing stalls when slow, the
// airframe stresses when fast, turns bleed speed, and every touchdown is
// judged — sink rate, gear, runway, centreline — the moment it happens.
// Weather gusts (mission 3) push the aeroplane around through the same
// code path as the controls, so a gusty approach feels like one.

import { PLANE, WORLD } from './config.js';

const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Creates the model. world is the terrain handle (heightAt, groundInfo).
export function createFlightModel(world) {
  const state = {
    x: 0, y: 0, z: 0, // position, metres; y is altitude above the sea
    heading: 0, // radians, compass: 0 = north (-Z), clockwise
    pitch: 0, // radians, nose up positive
    roll: 0, // radians, right wing down positive
    speed: 0, // m/s along the flight direction
    vy: 0, // m/s vertical, up positive
    throttle: 0, // 0..1
    gearDown: true,
    onGround: true,
    airborne: false, // has left the ground since the last touchdown
    fuel: PLANE.startFuel,
    damage: 0, // 0..100, at 100 the sortie is over
    stress: 0, // overspeed stress, decays when back under the limit
    stalled: false,
    crashed: false,
    crashReason: '',
    touchdown: null, // filled once per landing: the verdict object
    elapsed: 0,
    gustPhase: Math.random() * 40,
  };

  let weather = 'day';
  let lastGroundY = 0;

  // Places the aeroplane on a runway threshold, lined up, engine idling.
  function placeOnRunway(runway, fuelPercent) {
    const rad = runway.headingDeg * DEG;
    const fx = Math.sin(rad);
    const fz = -Math.cos(rad);
    const back = runway.length / 2 - 26;
    state.x = runway.cx - fx * back;
    state.z = runway.cz - fz * back;
    state.y = runway.elev + PLANE.gearHeight;
    state.heading = rad;
    state.pitch = 0;
    state.roll = 0;
    state.speed = 0;
    state.vy = 0;
    state.throttle = 0;
    state.gearDown = true;
    state.onGround = true;
    state.airborne = false;
    state.fuel = fuelPercent === undefined ? PLANE.startFuel : fuelPercent;
    state.damage = 0;
    state.stress = 0;
    state.stalled = false;
    state.crashed = false;
    state.crashReason = '';
    state.touchdown = null;
    state.elapsed = 0;
    lastGroundY = runway.elev;
  }

  // Poses the aeroplane mid-flight; used by briefings, shots and tests.
  function placeAirborne(pose) {
    state.x = pose.x;
    state.y = pose.y;
    state.z = pose.z;
    state.heading = (pose.headingDeg || 0) * DEG;
    state.pitch = (pose.pitchDeg || 0) * DEG;
    state.roll = (pose.rollDeg || 0) * DEG;
    state.speed = pose.speed === undefined ? PLANE.cruiseSpeed : pose.speed;
    state.vy = 0;
    state.throttle = pose.throttle === undefined ? 0.62 : pose.throttle;
    state.gearDown = pose.gearDown === undefined ? true : pose.gearDown;
    state.onGround = false;
    state.airborne = true;
    state.crashed = false;
    state.crashReason = '';
    state.touchdown = null;
    if (pose.fuel !== undefined) state.fuel = pose.fuel;
    if (pose.damage !== undefined) state.damage = pose.damage;
  }

  function crash(reason) {
    if (state.crashed) return;
    state.crashed = true;
    state.crashReason = reason;
    state.damage = 100;
  }

  // Judges a touchdown the instant the wheels meet the ground.
  function judgeTouchdown(ground) {
    const sink = -state.vy;
    const info = {
      runway: ground.onRunway,
      centreline: ground.centreline,
      sink,
      speed: state.speed,
      gearDown: state.gearDown,
      quality: 'firm',
      damageDealt: 0,
      crashed: false,
    };
    if (!state.gearDown) {
      info.quality = 'belly';
      info.damageDealt = 34;
      if (sink > 3.4 || state.speed > 44) {
        info.crashed = true;
        crash('She came down with the gear up and broke apart on the ground.');
      }
    } else if (sink > 7.5) {
      info.crashed = true;
      crash('The arrival was far too hard — the undercarriage gave way.');
    } else if (sink > 4.6) {
      info.quality = 'hard';
      info.damageDealt = 16;
    } else if (sink > 2.6) {
      info.quality = 'firm';
      info.damageDealt = 4;
    } else if (sink > 1.2) {
      info.quality = 'good';
    } else {
      info.quality = 'greased';
    }
    if (!ground.onRunway && ground.height > 1) {
      // Off-field on rough island ground: always costs something.
      info.damageDealt += 10;
      if (sink > 3.6) {
        info.crashed = true;
        crash('Down on rough ground away from any strip — the mail sacks survived, the aeroplane did not.');
      }
    }
    if (ground.height <= 0.4 && !ground.onRunway) {
      info.crashed = true;
      crash('Into the sea. The mail floats; the aeroplane does not.');
    }
    state.damage = Math.min(100, state.damage + info.damageDealt);
    if (state.damage >= 100 && !info.crashed) {
      info.crashed = true;
      crash('The airframe had taken all the punishment it could.');
    }
    state.touchdown = info;
    return info;
  }

  // Advances the simulation. controls: { pitchIn, rollIn, rudderIn,
  // throttleDelta, brake } with stick inputs in -1..1.
  function step(dt, controls) {
    if (state.crashed) return;
    state.elapsed += dt;
    const t = state.elapsed + state.gustPhase;

    // Throttle and fuel.
    state.throttle = clamp(state.throttle + (controls.throttleDelta || 0) * dt, 0, 1);
    const burn = PLANE.fuelBurnIdle + (PLANE.fuelBurnFull - PLANE.fuelBurnIdle) * state.throttle;
    state.fuel = Math.max(0, state.fuel - burn * dt);
    const engineOut = state.fuel <= 0;
    const thrust = engineOut ? 0 : state.throttle;

    // Gusts: layered sines, only in the storm, strongest low down.
    let gustX = 0;
    let gustZ = 0;
    let turbulence = 0;
    if (weather === 'storm') {
      const lowFactor = clamp(1.15 - state.y / 320, 0.25, 1);
      gustX = (Math.sin(t * 0.53) + Math.sin(t * 1.31 + 2.1) * 0.6) * 5.2 * lowFactor;
      gustZ = (Math.cos(t * 0.41 + 1.2) + Math.sin(t * 1.73) * 0.5) * 4.4 * lowFactor;
      turbulence = (Math.sin(t * 6.1) + Math.sin(t * 9.7 + 1.7)) * 0.011 * lowFactor;
    }

    const ground = world.groundInfo(state.x, state.z);
    const groundY = ground.height + PLANE.gearHeight;
    lastGroundY = ground.height;

    if (state.onGround) {
      stepOnGround(dt, controls, thrust, ground, groundY);
      return;
    }

    // --- airborne ---
    // The stick commands an attitude, reached at a rate limit that fades
    // as the airflow over the surfaces fades — sluggish, never absent.
    const authority = clamp(state.speed / 30, 0.4, 1);
    const targetPitch = controls.pitchIn * 0.52;
    const pitchStep = clamp((targetPitch - state.pitch) * 3.1, -PLANE.pitchRate * authority, PLANE.pitchRate * authority);
    state.pitch += pitchStep * dt;
    const targetRoll = controls.rollIn * 1.02;
    const rollStep = clamp((targetRoll - state.roll) * 3.4, -PLANE.rollRate * authority, PLANE.rollRate * authority);
    state.roll += rollStep * dt;

    // The wing: lift fades through the stall, and a stalled nose drops.
    const lift = smoothstep(PLANE.stallSpeed * 0.72, PLANE.stallSpeed * 1.12, state.speed);
    state.stalled = lift < 0.55 && state.speed > 4;
    if (state.stalled) state.pitch -= dt * 0.24 * (0.55 - lift);

    // Coordinated turn from bank, plus a whisper of rudder.
    const turnRate = Math.tan(clamp(state.roll, -1.0, 1.0)) * (9.81 / Math.max(state.speed, 17)) * 0.92;
    state.heading += turnRate * dt + (controls.rudderIn || 0) * 0.12 * authority * dt;

    // Speed: thrust against drag, gravity along the flight path, and the
    // tax every turn collects.
    const drag = PLANE.dragFactor * state.speed * state.speed * (state.gearDown ? 1.25 : 1);
    const accel = thrust * PLANE.maxThrustAccel - drag - Math.sin(state.pitch) * 8.6
      - Math.abs(Math.sin(state.roll)) * state.speed * 0.028;
    state.speed = Math.max(0, state.speed + accel * dt);

    // Overspeed stress chews the airframe.
    if (state.speed > PLANE.neverExceed) {
      state.stress = Math.min(100, state.stress + (state.speed - PLANE.neverExceed) * dt * 2.4);
      state.damage = Math.min(100, state.damage + (state.speed - PLANE.neverExceed) * dt * 0.55);
      if (state.damage >= 100) {
        crash('Pushed past the red line once too often, the wing folded.');
        return;
      }
    } else {
      state.stress = Math.max(0, state.stress - dt * 7);
    }

    // Vertical motion: the flight path, corrected by how much lift the
    // wing is actually making, plus storm turbulence.
    const pathVy = Math.sin(state.pitch) * state.speed;
    const sink = (1 - lift) * (4.2 + Math.max(0, PLANE.stallSpeed - state.speed) * 0.22);
    state.vy = pathVy * (0.35 + 0.65 * lift) - sink + turbulence * state.speed;

    // Integrate position along the heading, gusts included.
    const fx = Math.sin(state.heading);
    const fz = -Math.cos(state.heading);
    const groundSpeed = state.speed * Math.cos(state.pitch);
    state.x += (fx * groundSpeed + gustX) * dt;
    state.z += (fz * groundSpeed + gustZ) * dt;
    state.y += state.vy * dt;
    if (state.y > WORLD.ceiling) {
      state.y = WORLD.ceiling;
      state.vy = Math.min(state.vy, 0);
    }

    // Contact with the world.
    if (state.y <= groundY) {
      if (ground.height <= 0.4 && !ground.onRunway && state.vy < -1.2) {
        state.y = PLANE.gearHeight;
        crash('Into the sea. The mail floats; the aeroplane does not.');
        state.touchdown = { runway: null, quality: 'sea', sink: -state.vy, speed: state.speed, gearDown: state.gearDown, damageDealt: 100, crashed: true, centreline: 0 };
        return;
      }
      state.y = groundY;
      const verdict = judgeTouchdown(ground);
      if (verdict.crashed) return;
      state.onGround = true;
      state.airborne = false;
      state.vy = 0;
      state.pitch = 0;
      state.roll *= 0.3;
    }
  }

  function stepOnGround(dt, controls, thrust, ground, groundY) {
    state.y = groundY;
    state.vy = 0;
    const overWater = ground.height <= 0.4 && !ground.onRunway;
    if (overWater && state.speed > 2) {
      crash('Rolled off the end of the world and into the sea.');
      return;
    }
    // Roll: thrust against rolling friction and the brake.
    const friction = 0.55 + (controls.brake ? 3.4 : 0);
    const accel = thrust * PLANE.maxThrustAccel * 0.92 - friction - state.speed * 0.012;
    state.speed = Math.max(0, state.speed + accel * dt);
    // Steering from the stick, stronger as speed builds.
    const steer = controls.rollIn * clamp(state.speed / 26, 0, 1) * 0.5 + (controls.rudderIn || 0) * 0.2 * clamp(state.speed / 12, 0, 1);
    state.heading += steer * dt;
    state.roll *= 0.8;
    const fx = Math.sin(state.heading);
    const fz = -Math.cos(state.heading);
    state.x += fx * state.speed * dt;
    state.z += fz * state.speed * dt;
    // Rotation: enough speed and a pull on the stick lifts her off.
    if (state.speed > PLANE.rotateSpeed && controls.pitchIn > 0.25 && !overWater) {
      state.onGround = false;
      state.airborne = true;
      state.pitch = 0.14;
      state.vy = 1.6;
      state.touchdown = null;
    }
    if (state.damage >= 100) crash('The airframe had taken all the punishment it could.');
  }

  return {
    state,
    placeOnRunway,
    placeAirborne,
    step,
    setWeather(name) { weather = name; },
    get weather() { return weather; },
    groundHeightBelow() { return lastGroundY; },
    forwardVector() {
      return { x: Math.sin(state.heading), z: -Math.cos(state.heading) };
    },
  };
}
