import * as THREE from 'three';
import {
  LAKE_ISLET,
  PIER_ANGLE,
  PIER_DECK_Y,
  PIER_ORIGIN,
  pierLocalToWorld,
  REED_SHALLOWS,
  signedDistanceToLake,
  terrainHeightAt,
} from './lakeGeography';
import type { ProceduralTextures } from './textures';
import type { LightingRig } from './lighting';

export interface BoatModelHandle {
  group: THREE.Group;
  hullGroup: THREE.Group;
  propeller: THREE.Mesh;
  headlight: THREE.SpotLight;
  headlightBulbMat: THREE.MeshStandardMaterial;
  soldierSlots: THREE.Group[];
  driverFigure: THREE.Group;
}

export interface CharacterModelHandle {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  binoculars: THREE.Group;
}

export interface BuoyModelHandle {
  group: THREE.Group;
  floatMesh: THREE.Mesh;
  beaconMat: THREE.MeshStandardMaterial;
  arrowGroup: THREE.Group;
  pointLight: THREE.PointLight | null;
}

// Create articulated composite soldier/racer figure (bottom-center pivot at feet y=0)
export function createCharacterModel(
  uniformColor: number,
  helmetColor: number,
  isMajor = false,
): CharacterModelHandle {
  const group = new THREE.Group();

  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x36402c, roughness: 0.85 });
  const vestMat = new THREE.MeshStandardMaterial({ color: uniformColor, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xdcb492, roughness: 0.65 });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: helmetColor,
    roughness: 0.4,
    metalness: 0.15,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.9 });

  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.26);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.14, 0.76, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.14, 0.76, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  const bootGeo = new THREE.BoxGeometry(0.26, 0.18, 0.34);
  const bootL = new THREE.Mesh(bootGeo, bootMat);
  bootL.position.set(0, -0.68, 0.04);
  leftLeg.add(bootL);
  const bootR = new THREE.Mesh(bootGeo, bootMat);
  bootR.position.set(0, -0.68, 0.04);
  rightLeg.add(bootR);

  // Torso + tactical vest
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.34), vestMat);
  torso.position.set(0, 1.14, 0);
  torso.castShadow = true;
  group.add(torso);

  const lifeJacket = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.44, 0.4),
    new THREE.MeshStandardMaterial({ color: isMajor ? 0xd97706 : 0xe67e22, roughness: 0.58 }),
  );
  lifeJacket.position.set(0, 1.18, 0);
  lifeJacket.castShadow = true;
  group.add(lifeJacket);

  // Officer Major shoulder epaulettes (pagony z belkami i gwiazdką Majora)
  if (isMajor) {
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.2,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.85,
    });

    for (const sx of [-0.3, 0.3]) {
      const epaulette = new THREE.Group();
      epaulette.position.set(sx, 1.52, 0);
      epaulette.rotation.z = sx < 0 ? 0.08 : -0.08;

      const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.32), boardMat);
      board.castShadow = true;
      epaulette.add(board);

      // Two Major officer bars (belki)
      for (const bz of [-0.09, -0.02]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.025, 0.032), goldMat);
        bar.position.set(0, 0.036, bz);
        epaulette.add(bar);
      }

      // Gold Major star
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), goldMat);
      star.scale.set(1, 0.45, 1);
      star.position.set(0, 0.042, 0.075);
      epaulette.add(star);

      group.add(epaulette);
    }
  }

  const armGeo = new THREE.BoxGeometry(0.18, 0.62, 0.2);
  armGeo.translate(0, -0.26, 0);
  const leftArm = new THREE.Mesh(armGeo, vestMat);
  leftArm.position.set(-0.4, 1.4, 0);
  leftArm.castShadow = true;
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, vestMat);
  rightArm.position.set(0.4, 1.4, 0);
  rightArm.castShadow = true;
  group.add(rightArm);

  // Tactical binoculars attached to Major's right hand (shown during Shot 2 of intro)
  const binoculars = new THREE.Group();
  const binMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.4, metalness: 0.65 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.8 });
  for (const bx of [-0.075, 0.075]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.2, 8), binMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(bx, 0, 0);
    binoculars.add(tube);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 8), lensMat);
    lens.position.set(bx, 0, 0.102);
    binoculars.add(lens);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.08), binMat);
  binoculars.add(bridge);
  binoculars.position.set(-0.18, -0.54, 0.12);
  binoculars.rotation.x = Math.PI / 2;
  binoculars.visible = false;
  rightArm.add(binoculars);

  // Head + Helmet (with gold officer crest if Major)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  group.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    helmetMat,
  );
  helmet.position.set(0, 1.75, 0);
  helmet.castShadow = true;
  group.add(helmet);

  if (isMajor) {
    const crest = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85 }),
    );
    crest.position.set(0, 1.88, 0.23);
    group.add(crest);
  }

  return { group, leftLeg, rightLeg, leftArm, rightArm, binoculars };
}

