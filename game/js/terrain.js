// SKYWARD POST — the archipelago: a seeded heightfield of islands in a
// turquoise sea, two flattened runway plateaus, a volcano with a glowing
// crater, a village, a lighthouse, drifting clouds and storm rain. The
// same heightAt() the mesh is built from is what the flight model lands
// on, so what you see is exactly what you hit.

import { WORLD, PALETTES } from './config.js';
import { createRng, fbmNoise2d } from './random.js';

const THREE = window.THREE;

// Island shapes: centre, radius of the gaussian dome, peak height.
const ISLANDS = [
  { x: 0, z: 650, r: 780, peak: 96, name: 'Kestrel Cay' },
  { x: -1350, z: -1050, r: 580, peak: 76, name: 'Gull Rock' },
  { x: 950, z: 1150, r: 300, peak: 34, name: 'Palm Islet' },
  { x: -780, z: 1520, r: 340, peak: 48, name: 'Tern Holm' },
  { x: 1780, z: 760, r: 230, peak: 24, name: 'Eel Cay' },
  { x: -1950, z: 320, r: 270, peak: 31, name: 'West Skerry' },
];

const VOLCANO = { x: 1480, z: -980, r: 640, peak: 335, name: 'Mount Cinder' };

// Runway definitions; elevation is filled in from the raw terrain height
// at the centre once the field exists, then the field is flattened to it.
export const RUNWAYS = [
  { id: 'home', name: 'Kestrel Cay', cx: 0, cz: 650, headingDeg: 0, length: 330, width: 27, elev: 0 },
  { id: 'far', name: 'Gull Rock', cx: -1350, cz: -1050, headingDeg: 35, length: 305, width: 25, elev: 0 },
];

// Local runway coordinates of a point: u along the strip (forward), v
// across it (starboard). Used for flattening, landing checks and lights.
export function runwayLocal(runway, x, z) {
  const rad = (runway.headingDeg * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const rx = -fz;
  const rz = fx;
  const dx = x - runway.cx;
  const dz = z - runway.cz;
  return { u: dx * fx + dz * fz, v: dx * rx + dz * rz };
}

// The raw island height before runway flattening.
function rawHeight(x, z) {
  let h = -7;
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    const reach = isl.r * 2.3;
    if (d2 > reach * reach) continue;
    const dome = isl.peak * Math.exp((-d2 / (isl.r * isl.r)) * 1.55);
    const ridge = 1 + 0.17 * fbmNoise2d(x * 0.005 + isl.x * 0.01, z * 0.005, 3);
    h = Math.max(h, dome * ridge - 4);
  }
  const vx = x - VOLCANO.x;
  const vz = z - VOLCANO.z;
  const vd = Math.sqrt(vx * vx + vz * vz);
  if (vd < VOLCANO.r * 2.0) {
    const t = Math.max(0, 1 - vd / VOLCANO.r);
    let cone = VOLCANO.peak * Math.pow(t, 1.28);
    cone *= 1 + 0.09 * fbmNoise2d(x * 0.009, z * 0.009, 2);
    if (vd < 115) cone -= ((115 - vd) / 115) * 48;
    h = Math.max(h, cone - 4);
  }
  h += fbmNoise2d(x * 0.0016, z * 0.0016, 2) * 1.7;
  return h;
}

// Builds the heightfield grid, flattening each runway plateau into it.
function buildHeightGrid() {
  const cells = WORLD.gridCells;
  const size = WORLD.size;
  const heights = new Float32Array((cells + 1) * (cells + 1));
  for (const runway of RUNWAYS) {
    runway.elev = Math.round(rawHeight(runway.cx, runway.cz) * 2) / 2;
  }
  for (let j = 0; j <= cells; j += 1) {
    for (let i = 0; i <= cells; i += 1) {
      const x = -size / 2 + (i / cells) * size;
      const z = -size / 2 + (j / cells) * size;
      let h = rawHeight(x, z);
      for (const runway of RUNWAYS) {
        const { u, v } = runwayLocal(runway, x, z);
        const du = Math.max(0, Math.abs(u) - runway.length / 2);
        const dv = Math.max(0, Math.abs(v) - runway.width / 2);
        const outside = Math.sqrt(du * du + dv * dv);
        const feather = 46;
        if (outside < feather) {
          const t = 1 - outside / feather;
          const w = t * t * (3 - 2 * t);
          h = h * (1 - w) + runway.elev * w;
        }
      }
      heights[j * (cells + 1) + i] = h;
    }
  }
  return heights;
}

