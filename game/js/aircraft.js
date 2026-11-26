// SKYWARD POST — the aeroplane: a high-wing mail plane built from lathe,
// box and cone primitives in cream-and-postbox-red livery. It exposes the
// moving parts the game animates — propeller, ailerons, elevator, rudder,
// retractable gear, a blinking beacon — and a cockpit mode that hides the
// airframe and leaves the propeller and nose deck in front of the pilot.

const THREE = window.THREE;

const CREAM = 0xf5efe0;
const POST_RED = 0xc23b2a;
const DARK_GLASS = 0x1c2f3a;

function latheFromProfile(profile, material, segments = 22) {
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(points, segments);
  geo.rotateX(-Math.PI / 2); // lathe axis +Y becomes -Z, the nose direction
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

export function buildAircraft() {
  const group = new THREE.Group();
  const bodyParts = [];

  const creamMat = new THREE.MeshLambertMaterial({ color: CREAM });
  const redMat = new THREE.MeshLambertMaterial({ color: POST_RED });

  // Fuselage: a lathe profile from spinner backplate to tail tip.
  const fuselage = latheFromProfile(
    [
      [0.03, 4.5], [0.3, 4.42], [0.58, 4.05], [0.79, 3.15], [0.86, 1.6],
      [0.86, -0.6], [0.72, -2.2], [0.47, -3.35], [0.18, -4.2], [0.04, -4.5],
    ],
    creamMat,
  );
  bodyParts.push(fuselage);
  group.add(fuselage);

  // Red nose cowling and cheatline band, same profile slightly proud.
  const cowling = latheFromProfile(
    [[0.3, 4.42], [0.585, 4.05], [0.8, 3.15], [0.83, 2.55]],
    redMat,
  );
  cowling.scale.setScalar(1.012);
  bodyParts.push(cowling);
  group.add(cowling);
  const band = latheFromProfile(
    [[0.865, 0.9], [0.865, 0.1], [0.85, -0.55]],
    redMat,
  );
  band.scale.setScalar(1.012);
  bodyParts.push(band);
  group.add(band);

  // Glazed cabin, ahead of the wing.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.8, 18, 12),
    new THREE.MeshPhongMaterial({ color: DARK_GLASS, shininess: 90, transparent: true, opacity: 0.94 }),
  );
  canopy.scale.set(0.82, 0.62, 1.55);
  canopy.position.set(0, 0.62, -1.15);
  bodyParts.push(canopy);
  group.add(canopy);

  // High wing with red tips and separate ailerons on hinge pivots.
  const wingGroup = new THREE.Group();
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.16, 1.7), creamMat);
  wing.castShadow = true;
  wingGroup.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.17, 1.7), redMat);
    tip.position.x = side * 5.68;
    wingGroup.add(tip);
  }
  wingGroup.position.set(0, 1.04, -0.1);
  bodyParts.push(wingGroup);
  group.add(wingGroup);

  const ailerons = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    const surface = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.09, 0.55), creamMat);
    surface.position.set(side * 0.1, 0, 0.3);
    pivot.add(surface);
    pivot.position.set(side * 3.9, 1.04, 0.78);
    group.add(pivot);
    ailerons.push({ pivot, side });
    bodyParts.push(pivot);
  }

  // Wing struts, the bush-plane giveaway.
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), redMat);
    strut.position.set(side * 1.9, 0.35, -0.1);
    strut.rotation.z = side * 0.98;
    bodyParts.push(strut);
    group.add(strut);
  }

  // Tail: stabiliser with elevator, and a swept red fin.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.12, 1.05), creamMat);
  stab.position.set(0, 0.28, 3.85);
  stab.castShadow = true;
  bodyParts.push(stab);
  group.add(stab);
  const elevatorPivot = new THREE.Group();
  const elevator = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.09, 0.5), creamMat);
  elevator.position.z = 0.28;
  elevatorPivot.add(elevator);
  elevatorPivot.position.set(0, 0.28, 4.32);
  group.add(elevatorPivot);
  bodyParts.push(elevatorPivot);

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.25, 0.12);
  finShape.lineTo(1.05, 1.55);
  finShape.lineTo(0.2, 1.62);
  finShape.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, redMat);
  fin.position.set(0.06, 0.3, 3.15);
  fin.castShadow = true;
  bodyParts.push(fin);
  group.add(fin);

  // Propeller: spinner, two blades, and a translucent blur disc that
  // takes over once the engine is turning fast.
  const propGroup = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 12), redMat);
  spinner.geometry.rotateX(-Math.PI / 2);
  spinner.position.z = -0.3;
  propGroup.add(spinner);
  const blades = new THREE.Group();
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0x2b2b30 });
  const stripeMat = new THREE.MeshLambertMaterial({ color: 0xffd23e });
  for (const rot of [0, Math.PI / 2]) {
    const bladeSet = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.5, 0.06), bladeMat);
    bladeSet.add(blade);
    for (const end of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.3, 0.065), stripeMat);
      stripe.position.y = end * 1.04;
      bladeSet.add(stripe);
    }
    bladeSet.rotation.z = rot;
    blades.add(bladeSet);
  }
  propGroup.add(blades);
  const blurDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.28, 24),
    new THREE.MeshBasicMaterial({ color: 0xe8ecec, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }),
  );
  blurDisc.position.z = 0.02;
  propGroup.add(blurDisc);
  propGroup.position.set(0, 0, -4.62);
  group.add(propGroup);

  // Retractable tricycle gear: each leg is a pivot that swings back.
  function makeLeg(x, z, main) {
    const pivot = new THREE.Group();
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.05, 8), new THREE.MeshLambertMaterial({ color: 0x8a8f94 }));
    leg.position.y = -0.5;
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(main ? 0.4 : 0.3, main ? 0.4 : 0.3, 0.24, 14),
      new THREE.MeshLambertMaterial({ color: 0x1e1e22 }),
    );
    wheel.geometry.rotateZ(Math.PI / 2);
    wheel.position.y = -1.02;
    wheel.castShadow = true;
    pivot.add(leg, wheel);
    pivot.position.set(x, -0.55, z);
    group.add(pivot);
    bodyParts.push(pivot);
    return pivot;
  }
  const gearLegs = [makeLeg(-0.98, 0.42, true), makeLeg(0.98, 0.42, true), makeLeg(0, -2.85, false)];

  // Navigation lights and the tail beacon.
  const lightGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const portLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff2a1e }));
  portLight.position.set(-5.78, 1.04, -0.1);
  const starLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x2aff5a }));
  starLight.position.set(5.78, 1.04, -0.1);
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3524 });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), beaconMat);
  beacon.position.set(0, 2.05, 4.05);
  group.add(portLight, starLight, beacon);
  bodyParts.push(portLight, starLight, beacon);

  // Nose deck, only seen from the pilot's seat in cockpit view.
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.34, 2.6),
    new THREE.MeshLambertMaterial({ color: 0x7e2a1e }),
  );
  deck.position.set(0, 0.52, -3.1);
  deck.visible = false;
  group.add(deck);

  let propAngle = 0;
  let gearT = 1; // 1 = fully down
  let cockpitMode = false;

  return {
    group,
    setCockpitMode(on) {
      cockpitMode = on;
      for (const part of bodyParts) part.visible = !on;
      deck.visible = on;
      propGroup.visible = true;
    },
    update(dt, controls) {
      // controls: { rpm, pitchIn, rollIn, gearDown (bool), elapsed }
      propAngle += controls.rpm * 42 * dt;
      propGroup.rotation.z = propAngle;
      const fast = controls.rpm > 0.32;
      blades.visible = !fast;
      blurDisc.visible = fast;
      const aileronTarget = -controls.rollIn * 0.5;
      for (const a of ailerons) {
        const target = aileronTarget * a.side;
        a.pivot.rotation.x += (target - a.pivot.rotation.x) * Math.min(1, dt * 10);
      }
      const elevTarget = controls.pitchIn * 0.45;
      elevatorPivot.rotation.x += (elevTarget - elevatorPivot.rotation.x) * Math.min(1, dt * 10);
      const gearTarget = controls.gearDown ? 1 : 0;
      gearT += (gearTarget - gearT) * Math.min(1, dt * 1.6);
      const swing = (1 - gearT) * 1.85;
      gearLegs[0].rotation.x = swing;
      gearLegs[1].rotation.x = swing;
      gearLegs[2].rotation.x = -swing * 0.9;
      const pulse = Math.sin(controls.elapsed * 4.2) > 0.55 ? 1 : 0.25;
      beaconMat.color.setRGB(pulse, pulse * 0.2, pulse * 0.14);
      void cockpitMode;
    },
  };
}