// Create composite 9-part tactical motorboat with 6 seated passenger slots
export function createMotorboatModel(
  hullColor: number,
  stripeColor: number,
  lightingRig: LightingRig,
  driverIsMajor = false,
): BoatModelHandle {
  const group = new THREE.Group();
  const hullGroup = new THREE.Group();
  group.add(hullGroup);

  // Extruded pointed boat hull shape in XY (extruded along Y = height, rotated to XZ)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 3.6); // pointed bow (+Z forward after rotation)
  hullShape.quadraticCurveTo(1.35, 2.2, 1.45, 0.2);
  hullShape.lineTo(1.38, -2.9);
  hullShape.lineTo(-1.38, -2.9);
  hullShape.lineTo(-1.45, 0.2);
  hullShape.quadraticCurveTo(-1.35, 2.2, 0, 3.6);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.78,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
  });
  hullGeo.rotateX(-Math.PI / 2);
  // Orient bow along +Z
  hullGeo.rotateY(Math.PI);

  const hullMat = new THREE.MeshStandardMaterial({
    color: hullColor,
    roughness: 0.35,
    metalness: 0.25,
  });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.position.y = -0.18;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  hullGroup.add(hullMesh);

  // Wait: let's double check bow direction after rotateX(-PI/2) + rotateY(PI):
  // Originally shape had bow at +Y = +3.6.
  // rotateX(-PI/2) maps (x, y, z) -> (x, z, -y), so bow +3.6 goes to -Z!
  // Then rotateY(PI) flips -Z to +Z! So bow IS at +Z, stern at -Z. Perfect!

  // Inner dark rubber/non-slip floor deck
  const deckShape = new THREE.Shape();
  deckShape.moveTo(0, 2.9);
  deckShape.quadraticCurveTo(1.05, 1.8, 1.12, 0.1);
  deckShape.lineTo(1.08, -2.55);
  deckShape.lineTo(-1.08, -2.55);
  deckShape.lineTo(-1.12, 0.1);
  deckShape.quadraticCurveTo(-1.05, 1.8, 0, 2.9);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.12, bevelEnabled: false });
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.rotateY(Math.PI);
  const deckMesh = new THREE.Mesh(
    deckGeo,
    new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.88 }),
  );
  deckMesh.position.y = 0.56;
  deckMesh.receiveShadow = true;
  hullGroup.add(deckMesh);

  // Colored racing/unit stripe along gunwale
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    roughness: 0.32,
    metalness: 0.35,
  });
  const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 4.6), stripeMat);
  leftStripe.position.set(-1.42, 0.42, -0.35);
  hullGroup.add(leftStripe);
  const rightStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 4.6), stripeMat);
  rightStripe.position.set(1.42, 0.42, -0.35);
  hullGroup.add(rightStripe);

  // Bench seats (left & right pontoons for up to 6 soldiers)
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.78 });
  const benchL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 3.2), benchMat);
  benchL.position.set(-0.76, 0.78, -0.45);
  hullGroup.add(benchL);
  const benchR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 3.2), benchMat);
  benchR.position.set(0.76, 0.78, -0.45);
  hullGroup.add(benchR);

  // Steering console & windshield
  const consoleBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.75, 0.6),
    new THREE.MeshStandardMaterial({ color: 0x1e252e, roughness: 0.55, metalness: 0.3 }),
  );
  consoleBox.position.set(0, 1.0, 0.75);
  consoleBox.castShadow = true;
  hullGroup.add(consoleBox);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.45, 0.08),
    new THREE.MeshPhysicalMaterial({
      color: 0x99d9ff,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
    }),
  );
  windshield.position.set(0, 1.52, 0.92);
  windshield.rotation.x = -0.35;
  hullGroup.add(windshield);

  // Outboard engine at stern (-Z)
  const motorBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.82, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.32, metalness: 0.7 }),
  );
  motorBody.position.set(0, 0.92, -3.15);
  motorBody.castShadow = true;
  hullGroup.add(motorBody);

  const motorShaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.85, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x363d46, roughness: 0.4, metalness: 0.75 }),
  );
  motorShaft.position.set(0, 0.25, -3.18);
  hullGroup.add(motorShaft);

  const propeller = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.12, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xd9a74a, roughness: 0.25, metalness: 0.9 }),
  );
  propeller.position.set(0, -0.05, -3.35);
  hullGroup.add(propeller);

  // Bow spotlight housing + Dusk SpotLight
  const lampHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 0.26, 10),
    new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.4, metalness: 0.8 }),
  );
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.86, 2.75);
  hullGroup.add(lampHousing);

  const headlightBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cc,
    emissive: 0xffd578,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), headlightBulbMat);
  bulb.position.set(0, 0.86, 2.86);
  hullGroup.add(bulb);
  lightingRig.duskEmissives.push({ material: headlightBulbMat, baseIntensity: 2.8 });

  const headlight = new THREE.SpotLight(0xffe7b3, 0, 48, Math.PI / 5, 0.55, 1.3);
  headlight.position.set(0, 1.1, 2.8);
  headlight.target.position.set(0, 0, 18);
  hullGroup.add(headlight);
  hullGroup.add(headlight.target);

  // Seated driver figure (hidden until boarded)
  const driverFigure = createCharacterModel(stripeColor, 0x252d24, driverIsMajor).group;
  driverFigure.scale.setScalar(0.88);
  driverFigure.position.set(0, 0.35, 0.05);
  driverFigure.visible = false;
  hullGroup.add(driverFigure);

  // 6 seated passenger soldier slots for Evacuation mode (3 left bench, 3 right bench)
  const soldierSlots: THREE.Group[] = [];
  const slotCoords: [number, number][] = [
    [-0.76, -1.6],
    [0.76, -1.6],
    [-0.76, -0.5],
    [0.76, -0.5],
    [-0.76, 0.6],
    [0.76, 0.6],
  ];
  for (const [sx, sz] of slotCoords) {
    const soldier = createCharacterModel(0x4b5d3b, 0x3b482e).group;
    soldier.scale.setScalar(0.82);
    soldier.position.set(sx, 0.36, sz);
    soldier.rotation.y = sx < 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
    soldier.visible = false;
    hullGroup.add(soldier);
    soldierSlots.push(soldier);
  }

  return {
    group,
    hullGroup,
    propeller,
    headlight,
    headlightBulbMat,
    soldierSlots,
    driverFigure,
  };
}