function makeHeightSampler(heights) {
  const cells = WORLD.gridCells;
  const size = WORLD.size;
  const stride = cells + 1;
  return function heightAt(x, z) {
    const gx = ((x + size / 2) / size) * cells;
    const gz = ((z + size / 2) / size) * cells;
    const ix = Math.max(0, Math.min(cells - 1, Math.floor(gx)));
    const iz = Math.max(0, Math.min(cells - 1, Math.floor(gz)));
    const fx = Math.max(0, Math.min(1, gx - ix));
    const fz = Math.max(0, Math.min(1, gz - iz));
    const a = heights[iz * stride + ix];
    const b = heights[iz * stride + ix + 1];
    const c = heights[(iz + 1) * stride + ix];
    const d = heights[(iz + 1) * stride + ix + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}

function terrainColor(h, slope, x, z) {
  const n = fbmNoise2d(x * 0.02, z * 0.02, 2) * 0.5 + 0.5;
  if (h < 0.4) return [0.62, 0.55, 0.38]; // wet sand under the shallows
  if (h < 2.6) return [0.85, 0.75, 0.54]; // beach
  if (slope > 0.62) return [0.32, 0.29, 0.26]; // steep basalt
  if (h > 235) return [0.58, 0.55, 0.51]; // ash near the summit
  if (h > 95) return [0.5, 0.45, 0.4]; // high rock
  const g = 0.29 + n * 0.12;
  return [0.23 + n * 0.07, g + 0.14, 0.2 + n * 0.05]; // grass
}

function buildTerrainMesh(heightAt) {
  const cells = WORLD.gridCells;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, cells, cells);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const step = WORLD.size / cells;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const slope = Math.min(
      1,
      (Math.abs(heightAt(x + step, z) - h) + Math.abs(heightAt(x, z + step) - h)) / step,
    );
    const [r, g, b] = terrainColor(h, slope, x, z);
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
}

function makeRunwayTexture(runway) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#33373c';
  ctx.fillRect(0, 0, 1024, 96);
  ctx.fillStyle = '#3d4249';
  for (let i = 0; i < 260; i += 1) {
    ctx.fillRect(Math.random() * 1024, Math.random() * 96, 3, 2);
  }
  ctx.fillStyle = '#e8e4da';
  ctx.fillRect(0, 4, 1024, 3);
  ctx.fillRect(0, 89, 1024, 3);
  for (let i = 0; i < 6; i += 1) {
    // threshold piano keys at both ends of the strip
    ctx.fillRect(12, 12 + i * 13, 46, 7);
    ctx.fillRect(966, 12 + i * 13, 46, 7);
  }
  for (let x = 110; x < 920; x += 62) ctx.fillRect(x, 45, 34, 6); // centreline dashes
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillStyle = 'rgba(232,228,218,0.85)';
  ctx.fillText(runway.id === 'home' ? 'KESTREL' : 'GULL ROCK', 400, 40);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function buildRunway(runway, heightAt) {
  const group = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(runway.length, runway.width),
    new THREE.MeshLambertMaterial({ map: makeRunwayTexture(runway) }),
  );
  strip.rotation.x = -Math.PI / 2;
  // The plane's length runs along its local X; once laid flat, an
  // in-plane spin of (90° - heading) points that length along the strip.
  strip.rotation.z = Math.PI / 2 - (runway.headingDeg * Math.PI) / 180;
  strip.position.set(runway.cx, runway.elev + 0.14, runway.cz);
  strip.receiveShadow = true;
  group.add(strip);

  const lightGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
  const endMat = new THREE.MeshBasicMaterial({ color: 0x53ff7a });
  const rad = (runway.headingDeg * Math.PI) / 180;
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const rx = -fz;
  const rz = fx;
  for (let u = -runway.length / 2; u <= runway.length / 2; u += 30) {
    for (const side of [-1, 1]) {
      const v = side * (runway.width / 2 + 1.6);
      const light = new THREE.Mesh(lightGeo, Math.abs(u) > runway.length / 2 - 2 ? endMat : edgeMat);
      light.position.set(runway.cx + fx * u + rx * v, runway.elev + 0.55, runway.cz + fz * u + rz * v);
      group.add(light);
    }
  }
  return group;
}

