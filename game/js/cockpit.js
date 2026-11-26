// SKYWARD POST — the cockpit: a full-screen canvas overlay that draws the
// aeroplane's panel over the 3D view when the pilot sits inside — six lit
// steam gauges (attitude, airspeed, altimeter, heading, vertical speed,
// rpm & fuel), gear indicator lights, a throttle quadrant, and the
// windshield frame. It reads the same flight state as the HUD.

import { PLANE, UNITS } from './config.js';

function $(id) {
  return document.getElementById(id);
}

// Draws one round gauge: bezel, face, ticks, a needle and a label.
function drawGauge(ctx, cx, cy, r, label, needleAngle, redline) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#20262b';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#4d565e';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#10151a';
  ctx.fill();
  ctx.strokeStyle = '#79828a';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = '#dfe9ee';
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }
  if (redline !== undefined) {
    ctx.strokeStyle = '#e04a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 2, redline, redline + 0.12);
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (r - 9), cy + Math.sin(needleAngle) * (r - 9));
  ctx.stroke();
  ctx.fillStyle = '#e8ecec';
  ctx.beginPath();
  ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fb6c2';
  ctx.font = `bold ${Math.round(r * 0.26)}px Courier New, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.62);
  ctx.restore();
}

function valueAngle(value, min, max) {
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return Math.PI * 0.75 + t * Math.PI * 1.5;
}

// The attitude ball gets its own drawing: sky, ground, a moving bar.
function drawAttitude(ctx, cx, cy, r, state) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#20262b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll);
  const pitchPx = state.pitch * r * 1.5;
  ctx.fillStyle = '#3a7bd0';
  ctx.fillRect(-r * 2, -r * 2 + pitchPx, r * 4, r * 2);
  ctx.fillStyle = '#7d5a34';
  ctx.fillRect(-r * 2, pitchPx, r * 4, r * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.2;
  for (const off of [-0.35, -0.18, 0.18, 0.35]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, pitchPx + off * r * 1.5);
    ctx.lineTo(r * 0.28, pitchPx + off * r * 1.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.55, 0);
  ctx.lineTo(-r * 0.16, 0);
  ctx.lineTo(0, r * 0.14);
  ctx.lineTo(r * 0.16, 0);
  ctx.lineTo(r * 0.55, 0);
  ctx.stroke();
  ctx.fillStyle = '#9fb6c2';
  ctx.font = `bold ${Math.round(r * 0.26)}px Courier New, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('ATT', 0, r * 0.66);
  ctx.restore();
}

export function createCockpit() {
  const canvas = $('cockpit-canvas');
  const ctx = canvas.getContext('2d');
  let visible = false;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    setVisible(on) {
      visible = on;
      canvas.classList.toggle('hidden', !on);
      if (on) resize();
    },
    get visible() { return visible; },
    draw(state) {
      if (!visible) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Windshield frame: top bar and two raked posts.
      ctx.fillStyle = '#141a1f';
      ctx.fillRect(0, 0, w, h * 0.045);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.1, 0);
      ctx.lineTo(w * 0.235, h * 0.66);
      ctx.lineTo(0, h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w, 0);
      ctx.lineTo(w * 0.9, 0);
      ctx.lineTo(w * 0.765, h * 0.66);
      ctx.lineTo(w, h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // The panel itself: a dark slab across the bottom with a glare shield.
      const panelTop = h * 0.655;
      const panelGrad = ctx.createLinearGradient(0, panelTop, 0, h);
      panelGrad.addColorStop(0, '#2b3238');
      panelGrad.addColorStop(0.12, '#1d2329');
      panelGrad.addColorStop(1, '#12161b');
      ctx.fillStyle = panelGrad;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, panelTop + 26);
      ctx.quadraticCurveTo(w / 2, panelTop - 18, w, panelTop + 26);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#59636c';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Six-pack across the middle, engine and fuel to the right.
      const cy = panelTop + (h - panelTop) * 0.52;
      const r = Math.min(58, (h - panelTop) * 0.34);
      const xs = [0.13, 0.27, 0.41, 0.55, 0.69].map((f) => w * f);
      drawGauge(ctx, xs[0], cy, r, 'AIRSPEED', valueAngle(state.speed * UNITS.msToKnots, 0, 170), valueAngle(PLANE.neverExceed * UNITS.msToKnots, 0, 170));
      drawAttitude(ctx, xs[1], cy, r, state);
      drawGauge(ctx, xs[2], cy, r, 'ALT · 100FT', valueAngle((state.y * UNITS.mToFeet) / 100, 0, 100));
      const hdgDeg = ((state.heading * 180) / Math.PI % 360 + 360) % 360;
      drawGauge(ctx, xs[3], cy, r, 'HEADING', (hdgDeg - 90) * (Math.PI / 180));
      drawGauge(ctx, xs[4], cy, r, 'VERT SPEED', valueAngle(state.vy * UNITS.msToFpm, -2000, 2000));
      drawGauge(ctx, w * 0.845, cy, r * 0.82, 'RPM', valueAngle(state.throttle, 0, 1));
      drawGauge(ctx, w * 0.845, cy - r * 1.62, r * 0.58, 'FUEL', valueAngle(state.fuel, 0, 100));

      // Gear lights on the panel's left shoulder: three greens when the
      // gear is down and locked, three reds when it is up.
      ctx.font = 'bold 11px Courier New, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        const ly = cy + (i - 1) * 30;
        ctx.beginPath();
        ctx.arc(w * 0.045, ly, 8, 0, Math.PI * 2);
        ctx.fillStyle = state.gearDown ? '#3aff6e' : '#e04a3a';
        ctx.fill();
        ctx.strokeStyle = '#0c0f12';
        ctx.stroke();
      }
      ctx.fillStyle = '#9fb6c2';
      ctx.fillText('GEAR', w * 0.045, cy + 58);

      // Throttle quadrant on the right side of the panel.
      const qx = w * 0.945;
      const qTop = panelTop + 34;
      const qBot = h - 30;
      ctx.fillStyle = '#0d1114';
      ctx.fillRect(qx - 13, qTop, 26, qBot - qTop);
      ctx.strokeStyle = '#59636c';
      ctx.strokeRect(qx - 13, qTop, 26, qBot - qTop);
      const leverY = qBot - state.throttle * (qBot - qTop);
      ctx.fillStyle = '#c23b2a';
      ctx.beginPath();
      ctx.arc(qx, leverY, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9fb6c2';
      ctx.fillText('THR', qx, qTop - 10);
    },
  };
}
