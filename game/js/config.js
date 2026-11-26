// SKYWARD POST — shared tuning constants and the day/storm palettes.
// Every module reads its numbers from here so the flight model, the HUD's
// unit conversions and the mission scripts all agree with each other.

export const WORLD = {
  size: 5600, // metres, square; the heightfield grid spans this
  gridCells: 220, // heightfield resolution (cells per side)
  seaLevel: 0,
  ceiling: 900, // soft altitude cap in metres
};

export const PLANE = {
  stallSpeed: 23, // m/s, below this the wing stops holding the nose up
  rotateSpeed: 25, // m/s, ground speed where a takeoff roll can lift off
  cruiseSpeed: 46, // m/s, what the autopilot aims for in transit
  approachSpeed: 30, // m/s, what the autopilot aims for on final
  neverExceed: 80, // m/s, past this the airframe takes stress damage
  maxThrustAccel: 7.6, // m/s^2 at full throttle, sea level
  dragFactor: 0.0035, // quadratic drag coefficient
  pitchRate: 0.62, // rad/s at full stick
  rollRate: 1.7, // rad/s at full stick
  gearHeight: 1.05, // metres from origin to wheel bottoms
  startFuel: 100, // percent
  fuelBurnFull: 0.34, // percent per second at full throttle
  fuelBurnIdle: 0.05, // percent per second at idle
};

export const UNITS = {
  msToKnots: 1.94384,
  mToFeet: 3.28084,
  msToFpm: 196.85,
};

export const PALETTES = {
  day: {
    skyTop: 0x2f6fd0,
    skyHorizon: 0xcfe8f7,
    fog: 0xcfe0ee,
    fogNear: 700,
    fogFar: 4200,
    sea: 0x14749c,
    seaSpecular: 0xbfe6ff,
    sun: 0xfff2d8,
    sunIntensity: 1.15,
    ambient: 0xbfd9ea,
    ambientIntensity: 0.75,
    cloud: 0xffffff,
    cloudOpacity: 0.88,
  },
  storm: {
    skyTop: 0x2c3644,
    skyHorizon: 0x8fa0ae,
    fog: 0x77879a,
    fogNear: 260,
    fogFar: 2300,
    sea: 0x274b5c,
    seaSpecular: 0x5d7d8c,
    sun: 0xcfd8de,
    sunIntensity: 0.45,
    ambient: 0x8795a1,
    ambientIntensity: 0.55,
    cloud: 0x59636e,
    cloudOpacity: 0.95,
  },
};

export const VIEWS = { CHASE: 'chase', COCKPIT: 'cockpit' };