function buildVillage(heightAt, rng) {
  const group = new THREE.Group();
  const wallColors = [0xf2e3c6, 0xe8b4a0, 0xcfe0ea, 0xf5d98b, 0xe6e6fa, 0xd9e8c9];
  const roofColors = [0xb5502f, 0x7a4a2b, 0x4a6b8a, 0x93502e];
  for (let i = 0; i < 16; i += 1) {
    const angle = rng() * Math.PI * 2;
    const dist = 120 + rng() * 260;
    const x = Math.cos(angle) * dist * 0.7 + 60;
    const z = 650 + Math.sin(angle) * dist;
    if (Math.abs(x) < 60 && Math.abs(z - 650) < 260) continue; // keep the strip clear
    const y = heightAt(x, z);
    if (y < 6) continue;
    const w = 9 + rng() * 7;
    const d = 8 + rng() * 6;
    const hgt = 4.5 + rng() * 2.5;
    const house = new THREE.Group();
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(w, hgt, d),
      new THREE.MeshLambertMaterial({ color: wallColors[i % wallColors.length] }),
    );
    walls.position.y = hgt / 2;
    walls.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.4, 4),
      new THREE.MeshLambertMaterial({ color: roofColors[i % roofColors.length] }),
    );
    roof.position.y = hgt + 1.7;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(walls, roof);
    house.position.set(x, y - 0.3, z);
    house.rotation.y = rng() * Math.PI;
    group.add(house);
  }
  // The mail hangar beside the home strip.
  const hangar = new THREE.Group();
  const hw = new THREE.Mesh(
    new THREE.BoxGeometry(30, 9, 22),
    new THREE.MeshLambertMaterial({ color: 0x9fb3ad }),
  );
  hw.position.y = 4.5;
  hw.castShadow = true;
  const hroof = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 11.5, 30, 12, 1, false, 0, Math.PI),
    new THREE.MeshLambertMaterial({ color: 0xb5502f }),
  );
  hroof.rotation.z = Math.PI / 2;
  hroof.rotation.y = Math.PI / 2;
  hroof.position.y = 9;
  hangar.add(hw, hroof);
  hangar.position.set(52, heightAt(52, 470), 470);
  group.add(hangar);
  return group;
}

function buildLighthouse(heightAt) {
  const group = new THREE.Group();
  const x = 430;
  const z = 1120;
  const y = heightAt(x, z);
  const bands = [0xf4f1e8, 0xc23b2a, 0xf4f1e8, 0xc23b2a];
  for (let i = 0; i < 4; i += 1) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4 - i * 0.35, 3.7 - i * 0.35, 5, 12),
      new THREE.MeshLambertMaterial({ color: bands[i] }),
    );
    seg.position.y = 2.5 + i * 5;
    seg.castShadow = true;
    group.add(seg);
  }
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(1.6, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
  );
  lamp.position.y = 21.6;
  group.add(lamp);
  // A slow rotating beam on its own pivot at the lamp's height.
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 21.6;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(7, 60, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe9a8, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 30;
  beamPivot.add(beam);
  group.add(beamPivot);
  group.position.set(x, y, z);
  return { group, beamPivot };
}

