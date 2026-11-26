// SKYWARD POST — the relief pilot: a simple guidance autopilot that
// steers the aeroplane at a target point with banked turns, holds a
// target speed with the throttle, and flies a landing approach when
// asked. It flies the title-screen attract loop, poses the screenshot
// scenes, and lets the playtest script prove the game loop end to end.
// It writes the same controls object a human pilot's keys would.

import { PLANE } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  let x = a;
  while (x > Math.PI) x -= Math.PI * 2;
  while (x < -Math.PI) x += Math.PI * 2;
  return x;
}

export function createAutopilot(flightModel) {
  let target = null; // { x, y, z, speed }
  let approach = null; // { runway } when flying a landing

  function controlsToward(dt, tx, ty, tz, targetSpeed) {
    const s = flightModel.state;
    const dx = tx - s.x;
    const dz = tz - s.z;
    const desiredHeading = Math.atan2(dx, -dz);
    const headingError = wrapAngle(desiredHeading - s.heading);
    const rollIn = clamp(headingError * 1.15, -0.85, 0.85);
    const dist = Math.hypot(dx, dz);
    const desiredPitch = clamp(Math.atan2(ty - s.y, Math.max(dist, 30)) * 1.4, -0.3, 0.34);
    const pitchIn = clamp((desiredPitch - s.pitch) * 3.4 + (s.onGround ? 0 : 0), -1, 1);
    const speedError = targetSpeed - s.speed;
    const throttleTarget = clamp(0.55 + speedError * 0.03, 0, 1);
    const throttleDelta = clamp((throttleTarget - s.throttle) * 2.2, -1, 1);
    return {
      pitchIn: s.onGround ? (s.speed > PLANE.rotateSpeed ? 0.75 : 0) : pitchIn,
      rollIn: s.onGround ? clamp(headingError * 0.8, -0.5, 0.5) : rollIn,
      rudderIn: 0,
      throttleDelta,
      brake: false,
    };
  }

  return {
    setTarget(next) {
      target = next;
      approach = null;
    },
    setApproach(runway) {
      approach = { runway };
      target = null;
    },
    clear() {
      target = null;
      approach = null;
    },
    get engaged() { return Boolean(target || approach); },
    step(dt) {
      const s = flightModel.state;
      if (approach) {
        const runway = approach.runway;
        const rad = (runway.headingDeg * Math.PI) / 180;
        const fx = Math.sin(rad);
        const fz = -Math.cos(rad);
        // Aim at a point 700 m out on the extended centreline, gliding
        // to the threshold; once close, aim at the threshold itself.
        const dx = s.x - runway.cx;
        const dz = s.z - runway.cz;
        const along = dx * fx + dz * fz;
        if (along < -60 && !s.onGround) {
          const aimDist = Math.min(720, Math.max(240, -along * 0.8));
          const ax = runway.cx - fx * aimDist;
          const az = runway.cz - fz * aimDist;
          const ay = runway.elev + 14 + aimDist * 0.075;
          return controlsToward(dt, ax, ay, az, PLANE.approachSpeed + 4);
        }
        if (!s.onGround) {
          return controlsToward(dt, runway.cx, runway.elev + 1, runway.cz, PLANE.approachSpeed);
        }
        // Rolling out: cut the throttle, stand on the brakes.
        return { pitchIn: 0, rollIn: 0, rudderIn: 0, throttleDelta: -3, brake: true };
      }
      if (target) {
        return controlsToward(dt, target.x, target.y, target.z, target.speed || PLANE.cruiseSpeed);
      }
      return { pitchIn: 0, rollIn: 0, rudderIn: 0, throttleDelta: 0, brake: false };
    },
  };
}
