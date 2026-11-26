// SKYWARD POST — the three mail sorties. Mission 1 teaches the aeroplane
// on a ring course around the home island and ends with a landing back
// at Kestrel Cay. Mission 2 is the strait crossing: deliver to Gull Rock
// and put her down gently on a strange strip. Mission 3 flies the same
// crossing in a storm, on a short tank of fuel, with gusts on final.
// This module owns the ring meshes, the scoring and the objective text
// the HUD shows; the flight model owns the touchdown verdict it reads.

const THREE = window.THREE;

export const MISSION_DEFS = [
  {
    id: 'rings',
    kicker: 'MISSION 1 · TRAINING POST',
    title: 'First Post Run',
    weather: 'day',
    startFuel: 100,
    startRunway: 'home',
    landRunway: 'home',
    bonus: 500,
    brief:
      'Learn the aeroplane on the Kestrel Cay ring course. Take off north, fly the golden rings in ' +
      'order — each one is worth 250 points — then come home and land on the strip you left. ' +
      'Watch your speed in the turns: bank hard at low speed and she will stall.',
    rings: [
      { x: 330, y: 130, z: 180, headingDeg: 345 },
      { x: 700, y: 150, z: -330, headingDeg: 15 },
      { x: 950, y: 120, z: 1080, headingDeg: 95 },
      { x: 120, y: 165, z: 1560, headingDeg: 185 },
      { x: -760, y: 150, z: 1500, headingDeg: 205 },
      { x: -380, y: 135, z: 920, headingDeg: 285 },
    ],
    guideRings: [],
  },
  {
    id: 'delivery',
    kicker: 'MISSION 2 · THE STRAIT CROSSING',
    title: 'Far Island Delivery',
    weather: 'day',
    startFuel: 100,
    startRunway: 'home',
    landRunway: 'far',
    bonus: 1000,
    brief:
      'A sack of mail for Gull Rock, across the strait to the north-west. The silver rings are ' +
      'guide posts only — 100 points each if you take them. What matters is the arrival: gear down, ' +
      'gentle, on the Gull Rock strip. A greased landing pays 400, a good one 250, a firm one 100.',
    rings: [],
    guideRings: [
      { x: -430, y: 175, z: -60, headingDeg: 320 },
      { x: -880, y: 160, z: -560, headingDeg: 325 },
      { x: -1180, y: 140, z: -860, headingDeg: 35 },
    ],
  },
  {
    id: 'storm',
    kicker: 'MISSION 3 · THE STORM MAIL',
    title: 'Storm Mail',
    weather: 'storm',
    startFuel: 38,
    startRunway: 'home',
    landRunway: 'far',
    bonus: 1500,
    brief:
      'The evening storm is up and Gull Rock still needs its mail. You have 38% fuel, gusts that ' +
      'shove hardest near the ground, and rain on the windscreen. Fly the crossing, mind the tank, ' +
      'and land gently at Gull Rock. Nobody would blame you for turning back — the mail would.',
    rings: [],
    guideRings: [
      { x: -430, y: 175, z: -60, headingDeg: 320 },
      { x: -880, y: 160, z: -560, headingDeg: 325 },
      { x: -1180, y: 140, z: -860, headingDeg: 35 },
    ],
  },
];

const RING_RADIUS = 15;

function makeRingMesh(ring, colour) {
  const geo = new THREE.TorusGeometry(RING_RADIUS, 1.15, 10, 36);
  const mat = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.92 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(ring.x, ring.y, ring.z);
  // The torus lies in the XY plane facing +Z; yaw it so its axis matches
  // the course heading the pilot should fly through it.
  mesh.rotation.y = -(ring.headingDeg * Math.PI) / 180;
  return mesh;
}