function buildTrees(heightAt, rng) {
  const spots = [];
  let guard = 0;
  while (spots.length < 340 && guard < 6000) {
    guard += 1;
    const x = (rng() * 2 - 1) * 2600;
    const z = (rng() * 2 - 1) * 2600;
    const h = heightAt(x, z);
    if (h < 3 || h > 62) continue;
    let nearRunway = false;
    for (const runway of RUNWAYS) {
      const { u, v } = runwayLocal(runway, x, z);
      if (Math.abs(u) < runway.length / 2 + 42 && Math.abs(v) < runway.width / 2 + 42) nearRunway = true;
    }
    if (nearRunway) continue;
    spots.push({ x, z, h, s: 0.8 + rng() * 0.9 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.6, 6);
  const leafGeo = new THREE.ConeGeometry(2.6, 7.5, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4a2f }), spots.length);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({ color: 0x3e7d3a }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const tint = new THREE.Color();
  spots.forEach((s, i) => {
    scale.set(s.s, s.s, s.s);
    pos.set(s.x, s.h + 1.1 * s.s, s.z);
    m.compose(pos, q, scale);
    trunks.setMatrixAt(i, m);
    pos.y = s.h + (2.6 + 3.4) * s.s;
    m.compose(pos, q, scale);
    leaves.setMatrixAt(i, m);
    tint.setHSL(0.29 + rng() * 0.05, 0.45, 0.3 + rng() * 0.12);
    leaves.setColorAt(i, tint);
  });
  leaves.castShadow = true;
  return [trunks, leaves];
}

function makeRainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, 'rgba(190,215,235,0)');
  grad.addColorStop(0.5, 'rgba(190,215,235,0.85)');
  grad.addColorStop(1, 'rgba(190,215,235,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(3, 0, 2, 32);
  return new THREE.CanvasTexture(canvas);
}