// Create the faithful rectangular chambered lattice pier (kratowo-komorowy pomost w Olesznie)
export function createOlesznoPier(
  textures: ProceduralTextures,
  lightingRig: LightingRig,
): THREE.Group {
  const pierGroup = new THREE.Group();
  pierGroup.position.set(PIER_ORIGIN.x, 0, PIER_ORIGIN.z);
  pierGroup.rotation.y = PIER_ANGLE;

  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.85,
    metalness: 0.05,
  });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.9 });
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x3d2e20, roughness: 0.92 });
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.4,
    metalness: 0.5,
  });

  // Helper to build a walkway beam with side curbs
  const addWalkway = (uCenter: number, vCenter: number, widthU: number, lengthV: number) => {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(widthU, 0.24, lengthV), deckMat);
    plank.position.set(uCenter, PIER_DECK_Y - 0.12, vCenter);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pierGroup.add(plank);

    // Subtle timber rim along edges
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(widthU + 0.12, 0.14, lengthV + 0.12),
      curbMat,
    );
    rim.position.set(uCenter, PIER_DECK_Y - 0.26, vCenter);
    rim.castShadow = true;
    pierGroup.add(rim);
  };

  // 1. Two shore abutment anchor pads where the parallel arms meet the sandy beach
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x9b9282, roughness: 0.9 });
  for (const armU of [-15.0, 15.0]) {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.35, 4.2), apronMat);
    pad.position.set(armU, 0.55, 0.2);
    pad.receiveShadow = true;
    pierGroup.add(pad);
  }

  // 2. Left outer arm of square-A (u = -15, v = -1..36)
  addWalkway(-15.0, 17.5, 2.9, 37.0);
  // 3. Right outer arm of square-A (u = +15, v = -1..36)
  addWalkway(15.0, 17.5, 2.9, 37.0);
  // 4. Single middle crossbar ("belka litery A", u = -16.5..16.5, v = 17.5)
  addWalkway(0, 17.5, 33.0, 2.8);
  // 5. Outer front walkway (u = -16.5..16.5, v = 34.5)
  addWalkway(0, 34.5, 33.0, 2.9);

  // Pilings into lakebed along the preserved square-A arms and crossbars only
  const pilingGeo = new THREE.CylinderGeometry(0.18, 0.22, 3.6, 8);
  const uCoords = [-16.2, -13.8, -7.5, 0, 7.5, 13.8, 16.2];
  const vCoords = [2.5, 9.5, 17.5, 26.0, 34.5];
  for (const u of uCoords) {
    for (const v of vCoords) {
      const onLong = Math.abs(u + 15) < 1.6 || Math.abs(u - 15) < 1.6;
      const onCross = Math.abs(v - 17.5) < 1.6 || Math.abs(v - 34.5) < 1.6;
      if (!onLong && !onCross) continue;
      const pile = new THREE.Mesh(pilingGeo, pilingMat);
      pile.position.set(u, -0.5, v);
      pile.castShadow = true;
      pierGroup.add(pile);
    }
  }

  // Mooring bollards & corner lantern posts on preserved square-A decks
  const lanternCorners: [number, number][] = [
    [-15.2, 3.2],
    [15.2, 3.2],
    [-15.2, 17.5],
    [15.2, 17.5],
    [-15.2, 34.8],
    [0, 34.8],
    [15.2, 34.8],
  ];

  const postMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.45, metalness: 0.7 });
  for (let i = 0; i < lanternCorners.length; i++) {
    const [lu, lv] = lanternCorners[i];
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8), postMat);
    post.position.set(lu, PIER_DECK_Y + 1.2, lv);
    post.castShadow = true;
    pierGroup.add(post);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffebba,
      emissive: 0xffa73b,
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), lampMat);
    globe.position.set(lu, PIER_DECK_Y + 2.45, lv);
    pierGroup.add(globe);
    lightingRig.duskEmissives.push({ material: lampMat, baseIntensity: 3.4 });

    // Add real point light on outer corners for Dusk mode
    if (lv > 15 && i % 2 === 0) {
      const pLight = new THREE.PointLight(0xffaa44, 0, 32, 1.6);
      pLight.position.set(lu, PIER_DECK_Y + 2.5, lv);
      pierGroup.add(pLight);
      lightingRig.pierLights.push(pLight);
    }
  }

  // Mooring bollards near boat slips
  const bollardCoords: [number, number][] = [
    [-11.5, 35.6],
    [-4.5, 35.6],
    [4.5, 35.6],
    [11.5, 35.6],
  ];
  for (const [bu, bv] of bollardCoords) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.55, 8), bollardMat);
    bollard.position.set(bu, PIER_DECK_Y + 0.28, bv);
    pierGroup.add(bollard);
  }

  // Orange lifebuoy rings on pier posts
  const lifeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 16), lifeMat);
  ring1.position.set(-15.2, PIER_DECK_Y + 1.1, 18.8);
  pierGroup.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 16), lifeMat);
  ring2.position.set(15.2, PIER_DECK_Y + 1.1, 18.8);
  pierGroup.add(ring2);

  return pierGroup;
}