// Tracks one mission at a time against the flight model.
export function createMissionDirector(scene, world, flightModel) {
  const ringGroup = new THREE.Group();
  scene.add(ringGroup);

  let def = null;
  let guideIndex = 0;
  let score = 0;
  let campaignScore = 0;
  let elapsed = 0;
  let finished = false;
  let outcome = null; // { success, headline, lines[] }
  let landingConsumed = false;
  const events = []; // popups and sounds for main.js to drain

  function clearRings() {
    while (ringGroup.children.length) {
      const child = ringGroup.children.pop();
      child.geometry.dispose();
      child.material.dispose();
      ringGroup.remove(child);
    }
  }

  function paintRings() {
    clearRings();
    if (!def) return;
    def.rings.forEach((ring, i) => {
      const mesh = makeRingMesh(ring, i === director.ringIndex ? 0xffc93e : i < director.ringIndex ? 0x5da85f : 0x8a6d2f);
      mesh.material.opacity = i < director.ringIndex ? 0.35 : 0.92;
      ringGroup.add(mesh);
    });
    def.guideRings.forEach((ring, i) => {
      const mesh = makeRingMesh(ring, i < guideIndex ? 0x4d6b74 : 0xb9d4de);
      mesh.material.opacity = i < guideIndex ? 0.25 : 0.75;
      ringGroup.add(mesh);
    });
  }

  function start(missionIndex, keepCampaignScore) {
    def = MISSION_DEFS[missionIndex];
    director.missionIndex = missionIndex;
    director.ringIndex = 0;
    guideIndex = 0;
    score = 0;
    if (!keepCampaignScore) campaignScore = 0;
    elapsed = 0;
    finished = false;
    outcome = null;
    landingConsumed = false;
    events.length = 0;
    const startRunway = world.runways.find((r) => r.id === def.startRunway);
    flightModel.placeOnRunway(startRunway, def.startFuel);
    flightModel.setWeather(def.weather);
    world.setWeather(def.weather);
    paintRings();
  }

  function ringPassed(list, i, isGuide) {
    const ring = list[i];
    const s = flightModel.state;
    const dx = s.x - ring.x;
    const dy = s.y - ring.y;
    const dz = s.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > RING_RADIUS * 2.6) return false;
    // Must cross the ring's plane close to its centre.
    const rad = (ring.headingDeg * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fz = -Math.cos(rad);
    const along = dx * fx + dz * fz;
    const side = Math.sqrt(Math.max(0, dist * dist - along * along));
    return Math.abs(along) < 7 && side < RING_RADIUS;
  }

  function currentTarget() {
    if (!def || finished) return null;
    if (director.ringIndex < def.rings.length) {
      const ring = def.rings[director.ringIndex];
      return { kind: 'ring', x: ring.x, y: ring.y, z: ring.z, label: `Ring ${director.ringIndex + 1} of ${def.rings.length}` };
    }
    if (guideIndex < def.guideRings.length) {
      const ring = def.guideRings[guideIndex];
      return { kind: 'guide', x: ring.x, y: ring.y, z: ring.z, label: 'Guide ring — optional' };
    }
    const runway = world.runways.find((r) => r.id === def.landRunway);
    return { kind: 'runway', x: runway.cx, y: runway.elev + 12, z: runway.cz, runway, label: `Land at ${runway.name}` };
  }

  function objectiveText() {
    if (!def) return { main: '', sub: '' };
    const target = currentTarget();
    const s = flightModel.state;
    if (flightModel.state.crashed) return { main: 'Down', sub: '' };
    if (!target) return { main: def.title, sub: '' };
    const dist = Math.round(Math.hypot(s.x - target.x, s.z - target.z));
    if (target.kind === 'ring') {
      return { main: `Fly the golden rings — ${director.ringIndex}/${def.rings.length}`, sub: `Next ring ${dist} m · +250` };
    }
    if (target.kind === 'guide') {
      return { main: `Cross to ${def.landRunway === 'far' ? 'Gull Rock' : 'Kestrel Cay'} and land`, sub: `Guide ring ${dist} m · +100 · landing is what counts` };
    }
    return { main: `Land at ${target.runway.name}`, sub: `Strip ${dist} m · gear down (G) · gentle does it` };
  }

  function finishMission(success, headline, lines) {
    finished = true;
    outcome = { success, headline, lines };
    if (success) campaignScore += score;
  }

  function update(dt) {
    if (!def || finished) return;
    elapsed += dt;
    const s = flightModel.state;

    // Pulse the active ring so it reads from a distance.
    const pulse = 0.82 + Math.sin(elapsed * 4.5) * 0.16;
    ringGroup.children.forEach((mesh, i) => {
      if (def.rings.length && i === director.ringIndex) mesh.material.opacity = pulse;
    });

    if (s.crashed) {
      finishMission(false, 'The Mail Did Not Get Through', [
        s.crashReason,
        `Sortie score: ${score} points. The postmaster sends condolences — and another aeroplane.`,
      ]);
      return;
    }

    if (director.ringIndex < def.rings.length && ringPassed(def.rings, director.ringIndex, false)) {
      director.ringIndex += 1;
      score += 250;
      events.push({ type: 'popup', text: '+250 · RING' });
      events.push({ type: 'sound', name: 'ring' });
      paintRings();
    } else if (guideIndex < def.guideRings.length && ringPassed(def.guideRings, guideIndex, true)) {
      guideIndex += 1;
      score += 100;
      events.push({ type: 'popup', text: '+100 · GUIDE RING' });
      events.push({ type: 'sound', name: 'ring' });
      paintRings();
    }

    // A settled landing ends the sortie, one way or the other.
    if (s.touchdown && s.onGround && s.speed < 4 && !landingConsumed) {
      landingConsumed = true;
      const td = s.touchdown;
      const landedHome = td.runway && td.runway.id === def.landRunway;
      const ringsDone = director.ringIndex >= def.rings.length;
      if (landedHome && ringsDone && !td.crashed) {
        let landingBonus = 0;
        if (def.id !== 'rings') {
          landingBonus = td.quality === 'greased' ? 400 : td.quality === 'good' ? 250 : td.quality === 'firm' ? 100 : 0;
        }
        const timeBonus = Math.max(0, Math.round((300 - elapsed) * 1.5));
        score += def.bonus + landingBonus + (def.id === 'rings' ? 0 : timeBonus);
        events.push({ type: 'sound', name: 'success' });
        const lines = [
          `Mission bonus +${def.bonus}.`,
        ];
        if (def.id !== 'rings') lines.push(`Landing: ${td.quality} (+${landingBonus}) · time bonus +${timeBonus}.`);
        else lines.push(`Touchdown: ${td.quality}. The Cay keeps its training wheels on for one more day.`);
        lines.push(`Sortie score: ${score} points.`);
        finishMission(true, def.id === 'rings' ? 'Course Complete' : 'Mail Delivered', lines);
      } else if (!td.crashed) {
        const early = td.runway && td.runway.id === def.landRunway;
        events.push({ type: 'popup', text: early ? 'FINISH THE COURSE FIRST — FLY ON' : 'NOT THE DELIVERY STRIP — FLY ON' });
        landingConsumed = false; // let them take off and try again
        s.touchdown = null;
      }
    }
  }

  const director = {
    missionIndex: 0,
    ringIndex: 0,
    start,
    update,
    // Marks every guide ring as flown; used to pose the delivery scenes.
    completeGuides() {
      guideIndex = def ? def.guideRings.length : 0;
      paintRings();
    },
    objectiveText,
    currentTarget,
    drainEvents() {
      const out = events.slice();
      events.length = 0;
      return out;
    },
    get def() { return def; },
    get score() { return score; },
    get campaignScore() { return campaignScore; },
    get totalScore() { return campaignScore + (finished && outcome && outcome.success ? 0 : score); },
    get elapsed() { return elapsed; },
    get finished() { return finished; },
    get outcome() { return outcome; },
    get isLastMission() { return director.missionIndex >= MISSION_DEFS.length - 1; },
  };
  return director;
}
