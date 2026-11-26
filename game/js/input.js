// SKYWARD POST — pilot input: the keyboard flight controls, mouse-wheel
// throttle, drag-to-look, and one-shot action keys (camera, gear, pause)
// delivered as events the main loop drains each frame.

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyB', 'KeyC', 'KeyG', 'KeyP', 'KeyM', 'KeyR', 'Enter',
]);

export function createInput(target) {
  const held = new Set();
  const pressed = []; // one-shot key codes, drained by the main loop
  let wheelDelta = 0;
  let dragging = false;
  let lookX = 0;
  let lookY = 0;
  let lastX = 0;
  let lastY = 0;
  let interacted = false;

  target.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    interacted = true;
    if (!event.repeat) pressed.push(event.code);
    held.add(event.code);
  });
  target.addEventListener('keyup', (event) => held.delete(event.code));
  target.addEventListener('blur', () => held.clear());

  target.addEventListener('wheel', (event) => {
    wheelDelta += Math.sign(event.deltaY);
    interacted = true;
  }, { passive: true });

  target.addEventListener('pointerdown', (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    interacted = true;
  });
  target.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    lookX += (event.clientX - lastX) * 0.005;
    lookY += (event.clientY - lastY) * 0.004;
    lastX = event.clientX;
    lastY = event.clientY;
  });
  target.addEventListener('pointerup', () => { dragging = false; });

  function axis(positive, negative) {
    return (held.has(positive) ? 1 : 0) - (held.has(negative) ? 1 : 0);
  }

  return {
    // Continuous stick, read fresh each frame. pitchIn +1 = nose up
    // (the arrow keys point the nose the way they point, arcade style),
    // rollIn +1 = bank right, rudderIn +1 = yaw right. W/S run the
    // throttle, as does the mouse wheel.
    readControls() {
      return {
        pitchIn: (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0),
        rollIn: (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0),
        rudderIn: axis('KeyE', 'KeyQ'),
        throttleDelta: axis('KeyW', 'KeyS') * 0.55 - wheelDelta * 0.09,
        brake: held.has('KeyB') || held.has('Space'),
      };
    },
    drainPressed() {
      const out = pressed.slice();
      pressed.length = 0;
      wheelDelta = 0;
      return out;
    },
    takeWheel() {
      const w = wheelDelta;
      wheelDelta = 0;
      return w;
    },
    lookOffset() {
      return { x: lookX, y: lookY, dragging };
    },
    decayLook(dt) {
      if (!dragging) {
        lookX *= Math.max(0, 1 - dt * 2.4);
        lookY *= Math.max(0, 1 - dt * 2.4);
      }
    },
    get interacted() { return interacted; },
  };
}