// Build Oleszno shore barracks, Centrum Szkolenia / 16 WOG buildings, and ul. Parkowa / Główna roads
export function createOlesznoVillage(
  scene: THREE.Scene,
  textures: ProceduralTextures,
): void {
  const villageGroup = new THREE.Group();
  scene.add(villageGroup);

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.barracksWall,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofCorrugated,
    roughness: 0.65,
    metalness: 0.25,
  });
  const redRoofMat = new THREE.MeshStandardMaterial({
    color: 0x7c3626,
    roughness: 0.72,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.88,
  });

  // Helper to place a barracks/HQ building aligned with Oleszno shore frame (u, v)
  const addBarracks = (
    u: number,
    v: number,
    w: number,
    d: number,
    h: number,
    angleOffset = 0,
    useRedRoof = false,
  ) => {
    const pos = pierLocalToWorld(u, v);
    const groundY = terrainHeightAt(pos.x, pos.z);
    const bGroup = new THREE.Group();
    bGroup.position.set(pos.x, groundY - 0.1, pos.z);
    bGroup.rotation.y = PIER_ANGLE + angleOffset;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    // Pitched hip/gable roof prism
    const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.4, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(w / Math.max(w, d), 1, d / Math.max(w, d));
    const roof = new THREE.Mesh(roofGeo, useRedRoof ? redRoofMat : roofMat);
    roof.position.y = h + 1.15;
    roof.castShadow = true;
    bGroup.add(roof);

    villageGroup.add(bGroup);
  };

  // 1. Primary T/L-shaped shore barracks right behind sandy beach (matching image_53e96b5b & image_bd99a132)
  addBarracks(-16, -34, 34, 9.5, 5.4, 0, false);
  addBarracks(-10, -24, 11, 13, 5.2, 0, false);

  // 2. Road network: ul. Parkowa (parallel to shore at v=-50) & ul. Główna (curving behind barracks)
  const parkowaPos = pierLocalToWorld(-10, -52);
  const parkowaMesh = new THREE.Mesh(new THREE.BoxGeometry(170, 0.14, 7.5), roadMat);
  parkowaMesh.position.set(parkowaPos.x, terrainHeightAt(parkowaPos.x, parkowaPos.z) + 0.04, parkowaPos.z);
  parkowaMesh.rotation.y = PIER_ANGLE;
  parkowaMesh.receiveShadow = true;
  villageGroup.add(parkowaMesh);

  const glownaPos = pierLocalToWorld(15, -92);
  const glownaMesh = new THREE.Mesh(new THREE.BoxGeometry(190, 0.14, 8.5), roadMat);
  glownaMesh.position.set(glownaPos.x, terrainHeightAt(glownaPos.x, glownaPos.z) + 0.04, glownaPos.z);
  glownaMesh.rotation.y = PIER_ANGLE + 0.42;
  glownaMesh.receiveShadow = true;
  villageGroup.add(glownaMesh);

  // Paved motor-pool / parking lot apron
  const lotPos = pierLocalToWorld(-26, -78);
  const lotMesh = new THREE.Mesh(
    new THREE.BoxGeometry(42, 0.14, 28),
    new THREE.MeshStandardMaterial({ color: 0x4b5158, roughness: 0.9 }),
  );
  lotMesh.position.set(lotPos.x, terrainHeightAt(lotPos.x, lotPos.z) + 0.04, lotPos.z);
  lotMesh.rotation.y = PIER_ANGLE;
  lotMesh.receiveShadow = true;
  villageGroup.add(lotMesh);

  // 3. Centrum Szkolenia Bojowego & 16 WOG buildings along ul. Główna / Parkowa
  addBarracks(28, -74, 28, 10, 6.0, 0.25, false);
  addBarracks(-64, -76, 36, 10, 5.8, -0.35, false);
  addBarracks(-58, -104, 34, 8.5, 4.6, -0.35, true);
  addBarracks(58, -108, 22, 9, 5.2, 0.1, true);
  addBarracks(-2, -124, 30, 10.5, 6.2, -0.3, false);

  // 4. Flagpole near shore barracks
  const flagPos = pierLocalToWorld(-3, -17);
  const flagY = terrainHeightAt(flagPos.x, flagPos.z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.12, 9, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.3 }),
  );
  pole.position.set(flagPos.x, flagY + 4.5, flagPos.z);
  pole.castShadow = true;
  villageGroup.add(pole);

  const flagWhite = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.55, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 }),
  );
  flagWhite.position.set(flagPos.x + 1.1, flagY + 8.6, flagPos.z);
  villageGroup.add(flagWhite);

  const flagRed = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.55, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }),
  );
  flagRed.position.set(flagPos.x + 1.1, flagY + 8.05, flagPos.z);
  villageGroup.add(flagRed);

  // 5. A couple of parked olive-drab military trucks on the parking lot
  const truckBodyMat = new THREE.MeshStandardMaterial({ color: 0x455336, roughness: 0.72 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x3b482e, roughness: 0.65 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const tPos = pierLocalToWorld(-36 + i * 9, -74);
    const tGroup = new THREE.Group();
    tGroup.position.set(tPos.x, terrainHeightAt(tPos.x, tPos.z) + 0.1, tPos.z);
    tGroup.rotation.y = PIER_ANGLE;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.5, 4.4), truckBodyMat);
    bed.position.set(0, 1.35, -0.7);
    bed.castShadow = true;
    tGroup.add(bed);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 1.8), cabMat);
    cab.position.set(0, 1.2, 2.3);
    cab.castShadow = true;
    tGroup.add(cab);
    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2.4, 10), wheelMat);
    w1.rotation.z = Math.PI / 2;
    w1.position.set(0, 0.48, 1.8);
    tGroup.add(w1);
    const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 2.4, 10), wheelMat);
    w2.rotation.z = Math.PI / 2;
    w2.position.set(0, 0.48, -1.6);
    tGroup.add(w2);
    villageGroup.add(tGroup);
  }
}

