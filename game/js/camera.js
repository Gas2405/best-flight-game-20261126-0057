// SKYWARD POST — the cameras. Chase view trails behind and above the
// aeroplane on a smoothed tether, leaning in with a third of the bank so
// turns feel like leaning rather than spinning, and stretching its field
// of view a little as speed builds. Cockpit view bolts the camera to the
// pilot's head — the same attitude the airframe has — and lets the panel
// overlay in cockpit.js draw the inside of the aeroplane around it.

import { VIEWS } from './config.js';

const THREE = window.THREE;

export function createCameraRig(camera, world) {
  const smoothedPos = new THREE.Vector3(0, 140, 1000);
  const lookTarget = new THREE.Vector3();
  let view = VIEWS.CHASE;
  let currentFov = 62;

  function setFov(next, dt) {
    if (Math.abs(next - currentFov) > 0.05) {
      currentFov += (next - currentFov) * Math.min(1, dt * 3);
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }
  }

  return {
    get view() { return view; },
    toggle() {
      view = view === VIEWS.CHASE ? VIEWS.COCKPIT : VIEWS.CHASE;
      return view;
    },
    setView(next) { view = next; },
    snapBehind(state) {
      smoothedPos.set(
        state.x - Math.sin(state.heading) * 16,
        state.y + 5.5,
        state.z + Math.cos(state.heading) * 16,
      );
    },
    update(dt, state, look) {
      const fx = Math.sin(state.heading);
      const fz = -Math.cos(state.heading);
      if (view === VIEWS.COCKPIT) {
        const attitude = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(state.pitch, -state.heading, -state.roll, 'YXZ'),
        );
        const offset = new THREE.Vector3(0, 1.42, -0.9).applyQuaternion(attitude);
        camera.position.set(state.x + offset.x, state.y + offset.y, state.z + offset.z);
        let q = attitude;
        if (look && (look.x || look.y)) {
          const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -look.x * 0.55);
          const pitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -look.y * 0.35);
          q = attitude.clone().multiply(yaw).multiply(pitch);
        }
        camera.quaternion.copy(q);
        setFov(66, dt);
        return;
      }
      // Chase view.
      const desired = new THREE.Vector3(
        state.x - fx * 15.5,
        state.y + 5.2,
        state.z - fz * 15.5,
      );
      if (look && look.dragging) {
        desired.x += Math.cos(state.heading) * look.x * 14;
        desired.z += -Math.sin(state.heading) * look.x * 14;
        desired.y += look.y * 6;
      }
      const blend = 1 - Math.exp(-dt * 4.2);
      smoothedPos.lerp(desired, blend);
      camera.position.copy(smoothedPos);
      const floorY = world.heightAt(camera.position.x, camera.position.z) + 2.4;
      if (camera.position.y < floorY) camera.position.y = floorY;
      camera.up.set(0, 1, 0);
      lookTarget.set(state.x + fx * 24, state.y + 1.6, state.z + fz * 24);
      camera.lookAt(lookTarget);
      camera.rotateZ(-state.roll * 0.35); // lean in with the bank
      setFov(62 + Math.max(0, (state.speed - 46) / 34) * 7, dt);
    },
  };
}
