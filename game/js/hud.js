// SKYWARD POST — the heads-up display: digital altitude / speed / heading
// / vertical-speed readouts, a canvas artificial horizon, a scrolling
// compass strip, fuel / hull / throttle bars, the mission banner, warning
// annunciators and score popups. Everything reads the flight model and
// the mission director; nothing here touches the simulation.

import { PLANE, UNITS } from './config.js';

function $(id) {
  return document.getElementById(id);
}

export function createHud() {
  const els = {
    hud: $('hud'),
    objective: $('objective-text'),
    objectiveSub: $('objective-sub'),
    missionLabel: $('mission-label'),
    score: $('score-value'),
    alt: $('hud-alt'),
    spd: $('hud-spd'),
    hdg: $('hud-hdg'),
    vs: $('hud-vs'),
    fuelFill: $('fuel-fill'),
    fuelText: $('fuel-text'),
    dmgFill: $('dmg-fill'),
    dmgText: $('dmg-text'),
    thrFill: $('thr-fill'),
    thrText: $('thr-text'),
    warn: $('warn'),
    popup: $('popup'),
    horizon: $('horizon-canvas'),
    compass: $('compass-canvas'),
    status: $('status'),
  };
  const horizonCtx = els.horizon.getContext('2d');
  const compassCtx = els.compass.getContext('2d');
  let popupUntil = 0;
  let lastObjective = '';

  function pad3(n) {
    return String(Math.round(n)).padStart(3, '0');
  }

  function drawHorizon(state) {
    const ctx = horizonCtx;
    const w = els.horizon.width;
    const h = els.horizon.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    // Round-corner clip so the ball looks like an instrument, not a box.
    ctx.beginPath();
    ctx.roundRect(1, 1, w - 2, h - 2, 10);
    ctx.clip();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(state.roll);
    const pitchPx = state.pitch * 130;
    ctx.fillStyle = '#3a7bd0';
    ctx.fillRect(-w, -h * 2 + pitchPx, w * 2, h * 2);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-w, pitchPx, w * 2, h * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1;
    for (const off of [-30, -15, 15, 30]) {
      ctx.beginPath();
      ctx.moveTo(off % 30 === 0 ? -16 : -9, pitchPx + off * 0.9);
      ctx.lineTo(off % 30 === 0 ? 16 : 9, pitchPx + off * 0.9);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed aircraft symbol and bezel.
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 34, h / 2);
    ctx.lineTo(w / 2 - 10, h / 2);
    ctx.lineTo(w / 2, h / 2 + 7);
    ctx.lineTo(w / 2 + 10, h / 2);
    ctx.lineTo(w / 2 + 34, h / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230,244,250,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }

  function drawCompass(state) {
    const ctx = compassCtx;
    const w = els.compass.width;
    const h = els.compass.height;
    ctx.clearRect(0, 0, w, h);
    const headingDeg = ((state.heading * 180) / Math.PI % 360 + 360) % 360;
    const pxPerDeg = 2.2;
    ctx.fillStyle = '#eafcff';
    ctx.font = 'bold 12px Courier New, monospace';
    ctx.textAlign = 'center';
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    const base = Math.round(headingDeg / 5) * 5;
    for (let off = -75; off <= 75; off += 5) {
      const deg = ((base + off) % 360 + 360) % 360;
      const delta = ((deg - headingDeg + 540) % 360) - 180;
      const x = w / 2 + delta * pxPerDeg;
      if (x < 8 || x > w - 8) continue;
      if (deg % 45 === 0) {
        ctx.fillText(labels[deg], x, 13);
        ctx.fillRect(x - 0.5, 17, 1.5, 7);
      } else if (deg % 15 === 0) {
        ctx.fillRect(x - 0.5, 19, 1, 5);
      }
    }
    // Centre caret: the heading the nose is actually on.
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(w / 2, 24);
    ctx.lineTo(w / 2 - 5, 29);
    ctx.lineTo(w / 2 + 5, 29);
    ctx.closePath();
    ctx.fill();
  }

  return {
    els,
    show() { els.hud.classList.remove('hidden'); },
    hide() { els.hud.classList.add('hidden'); },
    popup(text) {
      els.popup.textContent = text;
      els.popup.style.opacity = '1';
      popupUntil = performance.now() + 1500;
    },
    update(state, director, viewName) {
      const obj = director.objectiveText();
      const objKey = obj.main + '|' + obj.sub;
      if (objKey !== lastObjective) {
        lastObjective = objKey;
        els.objective.textContent = obj.main;
        els.objectiveSub.textContent = obj.sub;
        els.status.textContent = obj.main;
      }
      const def = director.def;
      els.missionLabel.textContent = def ? def.kicker.replace(' · ', ' · ').toUpperCase() : '';
      els.score.textContent = `SCORE ${director.totalScore}`;
      els.alt.textContent = `${Math.max(0, Math.round(state.y * UNITS.mToFeet))} FT`;
      els.spd.textContent = `${Math.round(state.speed * UNITS.msToKnots)} KT`;
      const hdg = ((state.heading * 180) / Math.PI % 360 + 360) % 360;
      els.hdg.textContent = `${pad3(hdg)}°`;
      const fpm = Math.round(state.vy * UNITS.msToFpm / 10) * 10;
      els.vs.textContent = `${fpm > 0 ? '+' : ''}${fpm} FPM`;
      els.fuelFill.style.width = `${state.fuel}%`;
      els.fuelFill.style.background = state.fuel < 18 ? '#e04a3a' : '';
      els.fuelText.textContent = `${Math.round(state.fuel)}%`;
      const hull = Math.max(0, 100 - state.damage);
      els.dmgFill.style.width = `${hull}%`;
      els.dmgFill.style.background = hull < 45 ? '#e04a3a' : hull < 75 ? '#e8a33d' : '';
      els.dmgText.textContent = state.damage <= 0 ? 'OK' : `${Math.round(hull)}%`;
      els.thrFill.style.width = `${state.throttle * 100}%`;
      els.thrText.textContent = `${Math.round(state.throttle * 100)}%`;

      // Warnings, in the order a pilot would want them.
      let warn = '';
      if (!state.crashed && !state.onGround) {
        if (state.fuel <= 0) warn = 'ENGINE OUT — GLIDE';
        else if (state.stalled) warn = 'STALL';
        else if (state.speed > PLANE.neverExceed) warn = 'OVERSPEED';
        else if (!state.gearDown && state.y < 200 && state.vy < -0.5) warn = 'GEAR UP';
        else if (state.fuel < 15) warn = 'FUEL LOW';
      }
      els.warn.textContent = warn;
      const blinkOff = (warn === 'STALL' || warn === 'OVERSPEED') && performance.now() % 640 > 430;
      els.warn.style.visibility = blinkOff ? 'hidden' : 'visible';
      if (performance.now() > popupUntil) els.popup.style.opacity = '0';
      void viewName;
      drawHorizon(state);
      drawCompass(state);
    },
  };
}