// Build dense Drawsko pine & mixed forest around Lake Bucierz Duży and on the eastern islet using InstancedMesh
export function createForest(scene: THREE.Scene): void {
  const treePositions: { x: number; y: number; z: number; scale: number; tint: number }[] = [];

  // Deterministic pseudo-random helper
  let seed = 42197;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 2400; i++) {
    const x = -390 + rand() * 780;
    const z = -370 + rand() * 760;
    const d = signedDistanceToLake(x, z);

    // Must be on land, outside immediate sandy beach / roads / barracks
    if (d < 4.5) continue;
    // Clear Oleszno village & sandy beach corridor
    if (x > -120 && x < 28 && z > -245 && z < -95) {
      // Allow scattered shore pines only very close to edges outside barracks
      if (d > 8 || (x > -42 && x < 12 && z > -185 && z < -118)) continue;
    }

    // Concentrate dense woods within 140m of shore, plus islet
    const onIslet = Math.hypot(x - LAKE_ISLET.x, z - LAKE_ISLET.z) < LAKE_ISLET.radius - 1.5;
    if (!onIslet && d > 135 && rand() > 0.35) continue;

    const y = terrainHeightAt(x, z);
    treePositions.push({
      x,
      y,
      z,
      scale: 0.78 + rand() * 0.55,
      tint: rand(),
    });
  }

  const count = treePositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 5.2, 6);
  trunkGeo.translate(0, 2.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3827, roughness: 0.94 });

  const lowerCanopyGeo = new THREE.ConeGeometry(2.8, 6.2, 7);
  lowerCanopyGeo.translate(0, 6.4, 0);
  const upperCanopyGeo = new THREE.ConeGeometry(2.1, 5.4, 7);
  upperCanopyGeo.translate(0, 9.6, 0);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const lowerCanopies = new THREE.InstancedMesh(lowerCanopyGeo, foliageMat, count);
  const upperCanopies = new THREE.InstancedMesh(upperCanopyGeo, foliageMat, count);

  trunks.castShadow = true;
  lowerCanopies.castShadow = true;
  upperCanopies.castShadow = true;
  lowerCanopies.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const t = treePositions[i];
    dummy.position.set(t.x, t.y - 0.25, t.z);
    dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
    dummy.scale.set(t.scale, t.scale * (0.92 + t.tint * 0.22), t.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    lowerCanopies.setMatrixAt(i, dummy.matrix);
    upperCanopies.setMatrixAt(i, dummy.matrix);

    // Rich Drawsko pine green variation
    color.setHSL(0.27 + (t.tint - 0.5) * 0.05, 0.38 + t.tint * 0.14, 0.2 + t.tint * 0.11);
    lowerCanopies.setColorAt(i, color);
    color.offsetHSL(0.01, 0.02, 0.03);
    upperCanopies.setColorAt(i, color);
  }

  trunks.computeBoundingSphere();
  lowerCanopies.computeBoundingSphere();
  upperCanopies.computeBoundingSphere();
  scene.add(trunks, lowerCanopies, upperCanopies);
}