// Builds the whole world into the scene and returns its handle.
export function buildWorld(scene) {
  const rng = createRng(20261126);
  const heights = buildHeightGrid();
  const heightAt = makeHeightSampler(heights);
  const group = new THREE.Group();
  scene.add(group);

  // Sky dome with a two-stop gradient, driven by palette uniforms.
  const skyUniforms = {
    topColor: { value: new THREE.Color(PALETTES.day.skyTop) },
    horizonColor: { value: new THREE.Color(PALETTES.day.skyHorizon) },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(6800, 24, 12),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 topColor; uniform vec3 horizonColor; varying vec3 vP; void main(){ float t = clamp(normalize(vP).y * 1.6 + 0.12, 0.0, 1.0); gl_FragColor = vec4(mix(horizonColor, topColor, pow(t, 0.75)), 1.0); }',
    }),
  );
  group.add(sky);

  const sun = new THREE.DirectionalLight(PALETTES.day.sun, PALETTES.day.sunIntensity);
  sun.position.set(1800, 2400, 900);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -240;
  sun.shadow.camera.right = 240;
  sun.shadow.camera.top = 240;
  sun.shadow.camera.bottom = -240;
  sun.shadow.camera.far = 1600;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(PALETTES.day.ambient, 0x3d6b4f, PALETTES.day.ambientIntensity);
  scene.add(hemi);

  scene.fog = new THREE.Fog(PALETTES.day.fog, PALETTES.day.fogNear, PALETTES.day.fogFar);

  const terrain = buildTerrainMesh(heightAt);
  group.add(terrain);

  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(15000, 15000),
    new THREE.MeshPhongMaterial({
      color: PALETTES.day.sea, specular: PALETTES.day.seaSpecular, shininess: 110, transparent: true, opacity: 0.92,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  group.add(sea);

  for (const runway of RUNWAYS) group.add(buildRunway(runway, heightAt));

  // Volcano crater glow.
  const craterY = heightAt(VOLCANO.x, VOLCANO.z);
  const lava = new THREE.Mesh(
    new THREE.CircleGeometry(52, 20),
    new THREE.MeshBasicMaterial({ color: 0xff5a1e }),
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(VOLCANO.x, craterY + 1.2, VOLCANO.z);
  group.add(lava);
  const lavaLight = new THREE.PointLight(0xff6a2a, 1.1, 420);
  lavaLight.position.set(VOLCANO.x, craterY + 40, VOLCANO.z);
  group.add(lavaLight);

  group.add(buildVillage(heightAt, rng));
  const lighthouse = buildLighthouse(heightAt);
  group.add(lighthouse.group);
  for (const mesh of buildTrees(heightAt, rng)) group.add(mesh);

  // Clouds: a flat bright material reads as stylised sky cotton at any
  // angle; the shared material lets weather recolour the whole sky.
  const cloudMaterial = new THREE.MeshBasicMaterial({
    color: PALETTES.day.cloud, transparent: true, opacity: PALETTES.day.cloudOpacity,
  });
  const clouds = new THREE.Group();
  const cloudPuffs = [];
  for (let i = 0; i < 34; i += 1) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 4);
    for (let p = 0; p < puffs; p += 1) {
      const r = 26 + rng() * 42;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMaterial);
      puff.position.set((rng() - 0.5) * 130, (rng() - 0.5) * 16, (rng() - 0.5) * 60);
      puff.scale.y = 0.42;
      cloud.add(puff);
    }
    cloud.position.set((rng() * 2 - 1) * 3300, 265 + rng() * 170, (rng() * 2 - 1) * 3300);
    cloud.userData.speed = 2.2 + rng() * 2.6;
    clouds.add(cloud);
    cloudPuffs.push(cloud);
  }
  group.add(clouds);

  // Rain: points in a box that follows the camera, storm only.
  const rainCount = 1400;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i += 1) {
    rainPos[i * 3] = (rng() * 2 - 1) * 150;
    rainPos[i * 3 + 1] = rng() * 200;
    rainPos[i * 3 + 2] = (rng() * 2 - 1) * 150;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
    size: 2.4, map: makeRainTexture(), transparent: true, opacity: 0.55, depthWrite: false, color: 0xbed7eb, sizeAttenuation: true,
  }));
  rain.visible = false;
  group.add(rain);

  const world = {
    group,
    heightAt,
    runways: RUNWAYS,
    islands: ISLANDS,
    volcano: VOLCANO,
    weather: 'day',
    groundInfo(x, z) {
      const height = heightAt(x, z);
      let onRunway = null;
      let centreline = Infinity;
      for (const runway of RUNWAYS) {
        const { u, v } = runwayLocal(runway, x, z);
        if (Math.abs(u) <= runway.length / 2 && Math.abs(v) <= runway.width / 2) {
          onRunway = runway;
          centreline = Math.abs(v);
        }
      }
      return { height, onRunway, centreline };
    },
    setWeather(name) {
      const pal = PALETTES[name];
      if (!pal) return;
      world.weather = name;
      skyUniforms.topColor.value.setHex(pal.skyTop);
      skyUniforms.horizonColor.value.setHex(pal.skyHorizon);
      scene.fog.color.setHex(pal.fog);
      scene.fog.near = pal.fogNear;
      scene.fog.far = pal.fogFar;
      sea.material.color.setHex(pal.sea);
      sea.material.specular.setHex(pal.seaSpecular);
      sun.color.setHex(pal.sun);
      sun.intensity = pal.sunIntensity;
      hemi.color.setHex(pal.ambient);
      hemi.intensity = pal.ambientIntensity;
      cloudMaterial.color.setHex(pal.cloud);
      cloudMaterial.opacity = pal.cloudOpacity;
      clouds.position.y = name === 'storm' ? -95 : 0;
      rain.visible = name === 'storm';
    },
    update(dt, elapsed, cameraPos) {
      for (const cloud of cloudPuffs) {
        cloud.position.x += cloud.userData.speed * dt * (world.weather === 'storm' ? 3.2 : 1);
        if (cloud.position.x > 3600) cloud.position.x = -3600;
      }
      lighthouse.beamPivot.rotation.y = elapsed * 0.45;
      lava.material.color.setHSL(0.05 + Math.sin(elapsed * 2.3) * 0.012, 1, 0.52 + Math.sin(elapsed * 3.7) * 0.05);
      if (rain.visible && cameraPos) {
        rain.position.set(cameraPos.x, 0, cameraPos.z);
        const arr = rainGeo.attributes.position.array;
        for (let i = 0; i < rainCount; i += 1) {
          arr[i * 3 + 1] -= 62 * dt;
          arr[i * 3] -= 9 * dt;
          if (arr[i * 3 + 1] < 0) {
            arr[i * 3 + 1] = 200;
            arr[i * 3] = (Math.random() * 2 - 1) * 150;
            arr[i * 3 + 2] = (Math.random() * 2 - 1) * 150;
          }
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      // Keep the shadow frustum centred on the action.
      if (cameraPos) {
        sun.position.set(cameraPos.x + 500, cameraPos.y + 700, cameraPos.z + 260);
        sun.target.position.set(cameraPos.x, 0, cameraPos.z);
      }
    },
  };
  return world;
}