// Build reed patches in shallow coves (płycizny przy trzcinach)
export function createReedPatches(scene: THREE.Scene): void {
  const stalkCount = REED_SHALLOWS.length * 46;
  const stalkGeo = new THREE.CylinderGeometry(0.04, 0.07, 2.3, 5);
  stalkGeo.translate(0, 1.0, 0);
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const reeds = new THREE.InstancedMesh(stalkGeo, stalkMat, stalkCount);

  const shoalGeo = new THREE.CircleGeometry(1, 20);
  shoalGeo.rotateX(-Math.PI / 2);
  const shoalMat = new THREE.MeshStandardMaterial({
    color: 0x877b52,
    roughness: 0.9,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  let idx = 0;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  REED_SHALLOWS.forEach((patch, pIdx) => {
    const shoalDisk = new THREE.Mesh(shoalGeo, shoalMat);
    shoalDisk.position.set(patch.x, 0.03, patch.z);
    shoalDisk.scale.setScalar(patch.radius);
    scene.add(shoalDisk);

    for (let k = 0; k < 46; k++) {
      const angle = (k * 2.399 + pIdx) % (Math.PI * 2);
      const r = Math.sqrt((k + 0.5) / 46) * (patch.radius * 0.88);
      const sx = patch.x + Math.cos(angle) * r;
      const sz = patch.z + Math.sin(angle) * r;
      dummy.position.set(sx, -0.35, sz);
      dummy.rotation.set(((k % 5) - 2) * 0.08, angle, ((k % 3) - 1) * 0.08);
      const s = 0.75 + ((k * 13) % 10) * 0.05;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      reeds.setMatrixAt(idx, dummy.matrix);
      color.setHex(k % 4 === 0 ? 0x9b8c52 : 0x5c7538);
      reeds.setColorAt(idx, color);
      idx++;
    }
  });

  reeds.computeBoundingSphere();
  scene.add(reeds);
}

// Create composite Regatta Buoy with directional arrow pointing to next waypoint
export function createBuoyModel(
  lightingRig: LightingRig,
  withPointLight: boolean,
): BuoyModelHandle {
  const group = new THREE.Group();

  const floatMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.35,
    metalness: 0.15,
  });
  const floatMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, 1.3, 14), floatMat);
  floatMesh.position.y = 0.35;
  floatMesh.castShadow = true;
  group.add(floatMesh);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 1.9, 0.32, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 }),
  );
  collar.position.y = 0.08;
  group.add(collar);

  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.32, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 }),
  );
  mast.position.y = 2.0;
  mast.castShadow = true;
  group.add(mast);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), beaconMat);
  beacon.position.y = 3.35;
  group.add(beacon);
  lightingRig.duskEmissives.push({ material: beaconMat, baseIntensity: 3.8 });

  let pointLight: THREE.PointLight | null = null;
  if (withPointLight) {
    pointLight = new THREE.PointLight(0xfbbf24, 0, 26, 1.8);
    pointLight.position.y = 3.5;
    group.add(pointLight);
    lightingRig.pierLights.push(pointLight);
  }

  // Elevated directional arrow pointing toward next buoy / dock
  const arrowGroup = new THREE.Group();
  arrowGroup.position.y = 4.6;
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
    roughness: 0.3,
  });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 1.7), arrowMat);
  shaft.position.z = -0.3;
  arrowGroup.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.25, 4), arrowMat);
  head.rotation.x = Math.PI / 2;
  head.rotation.y = Math.PI / 4;
  head.position.z = 0.95;
  arrowGroup.add(head);
  group.add(arrowGroup);

  return { group, floatMesh, beaconMat, arrowGroup, pointLight };
}

// Create drifting log obstacle
export function createDriftingLog(): THREE.Group {
  const logGroup = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.92 });
  const cutMat = new THREE.MeshStandardMaterial({ color: 0xb9996d, roughness: 0.85 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 6.2, 8), barkMat);
  trunk.rotation.z = Math.PI / 2;
  trunk.position.y = 0.18;
  trunk.castShadow = true;
  logGroup.add(trunk);

  const endL = new THREE.Mesh(new THREE.CircleGeometry(0.48, 8), cutMat);
  endL.rotation.y = -Math.PI / 2;
  endL.position.set(-3.11, 0.18, 0);
  logGroup.add(endL);

  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.8, 6), barkMat);
  branch.position.set(1.1, 0.55, 0.35);
  branch.rotation.set(0.5, 0, -0.6);
  logGroup.add(branch);

  return logGroup;
}

// Create floating barrel + oil slick hazard
export function createOilHazardGroup(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const slick = new THREE.Mesh(
    new THREE.CircleGeometry(10.5, 24),
    new THREE.MeshStandardMaterial({
      map: textures.oilSlick,
      transparent: true,
      roughness: 0.12,
      metalness: 0.65,
      depthWrite: false,
    }),
  );
  slick.rotation.x = -Math.PI / 2;
  slick.position.y = 0.05;
  g.add(slick);

  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.5,
    metalness: 0.45,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  for (let i = 0; i < 2; i++) {
    const bGroup = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.35, 10), barrelMat);
    drum.castShadow = true;
    bGroup.add(drum);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.57, 0.57, 0.22, 10), stripeMat);
    bGroup.add(band);
    bGroup.rotation.z = Math.PI * 0.42;
    bGroup.rotation.y = i * 1.9;
    bGroup.position.set((i === 0 ? -1 : 1) * 1.8, 0.15, (i === 0 ? 1 : -1) * 1.4);
    g.add(bGroup);
  }
  return g;
}

export interface HelicopterModelHandle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  searchLight: THREE.SpotLight;
  searchTarget: THREE.Object3D;
  searchCone: THREE.Mesh;
  searchConeMat: THREE.MeshBasicMaterial;
  shadowDisc: THREE.Mesh;
}

export interface TransportPlaneModelHandle {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  propLeft: THREE.Mesh;
  propRight: THREE.Mesh;
}

export interface ParatrooperModelHandle {
  group: THREE.Group;
  chuteGroup: THREE.Group;
  soldierGroup: THREE.Group;
  beaconMat: THREE.MeshStandardMaterial;
  beaconLight: THREE.PointLight;
}

// Create composite military transport helicopter with animated rotors, searchlight cone, and water shadow
export function createHelicopterModel(shadowTexture?: THREE.Texture): HelicopterModelHandle {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const camoMat = new THREE.MeshStandardMaterial({ color: 0x3f4d34, roughness: 0.65, metalness: 0.2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2428, roughness: 0.5, metalness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8ad4f5,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65,
  });

  // Main cabin fuselage
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 6.2), camoMat);
  cabin.castShadow = true;
  bodyGroup.add(cabin);

  // Nose cockpit
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 2.0), glassMat);
  nose.position.set(0, -0.1, 3.8);
  nose.rotation.x = 0.25;
  bodyGroup.add(nose);

  // Tail boom & vertical fin
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 6.4), camoMat);
  boom.position.set(0, 0.35, -6.0);
  boom.castShadow = true;
  bodyGroup.add(boom);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.8, 1.3), camoMat);
  fin.position.set(0, 1.15, -8.8);
  fin.rotation.x = -0.3;
  bodyGroup.add(fin);

  // Landing skids
  for (const sx of [-1.35, 1.35]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 5.6, 8), darkMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, -1.65, 0.4);
    bodyGroup.add(skid);
    for (const sz of [-1.2, 1.8]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.85, 6), darkMat);
      strut.position.set(sx * 0.85, -1.3, sz);
      strut.rotation.z = sx > 0 ? -0.35 : 0.35;
      bodyGroup.add(strut);
    }
  }

  // Main rotor hub + 4 blades
  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.55, 0.2);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.55, 10), darkMat);
  mainRotor.add(hub);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.08, 0.42), darkMat);
  blade1.position.y = 0.2;
  blade1.castShadow = true;
  mainRotor.add(blade1);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 11.5), darkMat);
  blade2.position.y = 0.2;
  blade2.castShadow = true;
  mainRotor.add(blade2);
  bodyGroup.add(mainRotor);

  // Tail rotor
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.45, 1.3, -8.9);
  const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.24), darkMat);
  tailRotor.add(tBlade);
  bodyGroup.add(tailRotor);

  // Navigation strobe light on belly
  const navBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 2.5 }),
  );
  navBulb.position.set(0, -1.18, 0.5);
  bodyGroup.add(navBulb);

  // Nose-mounted Searchlight (SpotLight + translucent beam cone)
  const searchPod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.45, 10), darkMat);
  searchPod.rotation.x = Math.PI * 0.72;
  searchPod.position.set(0, -1.18, 3.2);
  bodyGroup.add(searchPod);

  const searchTarget = new THREE.Object3D();
  searchTarget.position.set(0, -28, 10);
  group.add(searchTarget);

  const searchLight = new THREE.SpotLight(0xfff4d2, 0, 120, Math.PI / 7, 0.65, 1.1);
  searchLight.position.set(0, -1.35, 3.3);
  searchLight.target = searchTarget;
  group.add(searchLight);

  // Volumetric cone originating at searchlight pod (pivot at apex)
  const coneHeight = 32;
  const coneGeo = new THREE.ConeGeometry(8.8, coneHeight, 18, 1, true);
  coneGeo.translate(0, -coneHeight / 2, 0);
  coneGeo.rotateX(-Math.PI / 2); // now cone points along +Z so lookAt aims it cleanly!
  const searchConeMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const searchCone = new THREE.Mesh(coneGeo, searchConeMat);
  searchCone.position.set(0, -1.35, 3.3);
  searchCone.visible = false;
  group.add(searchCone);

  // Soft water contact shadow disc placed dynamically on water surface below helicopter
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 18),
    new THREE.MeshBasicMaterial({
      map: shadowTexture ?? null,
      color: 0x05080f,
      transparent: true,
      opacity: shadowTexture ? 0.52 : 0.25,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(0, -28, 0);
  group.add(shadowDisc);

  return {
    group,
    bodyGroup,
    mainRotor,
    tailRotor,
    searchLight,
    searchTarget,
    searchCone,
    searchConeMat,
    shadowDisc,
  };
}

// Create composite twin-turboprop military transport plane
export function createTransportPlaneModel(): TransportPlaneModelHandle {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x566057, roughness: 0.62, metalness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2f3632, roughness: 0.55, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.5 });

  // Fuselage + tapered nose + tail ramp
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.45, 11.5, 12), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  bodyGroup.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.2, 12), hullMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 7.35;
  nose.castShadow = true;
  bodyGroup.add(nose);

  const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 1.8), glassMat);
  cockpit.position.set(0, 0.85, 5.4);
  bodyGroup.add(cockpit);

  // High main wings
  const wing = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.32, 2.8), hullMat);
  wing.position.set(0, 1.25, 0.8);
  wing.castShadow = true;
  bodyGroup.add(wing);

  // T-tail stabilizer
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 2.2), hullMat);
  tailFin.position.set(0, 2.2, -5.2);
  tailFin.rotation.x = -0.22;
  bodyGroup.add(tailFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.22, 1.4), hullMat);
  hStab.position.set(0, 3.5, -5.7);
  bodyGroup.add(hStab);

  // Twin wing engine nacelles & propellers
  const makeProp = (xOffset: number): THREE.Mesh => {
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 2.4, 10), accentMat);
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(xOffset, 0.95, 1.8);
    bodyGroup.add(nacelle);

    const prop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.1), accentMat);
    prop.position.set(xOffset, 0.95, 3.08);
    bodyGroup.add(prop);
    return prop;
  };

  const propLeft = makeProp(-3.8);
  const propRight = makeProp(3.8);

  return { group, bodyGroup, propLeft, propRight };
}

// Create composite paratrooper with dome parachute canopy & tactical water-flare strobe
export function createParatrooperModel(): ParatrooperModelHandle {
  const group = new THREE.Group();

  const soldierGroup = createCharacterModel(0x4b5d3b, 0x364428).group;
  group.add(soldierGroup);

  const chuteGroup = new THREE.Group();
  chuteGroup.position.y = 4.6;
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  canopy.castShadow = true;
  chuteGroup.add(canopy);

  // Orange tactical stripe across canopy
  const stripe = new THREE.Mesh(
    new THREE.SphereGeometry(2.33, 14, 6, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.14),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.72, side: THREE.DoubleSide }),
  );
  chuteGroup.add(stripe);

  // 4 suspension lines down to soldier harness
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
  const offsets: [number, number][] = [
    [-1.4, -1.4],
    [1.4, -1.4],
    [-1.4, 1.4],
    [1.4, 1.4],
  ];
  for (const [ox, oz] of offsets) {
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(ox, 0, oz),
      new THREE.Vector3(0, -3.2, 0),
    ]);
    chuteGroup.add(new THREE.Line(lineGeo, lineMat));
  }
  group.add(chuteGroup);

  // Floating tactical flare strobe (turns on once landed on water)
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xf97316,
    emissiveIntensity: 0,
    roughness: 0.2,
  });
  const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), beaconMat);
  beaconMesh.position.set(0, 1.45, 0.35);
  soldierGroup.add(beaconMesh);

  const beaconLight = new THREE.PointLight(0xf97316, 0, 22, 1.8);
  beaconLight.position.set(0, 1.8, 0);
  soldierGroup.add(beaconLight);

  return { group, chuteGroup, soldierGroup, beaconMat, beaconLight };
}

