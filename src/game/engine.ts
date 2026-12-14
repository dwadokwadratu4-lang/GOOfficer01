import * as THREE from 'three';
import { GameAudioEngine } from './audio';
import {
  BOAT_SLIPS,
  CROSSWIND_ZONE,
  EVAC_PICKUP_SPOTS,
  INITIAL_LOGS,
  isOnPierOrShoreApron,
  lakeShoreNormal,
  OIL_HAZARDS,
  PIER_ANGLE,
  PIER_DECK_Y,
  PIER_ORIGIN,
  pierLocalToWorld,
  REED_SHALLOWS,
  REGATTA_BUOYS,
  resolvePierBoatCollision,
  RUNNER_SPAWNS,
  signedDistanceToLake,
  SMOKE_SCREENS,
  terrainHeightAt,
  UNLOAD_DOCK_CENTER,
  worldToPierLocal,
} from './lakeGeography';
import { createLightingRig, type LightingRig } from './lighting';
import {
  type BoatModelHandle,
  type BuoyModelHandle,
  type CharacterModelHandle,
  createBuoyModel,
  createCharacterModel,
  createDriftingLog,
  createForest,
  createHelicopterModel,
  createMotorboatModel,
  createOilHazardGroup,
  createOlesznoPier,
  createOlesznoVillage,
  createParatrooperModel,
  createReedPatches,
  createTransportPlaneModel,
  type HelicopterModelHandle,
  type ParatrooperModelHandle,
  type TransportPlaneModelHandle,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import type {
  GameConfig,
  GamePhase,
  HudSnapshot,
  LightingPreset,
  PlayerHudState,
  RacerStage,
  RivalMode,
} from './types';

// Reusable math temporaries (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface WakeNode {
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  ownerId: 1 | 2;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  color: number;
}

interface RacerEntity {
  id: 1 | 2;
  name: string;
  isBot: boolean;
  colorHex: string;
  stage: RacerStage;
  // On-foot state
  footX: number;
  footZ: number;
  footHeading: number;
  inWater: boolean;
  stridePhase: number;
  // Boat state
  boatX: number;
  boatZ: number;
  boatVx: number;
  boatVz: number;
  boatHeading: number;
  boatRoll: number;
  boatPitch: number;
  throttle: number;
  boostLevel: number;
  // Gameplay progress
  buoysCleared: number;
  returningToDock: boolean;
  finished: boolean;
  finishTime: number | null;
  carriedSoldiers: number;
  evacuatedTotal: number;
  pickupProgress: number;
  // Status penalties
  inCrosswind: boolean;
  inShallows: boolean;
  inSmoke: boolean;
  oilPenaltyTimer: number;
  stunTimer: number;
  splashCooldown: number;
  cameraShake: number;
  // 3D Handles
  runnerHandle: CharacterModelHandle;
  boatHandle: BoatModelHandle;
  // AI waypoint index on pier
  botPierStep: number;
}

interface DriftingLogEntity {
  x: number;
  z: number;
  anchorX: number;
  anchorZ: number;
  angle: number;
  mesh: THREE.Group;
}

interface PickupZoneEntity {
  spotIndex: number;
  x: number;
  z: number;
  soldiersRemaining: number;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  strobeMat: THREE.MeshStandardMaterial;
  strobeLight: THREE.PointLight | null;
  soldierMeshes: THREE.Group[];
  smokeTimer: number;
}

interface MortarEntity {
  x: number;
  z: number;
  timer: number;
  duration: number;
  radius: number;
  exploded: boolean;
  plumeTimer: number;
  ringMesh: THREE.Mesh;
  fillMesh: THREE.Mesh;
  plumeGroup: THREE.Group;
}

interface AircraftEntity {
  kind: 'heli' | 'plane';
  role: 'airdrop' | 'support_patrol' | 'support_orbit';
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  turnRate: number;
  dropTriggerDist: number;
  dropX: number;
  dropZ: number;
  dropsRemaining: number;
  dropCooldown: number;
  dropFallSpeed: number;
  orbitCenterX: number;
  orbitCenterZ: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitAngularSpeed: number;
  downwashTimer: number;
  isIntro: boolean;
  life: number;
  maxLife: number;
  heliHandle?: HelicopterModelHandle;
  planeHandle?: TransportPlaneModelHandle;
}

interface ParatrooperEntity {
  x: number;
  y: number;
  z: number;
  driftVx: number;
  driftVz: number;
  fallSpeed: number;
  landed: boolean;
  isIntro: boolean;
  smokeTimer: number;
  pickupRing: THREE.Mesh;
  model: ParatrooperModelHandle;
}

interface WaterRippleEntity {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  maxScale: number;
}

export class BucierzGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera1: THREE.PerspectiveCamera;
  private camera2: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;
  private lightingRig: LightingRig;
  public audio: GameAudioEngine;

  private waterMaterial!: THREE.MeshStandardMaterial;
  private waterShaderUniforms: { uTime: { value: number } } = { uTime: { value: 0 } };

  // Dynamic gameplay groups
  private regattaGroup = new THREE.Group();
  private evacGroup = new THREE.Group();
  private airSupportGroup = new THREE.Group();
  private buoys: BuoyModelHandle[] = [];
  private logs: DriftingLogEntity[] = [];
  private pickupZones: PickupZoneEntity[] = [];
  private mortars: MortarEntity[] = [];
  private aircraft: AircraftEntity[] = [];
  private paratroopers: ParatrooperEntity[] = [];
  private waterRipples: WaterRippleEntity[] = [];
  private windStreaks: THREE.Mesh[] = [];
  private dockTargetRing!: THREE.Mesh;

  // Instanced wake & particle pools (zero allocations in frame loop)
  private wakeInstanced!: THREE.InstancedMesh;
  private wakeNodes: WakeNode[] = [];
  private particleInstanced!: THREE.InstancedMesh;
  private particles: Particle[] = [];

  private racers: RacerEntity[] = [];
  private keys = new Set<string>();
  private touchInput = { x: 0, y: 0, action: false };

  // Camera state (wider default framing + dynamic speed/boost pull-back)
  private zoomDist = 60;
  private cam1Pos = new THREE.Vector3(0, 46, -100);
  private cam1Look = new THREE.Vector3(0, 0, -140);
  private cam2Pos = new THREE.Vector3(0, 46, -100);
  private cam2Look = new THREE.Vector3(0, 0, -140);
  private cam1Fov = 48;
  private cam2Fov = 48;

  // Simulation state
  private config: GameConfig = {
    mode: 'regatta',
    rival: 'solo',
    playerCount: 1,
    lighting: 'golden',
  };
  private phase: GamePhase = 'menu';
  private phaseTimer = 0;
  private introDuration = 5.0;
  private introTriggeredWhistle = false;
  private introShot2CutDone = false;
  private goBannerTimer = 0;
  private lastCountdownInt = 4;
  private elapsedTime = 0;
  private remainingTime = 180;
  private mortarSpawnTimer = 4.5;
  private aircraftSpawnTimer = 5.5;
  private supportHeliTimer = 15.0;
  private winnerId: 1 | 2 | 0 | null = null;
  private winnerName = '';
  private finishReason = '';

  private clock = new THREE.Clock();
  private animFrameId = 0;
  private disposed = false;
  private hudEmitTimer = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private contextLost = false;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.audio = new GameAudioEngine();

    // Detect software WebGL (SwiftShader/llvmpipe) to pace loop safely
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera1 = new THREE.PerspectiveCamera(48, w / h, 0.8, 1200);
    this.camera2 = new THREE.PerspectiveCamera(48, w / h, 0.8, 1200);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.lightingRig = createLightingRig(this.scene, this.renderer, this.isSoftwareGl);

    this.buildEnvironment();
    this.buildParticlePools();
    this.scene.add(this.regattaGroup);
    this.scene.add(this.evacGroup);
    this.scene.add(this.airSupportGroup);
    this.setupRacers('solo');
    this.lightingRig.applyPreset(this.config.lighting);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera1);
    }

    this.bindEvents();
    this.clock.start();
    this.tick();
  }

  private buildEnvironment(): void {
    // 1. Terrain mesh (900x900) with vertex-colored shoreline sand, meadow, and lakebed
    const size = 900;
    const segs = 170;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const cSand = new THREE.Color(0xd5bc87);
    const cGrass = new THREE.Color(0x556b3d);
    const cForest = new THREE.Color(0x2f4025);
    const cSilt = new THREE.Color(0x1f3028);
    const cTemp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = terrainHeightAt(x, z);
      posAttr.setY(i, y);

      const d = signedDistanceToLake(x, z);
      const { u, v } = worldToPierLocal(x, z);
      const onOlesznoBeach = Math.abs(u) < 34 && v > -18 && v < 4;

      if (d < -1.5) {
        cTemp.copy(cSilt).lerp(cSand, Math.max(0, 1 + d / 3.5));
      } else if (d < 3.8 || onOlesznoBeach) {
        const t = onOlesznoBeach ? 0.15 : Math.max(0, (d - 1.5) / 2.5);
        cTemp.copy(cSand).lerp(cGrass, t * 0.65);
      } else if (d < 18) {
        cTemp.copy(cGrass).lerp(cForest, (d - 3.8) / 14.2);
      } else {
        cTemp.copy(cForest);
      }
      colors[i * 3] = cTemp.r;
      colors[i * 3 + 1] = cTemp.g;
      colors[i * 3 + 2] = cTemp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.terrainDetail,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    // 2. Animated water surface with PBR reflections + onBeforeCompile waves & shallow tint
    const waterGeo = new THREE.PlaneGeometry(760, 760, 128, 128);
    waterGeo.rotateX(-Math.PI / 2);
    const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
    const wColors = new Float32Array(wPos.count * 3);
    const cDeep = new THREE.Color(0x133844);
    const cShallow = new THREE.Color(0x2d6864);

    for (let i = 0; i < wPos.count; i++) {
      const wx = wPos.getX(i);
      const wz = wPos.getZ(i);
      const d = signedDistanceToLake(wx, wz);
      const shallowFactor = d < 0 ? Math.max(0, 1 - -d / 14) : 1;
      cTemp.copy(cDeep).lerp(cShallow, shallowFactor * 0.78);
      wColors[i * 3] = cTemp.r;
      wColors[i * 3 + 1] = cTemp.g;
      wColors[i * 3 + 2] = cTemp.b;
    }
    waterGeo.setAttribute('color', new THREE.BufferAttribute(wColors, 3));

    this.waterMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.55,
      envMapIntensity: 1.15,
    });

    this.waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterShaderUniforms.uTime;
      shader.vertexShader =
        'uniform float uTime;\nvarying vec3 vWorldPos;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          float wave = sin(wp.x * 0.19 + uTime * 2.1) * 0.075
                     + cos(wp.z * 0.23 - uTime * 1.7) * 0.065
                     + sin((wp.x + wp.z) * 0.42 + uTime * 3.1) * 0.035;
          transformed.y += wave;
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader =
        'uniform float uTime;\nvarying vec3 vWorldPos;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float ripple = sin(vWorldPos.x * 0.65 + uTime * 2.4) * cos(vWorldPos.z * 0.72 - uTime * 2.0);
          diffuseColor.rgb += vec3(0.025, 0.045, 0.05) * ripple;`,
        );
    };

    const waterMesh = new THREE.Mesh(waterGeo, this.waterMaterial);
    waterMesh.position.y = 0;
    waterMesh.receiveShadow = true;
    this.scene.add(waterMesh);

    // 3. Oleszno Lattice Pier (Pomost w Olesznie), Barracks & Roads, Forest, Reeds
    const pier = createOlesznoPier(this.textures, this.lightingRig);
    this.scene.add(pier);
    createOlesznoVillage(this.scene, this.textures);
    createForest(this.scene);
    createReedPatches(this.scene);

    // 4. Docking/Unloading zone ring at the front of the pier
    this.dockTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(8.5, 10.2, 36),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      }),
    );
    this.dockTargetRing.rotation.x = -Math.PI / 2;
    this.dockTargetRing.position.set(UNLOAD_DOCK_CENTER.x, 0.14, UNLOAD_DOCK_CENTER.z);
    this.dockTargetRing.visible = false;
    this.scene.add(this.dockTargetRing);

    // 5. Crosswind visual ribbons in the central narrows
    const streakGeo = new THREE.PlaneGeometry(11, 0.38);
    streakGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(streakGeo, mat);
      mesh.position.set(
        CROSSWIND_ZONE.minX + ((i * 19) % 90),
        0.22 + (i % 3) * 0.25,
        CROSSWIND_ZONE.minZ + ((i * 13) % 70),
      );
      mesh.rotation.y = -0.15;
      this.regattaGroup.add(mesh);
      this.windStreaks.push(mesh);
    }
  }

  private buildParticlePools(): void {
    // Pool 1: White wake foam quads on the water surface
    const wakeGeo = new THREE.PlaneGeometry(1.4, 1.4);
    wakeGeo.rotateX(-Math.PI / 2);
    const wakeMat = new THREE.MeshBasicMaterial({
      map: this.textures.softParticle,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      color: 0xf8fafc,
    });
    this.wakeInstanced = new THREE.InstancedMesh(wakeGeo, wakeMat, 280);
    this.wakeInstanced.frustumCulled = false;
    this.wakeInstanced.count = 0;
    this.scene.add(this.wakeInstanced);

    // Pool 2: 3D particles (orange smoke, gray smoke screen, water splash droplets, mortar plumes)
    const partGeo = new THREE.IcosahedronGeometry(0.65, 1);
    const partMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      transparent: true,
      opacity: 0.78,
    });
    this.particleInstanced = new THREE.InstancedMesh(partGeo, partMat, 320);
    this.particleInstanced.frustumCulled = false;
    this.particleInstanced.count = 0;
    this.scene.add(this.particleInstanced);
  }

  private setupRacers(rival: RivalMode): void {
    // Clear previous racer meshes
    for (const r of this.racers) {
      this.scene.remove(r.runnerHandle.group);
      this.scene.remove(r.boatHandle.group);
    }
    this.racers = [];

    const defs: { id: 1 | 2; name: string; isBot: boolean; hull: number; stripe: number; hex: string }[] = [
      { id: 1, name: 'Mjr [Gracz 1]', isBot: false, hull: 0x1e3a5f, stripe: 0x38bdf8, hex: '#38bdf8' },
    ];
    if (rival === 'bot' || rival === 'split') {
      defs.push({
        id: 2,
        name: rival === 'split' ? 'Gracz 2' : 'Bot (Komandor)',
        isBot: rival === 'bot',
        hull: 0x4c1d24,
        stripe: 0xf97316,
        hex: '#f97316',
      });
    }

    defs.forEach((def) => {
      const spawn = def.id === 1 ? RUNNER_SPAWNS.p1 : RUNNER_SPAWNS.p2;
      const slip = def.id === 1 ? BOAT_SLIPS.p1 : BOAT_SLIPS.p2;
      const isMajor = def.id === 1;

      const runnerHandle = createCharacterModel(
        def.stripe,
        def.id === 1 ? 0x0c4a6e : 0x7c2d12,
        isMajor,
      );
      runnerHandle.group.position.set(spawn.x, PIER_DECK_Y, spawn.z);
      runnerHandle.group.rotation.y = PIER_ANGLE;
      this.scene.add(runnerHandle.group);

      const boatHandle = createMotorboatModel(def.hull, def.stripe, this.lightingRig, isMajor);
      boatHandle.group.position.set(slip.x, 0, slip.z);
      boatHandle.group.rotation.y = slip.heading;
      this.scene.add(boatHandle.group);

      this.racers.push({
        id: def.id,
        name: def.name,
        isBot: def.isBot,
        colorHex: def.hex,
        stage: 'foot',
        footX: spawn.x,
        footZ: spawn.z,
        footHeading: PIER_ANGLE,
        inWater: false,
        stridePhase: 0,
        boatX: slip.x,
        boatZ: slip.z,
        boatVx: 0,
        boatVz: 0,
        boatHeading: slip.heading,
        boatRoll: 0,
        boatPitch: 0,
        throttle: 0,
        boostLevel: 0,
        buoysCleared: 0,
        returningToDock: false,
        finished: false,
        finishTime: null,
        carriedSoldiers: 0,
        evacuatedTotal: 0,
        pickupProgress: 0,
        inCrosswind: false,
        inShallows: false,
        inSmoke: false,
        oilPenaltyTimer: 0,
        stunTimer: 0,
        splashCooldown: 0,
        cameraShake: 0,
        runnerHandle,
        boatHandle,
        botPierStep: 0,
      });
    });

    // Apply current lighting to newly created boat headlights
    const isDusk = this.config.lighting === 'dusk';
    for (const r of this.racers) {
      r.boatHandle.headlight.intensity = isDusk ? 40 : 0;
    }
  }

  private clearModeEntities(): void {
    this.regattaGroup.visible = false;
    this.evacGroup.visible = false;

    for (const b of this.buoys) this.regattaGroup.remove(b.group);
    this.buoys = [];

    for (const l of this.logs) this.regattaGroup.remove(l.mesh);
    this.logs = [];

    for (const pz of this.pickupZones) this.evacGroup.remove(pz.group);
    this.pickupZones = [];

    for (const m of this.mortars) {
      this.evacGroup.remove(m.ringMesh);
      this.evacGroup.remove(m.fillMesh);
      this.evacGroup.remove(m.plumeGroup);
    }
    this.mortars = [];

    for (const a of this.aircraft) {
      if (a.heliHandle) this.airSupportGroup.remove(a.heliHandle.group);
      if (a.planeHandle) this.airSupportGroup.remove(a.planeHandle.group);
    }
    this.aircraft = [];

    for (const p of this.paratroopers) {
      this.airSupportGroup.remove(p.model.group);
      this.airSupportGroup.remove(p.pickupRing);
    }
    this.paratroopers = [];

    for (const wr of this.waterRipples) {
      this.airSupportGroup.remove(wr.mesh);
    }
    this.waterRipples = [];

    // Clear oil hazards dynamically inside evacGroup
    const toRemove: THREE.Object3D[] = [];
    this.evacGroup.children.forEach((c) => toRemove.push(c));
    toRemove.forEach((c) => this.evacGroup.remove(c));
  }

  private buildRegattaEntities(): void {
    this.clearModeEntities();
    this.regattaGroup.visible = true;
    for (const ws of this.windStreaks) this.regattaGroup.add(ws);

    REGATTA_BUOYS.forEach((bPos, idx) => {
      const buoy = createBuoyModel(this.lightingRig, idx % 2 === 0);
      buoy.group.position.set(bPos.x, 0, bPos.z);

      // Point arrow toward next buoy (or back to Oleszno pier for buoy 7)
      const next =
        idx < REGATTA_BUOYS.length - 1 ? REGATTA_BUOYS[idx + 1] : UNLOAD_DOCK_CENTER;
      const angle = Math.atan2(next.x - bPos.x, next.z - bPos.z);
      buoy.arrowGroup.rotation.y = angle;

      this.regattaGroup.add(buoy.group);
      this.buoys.push(buoy);
    });

    INITIAL_LOGS.forEach((logCfg) => {
      const mesh = createDriftingLog();
      mesh.position.set(logCfg.x, 0, logCfg.z);
      mesh.rotation.y = logCfg.angle;
      this.regattaGroup.add(mesh);
      this.logs.push({
        x: logCfg.x,
        z: logCfg.z,
        anchorX: logCfg.x,
        anchorZ: logCfg.z,
        angle: logCfg.angle,
        mesh,
      });
    });

    this.lightingRig.applyPreset(this.config.lighting);
  }

  private buildEvacEntities(): void {
    this.clearModeEntities();
    this.evacGroup.visible = true;

    // Oil slicks + barrels
    for (const oil of OIL_HAZARDS) {
      const g = createOilHazardGroup(this.textures);
      g.position.set(oil.x, 0, oil.z);
      this.evacGroup.add(g);
    }

    // Smoke screen emitters (visual ambient puff anchors)
    for (const sm of SMOKE_SCREENS) {
      const ring = new THREE.Mesh(
        new THREE.CircleGeometry(sm.radius, 24),
        new THREE.MeshBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(sm.x, 0.08, sm.z);
      this.evacGroup.add(ring);
    }

    // Spawn 4 initial pickup zones
    const initialIndices = [0, 2, 4, 6];
    for (const idx of initialIndices) {
      this.spawnPickupZone(idx);
    }

    this.lightingRig.applyPreset(this.config.lighting);
  }

  private spawnPickupZone(spotIndex: number): void {
    const spot = EVAC_PICKUP_SPOTS[spotIndex];
    const group = new THREE.Group();
    group.position.set(spot.x, 0, spot.z);

    // Water pickup perimeter ring
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(13.5, 15.2, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      }),
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.12;
    group.add(ringMesh);

    // Tactical strobe flashlight beacon on buoy/shore post
    const strobePost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 }),
    );
    strobePost.position.y = 1.1;
    group.add(strobePost);

    const strobeMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xf97316,
      emissiveIntensity: 3.5,
      roughness: 0.15,
    });
    const strobeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), strobeMat);
    strobeSphere.position.y = 2.3;
    group.add(strobeSphere);

    const strobeLight = new THREE.PointLight(0xf97316, 8, 28, 1.8);
    strobeLight.position.y = 2.6;
    group.add(strobeLight);

    // 4 soldiers standing by the flare
    const soldierMeshes: THREE.Group[] = [];
    for (let i = 0; i < 4; i++) {
      const s = createCharacterModel(0x4b5d3b, 0x364428).group;
      const ang = (i / 4) * Math.PI * 2;
      s.position.set(Math.cos(ang) * 2.5, 0.1, Math.sin(ang) * 2.5);
      s.rotation.y = ang + Math.PI;
      group.add(s);
      soldierMeshes.push(s);
    }

    this.evacGroup.add(group);
    this.pickupZones.push({
      spotIndex,
      x: spot.x,
      z: spot.z,
      soldiersRemaining: 4,
      group,
      ringMesh,
      strobeMat,
      strobeLight,
      soldierMeshes,
      smokeTimer: 0,
    });
  }

  public setLighting(preset: LightingPreset): void {
    this.config.lighting = preset;
    this.lightingRig.applyPreset(preset);
    const isDusk = preset === 'dusk';
    for (const r of this.racers) {
      r.boatHandle.headlight.intensity = isDusk ? 42 : 0;
    }
  }

  public startGame(config: GameConfig): void {
    this.audio.unlock();
    this.config = {
      ...config,
      playerCount: config.rival === 'split' ? 2 : 1,
    };
    this.wakeNodes = [];
    this.particles = [];
    this.elapsedTime = 0;
    this.remainingTime = 180;
    this.mortarSpawnTimer = 5.0;
    this.aircraftSpawnTimer = 6.5;
    this.supportHeliTimer = 14.0;
    this.winnerId = null;
    this.winnerName = '';
    this.finishReason = '';
    this.lastCountdownInt = 4;
    this.introTriggeredWhistle = false;
    this.introShot2CutDone = false;
    this.goBannerTimer = 0;

    this.setupRacers(this.config.rival);
    if (this.config.mode === 'regatta') {
      this.buildRegattaEntities();
    } else {
      this.buildEvacEntities();
    }
    this.setLighting(this.config.lighting);

    // Start 5.0-second 3-shot dynamic intro:
    // Shot 1 (0-2s): Fast low flyover over Lake Bucierz & narrows with twin assault helicopters
    // Shot 2 (2-4s): Major on Oleszno pier raises binoculars watching paratroopers splash down
    // Shot 3 (4-5s): Sweep back behind Major + "GO OFFICER!" whistle + sprint down the pier
    this.phase = 'intro';
    this.phaseTimer = 0;
    this.cam1Pos.set(22, 11.5, 56);
    this.cam1Look.set(8, 3.5, -28);
    this.cam2Pos.copy(this.cam1Pos);
    this.cam2Look.copy(this.cam1Look);
    this.cam1Fov = 54;
    this.cam2Fov = 54;

    this.spawnIntroAirdrop();
    this.audio.playHelicopterFlyover(2.3);
    this.emitHud();
  }

  public skipIntro(): void {
    if (this.phase !== 'intro') return;
    if (!this.introTriggeredWhistle) {
      this.introTriggeredWhistle = true;
      this.audio.playCountdownBeep(true);
    }
    const p1 = this.racers[0];
    if (p1) {
      p1.runnerHandle.binoculars.visible = false;
      p1.runnerHandle.rightArm.rotation.set(0, 0, 0);
      p1.runnerHandle.leftArm.rotation.set(0, 0, 0);
    }
    this.goBannerTimer = 1.6;
    this.finishIntroTransition();
  }

  private finishIntroTransition(): void {
    const p1 = this.racers[0];
    if (p1) {
      p1.runnerHandle.binoculars.visible = false;
      p1.runnerHandle.rightArm.rotation.set(0, 0, 0);
      p1.runnerHandle.leftArm.rotation.set(0, 0, 0);
    }
    this.phase = 'playing';
    if (this.config.mode === 'regatta') {
      // Remove scenic intro paratroopers so Regatta focuses cleanly on the 7 yellow buoys
      for (let i = this.paratroopers.length - 1; i >= 0; i--) {
        if (this.paratroopers[i].isIntro) {
          this.airSupportGroup.remove(this.paratroopers[i].model.group);
          this.airSupportGroup.remove(this.paratroopers[i].pickupRing);
          this.paratroopers.splice(i, 1);
        }
      }
    }
    this.emitHud();
  }

  public setTouchInput(x: number, y: number, action: boolean): void {
    this.touchInput.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchInput.y = THREE.MathUtils.clamp(y, -1, 1);
    this.touchInput.action = action;
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.goBannerTimer = 0;
    this.audio.stopEngines();
    this.clearModeEntities();
    this.dockTargetRing.visible = false;
    this.setupRacers('solo');
    this.emitHud();
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.emitHud();
    return next;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera1.aspect = w / h;
    this.camera1.updateProjectionMatrix();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      if (this.phase !== 'menu') e.preventDefault();
    }
    if (this.phase === 'intro' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) {
      this.skipIntro();
      return;
    }
    if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      this.zoomDist = Math.max(32, this.zoomDist - 5);
    } else if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      this.zoomDist = Math.min(108, this.zoomDist + 5);
    } else if (e.code === 'KeyM' && this.phase !== 'menu') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleWheel = (e: WheelEvent): void => {
    this.zoomDist = THREE.MathUtils.clamp(this.zoomDist + e.deltaY * 0.03, 32, 108);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    scale: number,
    color: number,
  ): void {
    if (this.particles.length >= 320) this.particles.shift();
    this.particles.push({ x, y, z, vx, vy, vz, age: 0, maxAge, scale, color });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.getElapsedTime();
    this.waterShaderUniforms.uTime.value = elapsed;

    if (!this.contextLost) {
      this.updateSimulation(dt, elapsed);
      this.renderFrame();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.animFrameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.animFrameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.animFrameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.animFrameId = window.setTimeout(cb, 80);
      }
    };
    this.animFrameId = window.setTimeout(poll, 5);
  }

  private updateSimulation(dt: number, totalTime: number): void {
    // Animate buoys & wind streaks even during intro/menu
    this.updateAmbientAnimations(dt, totalTime);

    if (this.phase === 'menu') {
      // Live scenic orbital pan over Oleszno pier and Lake Bucierz Duży
      const t = totalTime * 0.14;
      const targetX = 12 + Math.sin(t) * 28;
      const targetZ = -105 + Math.cos(t * 0.7) * 25;
      this.cam1Look.set(targetX, 0, targetZ);
      this.cam1Pos.set(targetX - 42 + Math.cos(t) * 18, 48, targetZ + 58);
      this.cam1Fov = THREE.MathUtils.damp(this.cam1Fov, 46, 4, dt);
      this.lightingRig.updateSunFollow(targetX, targetZ);
      return;
    }

    if (this.phase === 'intro') {
      this.phaseTimer += dt;
      this.updateAirAndDrops(dt, totalTime);

      const p1 = this.racers[0];
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const aspect = Math.max(0.4, w / Math.max(1, h));

      const camShoulder = pierLocalToWorld(-0.45, 31.2);
      const lookShoulder = pierLocalToWorld(8, 108);
      const shoulderY = PIER_DECK_Y + 2.22;

      if (this.phaseTimer < 2.0) {
        // Shot 1 (0-2s): Fast low flyover from forested narrows toward Oleszno pier under twin helicopters
        const p = Math.min(1, this.phaseTimer / 2.0);
        const ease = p * p * (3 - 2 * p);
        const pierMid = pierLocalToWorld(0, 18);
        this.cam1Pos.set(
          THREE.MathUtils.lerp(22, 6, ease),
          THREE.MathUtils.lerp(11.5, 16.5, ease),
          THREE.MathUtils.lerp(56, -78, ease),
        );
        this.cam1Look.set(
          THREE.MathUtils.lerp(8, pierMid.x, ease),
          THREE.MathUtils.lerp(4.0, 2.5, ease),
          THREE.MathUtils.lerp(-28, pierMid.z, ease),
        );
        this.cam1Fov = THREE.MathUtils.damp(this.cam1Fov, aspect < 1 ? 62 : 52, 6, dt);
      } else if (this.phaseTimer < 4.0) {
        // Shot 2 (2-4s): Close-up behind Major at pier head raising binoculars as paratroopers splash into water
        if (!this.introShot2CutDone) {
          this.introShot2CutDone = true;
          this.cam1Pos.set(camShoulder.x, shoulderY, camShoulder.z);
          this.cam1Look.set(lookShoulder.x, 7.5, lookShoulder.z);
          this.cam1Fov = aspect < 1 ? 56 : 44;
        }
        const localT = this.phaseTimer - 2.0;
        const sway = Math.sin(localT * 1.4) * 0.28;
        this.cam1Pos.set(camShoulder.x + sway * 0.25, shoulderY, camShoulder.z);
        this.cam1Look.set(
          lookShoulder.x + sway * 2.5,
          THREE.MathUtils.lerp(7.5, 1.2, Math.min(1, localT / 1.85)),
          lookShoulder.z,
        );
        this.cam1Fov = THREE.MathUtils.damp(this.cam1Fov, aspect < 1 ? 56 : 44, 5, dt);

        if (p1) {
          p1.runnerHandle.binoculars.visible = true;
          p1.runnerHandle.rightArm.rotation.x = THREE.MathUtils.damp(
            p1.runnerHandle.rightArm.rotation.x,
            -1.66,
            10,
            dt,
          );
          p1.runnerHandle.rightArm.rotation.z = THREE.MathUtils.damp(
            p1.runnerHandle.rightArm.rotation.z,
            0.22,
            10,
            dt,
          );
        }
      } else {
        // Shot 3 (4-5s): Swift sweep up & back behind Major, flash "GO OFFICER!", start sprint toward boat
        if (!this.introTriggeredWhistle) {
          this.introTriggeredWhistle = true;
          this.audio.playCountdownBeep(true);
          this.goBannerTimer = 1.8;
        }
        if (this.goBannerTimer > 0) {
          this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
        }

        if (p1) {
          p1.runnerHandle.binoculars.visible = false;
          p1.runnerHandle.rightArm.rotation.z = THREE.MathUtils.damp(
            p1.runnerHandle.rightArm.rotation.z,
            0,
            12,
            dt,
          );
          // Sprint burst along the front pier walkway toward boat slip P1
          const slipTarget = BOAT_SLIPS.p1.pierTarget;
          const dx = slipTarget.x - p1.footX;
          const dz = slipTarget.z - p1.footZ;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.2) {
            const nx = dx / dist;
            const nz = dz / dist;
            p1.footX += nx * 8.6 * dt;
            p1.footZ += nz * 8.6 * dt;
            p1.footHeading = Math.atan2(nx, nz);
            p1.stridePhase += dt * 16;
            const swing = Math.sin(p1.stridePhase) * 0.78;
            p1.runnerHandle.group.position.set(p1.footX, PIER_DECK_Y, p1.footZ);
            p1.runnerHandle.group.rotation.y = p1.footHeading;
            p1.runnerHandle.leftLeg.rotation.x = swing;
            p1.runnerHandle.rightLeg.rotation.x = -swing;
            p1.runnerHandle.leftArm.rotation.x = -swing * 0.85;
            p1.runnerHandle.rightArm.rotation.x = swing * 0.85;
          }
        }

        const p = Math.min(1, (this.phaseTimer - 4.0) / (this.introDuration - 4.0));
        const ease = 1 - Math.pow(1 - p, 3);
        const endFraming = this.computeGameplayCameraTarget(p1, aspect);

        this.cam1Pos.set(
          THREE.MathUtils.lerp(camShoulder.x, endFraming.posX, ease),
          THREE.MathUtils.lerp(shoulderY, endFraming.posY, ease),
          THREE.MathUtils.lerp(camShoulder.z, endFraming.posZ, ease),
        );
        this.cam1Look.set(
          THREE.MathUtils.lerp(lookShoulder.x, endFraming.lookX, ease),
          THREE.MathUtils.lerp(1.5, 0, ease),
          THREE.MathUtils.lerp(lookShoulder.z, endFraming.lookZ, ease),
        );
        this.cam1Fov = THREE.MathUtils.lerp(aspect < 1 ? 56 : 44, endFraming.fov, ease);
      }

      this.cam2Pos.copy(this.cam1Pos);
      this.cam2Look.copy(this.cam1Look);
      this.cam2Fov = this.cam1Fov;
      this.lightingRig.updateSunFollow(this.cam1Look.x, this.cam1Look.z);

      if (this.phaseTimer >= this.introDuration) {
        this.finishIntroTransition();
      }
      this.emitHudThrottled(dt);
      return;
    }

    if (this.phase === 'countdown') {
      this.phaseTimer -= dt;
      const currentInt = Math.ceil(this.phaseTimer);
      if (currentInt !== this.lastCountdownInt && currentInt >= 1 && currentInt <= 3) {
        this.lastCountdownInt = currentInt;
        this.audio.playCountdownBeep(false);
      }
      this.updateCameras(dt);
      if (this.phaseTimer <= 0) {
        this.phase = 'playing';
        this.goBannerTimer = 1.4;
        this.audio.playCountdownBeep(true);
      }
      this.emitHudThrottled(dt);
      return;
    }

    if (this.phase === 'playing') {
      this.elapsedTime += dt;
      if (this.goBannerTimer > 0) {
        this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
      }

      this.updateAirAndDrops(dt, totalTime);

      if (this.config.mode === 'evacuation') {
        this.remainingTime = Math.max(0, this.remainingTime - dt);
        this.updateEvacSimulation(dt, totalTime);
        if (this.remainingTime <= 0) {
          this.finishEvacuation();
        }
      } else {
        this.updateRegattaSimulation(dt);
      }

      // Update each racer (foot sprint or boat physics)
      for (const racer of this.racers) {
        this.updateRacer(racer, dt, totalTime);
      }

      // Boat-to-boat elastic bump
      this.resolveBoatToBoatCollision();

      // Update engine audio (pitch rises noticeably during +30% boost)
      const r1 = this.racers[0];
      const r2 = this.racers[1];
      const p1Spd = r1 ? (Math.hypot(r1.boatVx, r1.boatVz) / 24) * (1 + 0.28 * r1.boostLevel) : 0;
      const p2Spd = r2 ? (Math.hypot(r2.boatVx, r2.boatVz) / 24) * (1 + 0.28 * r2.boostLevel) : 0;
      this.audio.updateEngines(
        p1Spd,
        r1?.stage === 'boat',
        p2Spd,
        r2?.stage === 'boat' && !r2.isBot,
      );

      this.updateCameras(dt);
      this.emitHudThrottled(dt);
      return;
    }

    // Finished state: gently hold cameras & stop engines
    this.audio.stopEngines();
    this.updateCameras(dt);
    this.emitHudThrottled(dt);
  }

  private updateAmbientAnimations(dt: number, totalTime: number): void {
    // Animate buoys bobbing & arrow bobbing
    this.buoys.forEach((b, i) => {
      b.group.position.y = Math.sin(totalTime * 2.2 + i) * 0.14;
      b.group.rotation.z = Math.sin(totalTime * 1.6 + i) * 0.05;
      b.arrowGroup.position.y = 4.6 + Math.sin(totalTime * 3.5 + i) * 0.25;
    });

    // Drifting logs gentle drift & bob
    this.logs.forEach((l, i) => {
      l.x = l.anchorX + Math.sin(totalTime * 0.35 + i * 1.4) * 4.5;
      l.z = l.anchorZ + Math.cos(totalTime * 0.28 + i * 1.1) * 3.5;
      l.mesh.position.set(l.x, Math.sin(totalTime * 2.0 + i) * 0.07, l.z);
      l.mesh.rotation.y = l.angle + Math.sin(totalTime * 0.4 + i) * 0.12;
    });

    // Wind streaks moving across the central narrows
    if (this.regattaGroup.visible) {
      for (const ws of this.windStreaks) {
        ws.position.x -= dt * 22;
        ws.position.z += dt * 3.0;
        if (ws.position.x < CROSSWIND_ZONE.minX) {
          ws.position.x = CROSSWIND_ZONE.maxX;
          ws.position.z =
            CROSSWIND_ZONE.minZ + Math.random() * (CROSSWIND_ZONE.maxZ - CROSSWIND_ZONE.minZ);
        }
      }
    }

    // Update wake foam nodes
    for (let i = this.wakeNodes.length - 1; i >= 0; i--) {
      const w = this.wakeNodes[i];
      w.age += dt;
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      if (w.age >= w.maxAge) {
        this.wakeNodes.splice(i, 1);
      }
    }
    this.wakeInstanced.count = this.wakeNodes.length;
    for (let i = 0; i < this.wakeNodes.length; i++) {
      const w = this.wakeNodes[i];
      const life = w.age / w.maxAge;
      const s = w.scale * (1 + life * 2.4) * (1 - life * 0.65);
      _dummy.position.set(w.x, 0.06, w.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(s, 1, s);
      _dummy.updateMatrix();
      this.wakeInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.wakeInstanced.instanceMatrix.needsUpdate = true;

    // Update 3D particles (smoke, water droplets, plumes)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.age >= p.maxAge) {
        this.particles.splice(i, 1);
      }
    }
    this.particleInstanced.count = this.particles.length;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const life = p.age / p.maxAge;
      const s = p.scale * (1 + life * 1.4) * (1 - life * 0.7);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(life * 2, life * 3, 0);
      _dummy.scale.setScalar(Math.max(0.05, s));
      _dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, _dummy.matrix);
      _color.setHex(p.color);
      this.particleInstanced.setColorAt(i, _color);
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }

    // Smoke screen clouds in Evacuation mode
    if (this.evacGroup.visible && this.phase === 'playing') {
      for (const sm of SMOKE_SCREENS) {
        if (Math.random() < dt * 8) {
          const ang = Math.random() * Math.PI * 2;
          const r = Math.random() * sm.radius * 0.7;
          this.spawnParticle(
            sm.x + Math.cos(ang) * r,
            0.5,
            sm.z + Math.sin(ang) * r,
            (Math.random() - 0.5) * 1.5,
            1.4 + Math.random() * 1.1,
            (Math.random() - 0.5) * 1.5,
            2.4,
            2.2 + Math.random() * 1.4,
            0xcbd5e1,
          );
        }
      }
    }
  }

  private updateRegattaSimulation(_dt: number): void {
    const p1 = this.racers[0];
    const anyReturning = this.racers.some((r) => r.returningToDock && !r.finished);
    this.dockTargetRing.visible = anyReturning;

    // Color buoys based on Player 1's progress (green once cleared, bright yellow if next)
    this.buoys.forEach((b, idx) => {
      const cleared = p1 && p1.buoysCleared > idx;
      const isNext = p1 && p1.buoysCleared === idx;
      if (cleared) {
        (b.floatMesh.material as THREE.MeshStandardMaterial).color.setHex(0x10b981);
        b.beaconMat.color.setHex(0x6ee7b7);
        b.beaconMat.emissive.setHex(0x10b981);
        b.arrowGroup.visible = false;
      } else {
        (b.floatMesh.material as THREE.MeshStandardMaterial).color.setHex(
          isNext ? 0xfde047 : 0xf59e0b,
        );
        b.beaconMat.color.setHex(0xfef08a);
        b.beaconMat.emissive.setHex(0xf59e0b);
        b.arrowGroup.visible = true;
      }
    });
  }

  private updateEvacSimulation(dt: number, totalTime: number): void {
    // Show unloading zone ring whenever someone is carrying soldiers
    const anyCarrying = this.racers.some((r) => r.stage === 'boat' && r.carriedSoldiers > 0);
    this.dockTargetRing.visible = anyCarrying;

    // Update pickup zones: orange smoke plumes & blinking strobe flashlight
    for (let i = this.pickupZones.length - 1; i >= 0; i--) {
      const pz = this.pickupZones[i];
      const blink = Math.sin(totalTime * 11.0 + i * 2.1) > 0.2;
      pz.strobeMat.emissiveIntensity = blink ? 4.5 : 0.3;
      if (pz.strobeLight) pz.strobeLight.intensity = blink ? 11 : 0.8;

      pz.smokeTimer += dt;
      if (pz.smokeTimer > 0.14) {
        pz.smokeTimer = 0;
        this.spawnParticle(
          pz.x + (Math.random() - 0.5) * 1.4,
          0.6,
          pz.z + (Math.random() - 0.5) * 1.4,
          -1.4 + (Math.random() - 0.5) * 0.9,
          3.4 + Math.random() * 1.2,
          (Math.random() - 0.5) * 0.9,
          2.2,
          1.25,
          0xf97316,
        );
      }

      // Show remaining soldier figures
      pz.soldierMeshes.forEach((sm, sIdx) => {
        sm.visible = sIdx < pz.soldiersRemaining;
        if (sm.visible) {
          sm.position.y = 0.1 + Math.abs(Math.sin(totalTime * 4 + sIdx)) * 0.12;
        }
      });

      // Respawn new spot if emptied
      if (pz.soldiersRemaining <= 0) {
        this.evacGroup.remove(pz.group);
        this.pickupZones.splice(i, 1);

        const activeIndices = new Set(this.pickupZones.map((p) => p.spotIndex));
        const candidates = EVAC_PICKUP_SPOTS.map((_, idx) => idx).filter(
          (idx) => !activeIndices.has(idx),
        );
        if (candidates.length > 0) {
          const nextIdx = candidates[Math.floor(Math.random() * candidates.length)];
          this.spawnPickupZone(nextIdx);
        }
      }
    }

    // Spawn mortar strikes periodically
    this.mortarSpawnTimer -= dt;
    if (this.mortarSpawnTimer <= 0) {
      this.mortarSpawnTimer = 3.2 + Math.random() * 1.8;
      this.spawnMortarNearBoats();
    }

    // Update active mortars (2.5s warning circle -> water geyser blast)
    for (let i = this.mortars.length - 1; i >= 0; i--) {
      const m = this.mortars[i];
      if (!m.exploded) {
        m.timer += dt;
        const p = Math.min(1, m.timer / m.duration);
        m.fillMesh.scale.setScalar(0.05 + p * 0.95);
        (m.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(p * 24) * 0.3;

        if (m.timer >= m.duration) {
          m.exploded = true;
          m.ringMesh.visible = false;
          m.fillMesh.visible = false;
          m.plumeGroup.visible = true;
          this.audio.playExplosion();

          // Burst of water plume droplets
          for (let k = 0; k < 22; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 2 + Math.random() * 8;
            this.spawnParticle(
              m.x,
              1.0,
              m.z,
              Math.cos(ang) * spd,
              8 + Math.random() * 12,
              Math.sin(ang) * spd,
              1.1,
              1.1,
              0xe0f2fe,
            );
          }

          // Blast shockwave onto nearby boats
          for (const r of this.racers) {
            if (r.stage !== 'boat') continue;
            const dx = r.boatX - m.x;
            const dz = r.boatZ - m.z;
            const dist = Math.hypot(dx, dz);
            if (dist < m.radius + 4) {
              const force = (1 - dist / (m.radius + 5)) * 26;
              const nx = dist > 0.1 ? dx / dist : 1;
              const nz = dist > 0.1 ? dz / dist : 0;
              r.boatVx += nx * force;
              r.boatVz += nz * force;
              r.cameraShake = 0.85;
            }
          }
        }
      } else {
        m.plumeTimer += dt;
        const p = m.plumeTimer / 0.85;
        m.plumeGroup.scale.set(1 + p * 0.8, Math.sin(p * Math.PI) * 1.35, 1 + p * 0.8);
        if (m.plumeTimer >= 0.85) {
          this.evacGroup.remove(m.ringMesh);
          this.evacGroup.remove(m.fillMesh);
          this.evacGroup.remove(m.plumeGroup);
          this.mortars.splice(i, 1);
        }
      }
    }

  }

  private updateAirAndDrops(dt: number, totalTime: number): void {
    // 1. Dynamic Support Helicopters (every 25-40s in both game modes)
    if (this.phase === 'playing') {
      this.supportHeliTimer -= dt;
      if (this.supportHeliTimer <= 0) {
        this.supportHeliTimer = 25 + Math.random() * 14;
        this.spawnSupportHelicopters();
      }

      // Evacuation mode periodic paratrooper drops
      if (this.config.mode === 'evacuation') {
        this.aircraftSpawnTimer -= dt;
        if (this.aircraftSpawnTimer <= 0 && this.aircraft.length < 3 && this.paratroopers.length < 7) {
          this.aircraftSpawnTimer = 10.0 + Math.random() * 5.0;
          this.spawnAirdropAircraft();
        }
      }
    }

    const useSearchlight = this.config.lighting === 'dusk' || this.config.lighting === 'mist';
    const isDusk = this.config.lighting === 'dusk';

    // 2. Update all active aircraft (airdrops + support patrol + orbiting helicopters)
    for (let i = this.aircraft.length - 1; i >= 0; i--) {
      const a = this.aircraft[i];
      a.life += dt;

      let bankAngle = -a.turnRate * 3.8;
      if (a.role === 'support_orbit') {
        a.orbitAngle += a.orbitAngularSpeed * dt;
        const nextX = a.orbitCenterX + Math.cos(a.orbitAngle) * a.orbitRadius;
        const nextZ = a.orbitCenterZ + Math.sin(a.orbitAngle) * a.orbitRadius;
        const dx = nextX - a.x;
        const dz = nextZ - a.z;
        a.x = nextX;
        a.z = nextZ;
        a.heading = Math.atan2(dx, dz);
        bankAngle = -0.26 * Math.sign(a.orbitAngularSpeed);
      } else {
        a.heading += a.turnRate * dt;
        const vx = Math.sin(a.heading) * a.speed;
        const vz = Math.cos(a.heading) * a.speed;
        a.x += vx * dt;
        a.z += vz * dt;
      }

      const group = a.heliHandle ? a.heliHandle.group : a.planeHandle!.group;
      const body = a.heliHandle ? a.heliHandle.bodyGroup : a.planeHandle!.bodyGroup;
      group.position.set(a.x, a.y, a.z);
      group.rotation.y = a.heading;
      body.rotation.z = bankAngle;
      body.rotation.x = a.kind === 'heli' ? 0.12 : 0;

      if (a.heliHandle) {
        const hh = a.heliHandle;
        hh.mainRotor.rotation.y += dt * 30;
        hh.tailRotor.rotation.x += dt * 40;
        hh.shadowDisc.position.set(0, -a.y + 0.09, 0);

        // Helicopter spotlight cone over water/survivors in Dusk & Mist
        if (useSearchlight) {
          let targetWorldX = a.x + Math.sin(a.heading + Math.sin(totalTime * 1.1) * 0.35) * 18;
          let targetWorldZ = a.z + Math.cos(a.heading + Math.sin(totalTime * 1.1) * 0.35) * 18;
          let bestDist = 85;

          for (const p of this.paratroopers) {
            const d = Math.hypot(p.x - a.x, p.z - a.z);
            if (d < bestDist) {
              bestDist = d;
              targetWorldX = p.x;
              targetWorldZ = p.z;
            }
          }
          if (bestDist >= 85) {
            for (const pz of this.pickupZones) {
              if (pz.soldiersRemaining <= 0) continue;
              const d = Math.hypot(pz.x - a.x, pz.z - a.z);
              if (d < bestDist) {
                bestDist = d;
                targetWorldX = pz.x;
                targetWorldZ = pz.z;
              }
            }
          }
          if (bestDist >= 85 && this.config.mode === 'regatta') {
            for (const b of REGATTA_BUOYS) {
              const d = Math.hypot(b.x - a.x, b.z - a.z);
              if (d < bestDist) {
                bestDist = d;
                targetWorldX = b.x;
                targetWorldZ = b.z;
              }
            }
          }

          // Convert world target into helicopter group's local space
          const dx = targetWorldX - a.x;
          const dz = targetWorldZ - a.z;
          const cosH = Math.cos(-a.heading);
          const sinH = Math.sin(-a.heading);
          const localX = dx * cosH + dz * sinH;
          const localZ = -dx * sinH + dz * cosH;

          hh.searchTarget.position.set(localX, -a.y + 0.2, localZ);
          hh.searchLight.intensity = isDusk ? 175 : 75;
          hh.searchCone.visible = true;
          hh.searchConeMat.opacity = isDusk ? 0.14 : 0.065;

          _vec3.set(targetWorldX, 0.2, targetWorldZ);
          hh.searchCone.lookAt(_vec3);
          const distBeam = Math.hypot(dx, a.y - 0.2, dz);
          hh.searchCone.scale.set(1, 1, Math.max(0.5, distBeam / 32));
        } else {
          hh.searchLight.intensity = 0;
          hh.searchCone.visible = false;
        }

        // Rotor downwash ripples & gentle surface spray directly under helicopter
        a.downwashTimer += dt;
        if (a.downwashTimer >= 0.34) {
          a.downwashTimer = 0;
          if (signedDistanceToLake(a.x, a.z) < -3) {
            this.spawnWaterRipple(a.x, a.z, 7.5);
            for (let k = 0; k < 2; k++) {
              const ang = Math.random() * Math.PI * 2;
              this.spawnParticle(
                a.x + Math.cos(ang) * 2,
                0.25,
                a.z + Math.sin(ang) * 2,
                Math.cos(ang) * 5.5,
                0.9,
                Math.sin(ang) * 5.5,
                0.55,
                0.38,
                0xe0f2fe,
              );
            }
          }
        }

        // Wing/skid air-streak vapor trails on low-flying assault helicopters
        if (a.y < 23 && Math.random() < dt * 28) {
          const rightX = Math.cos(a.heading);
          const rightZ = -Math.sin(a.heading);
          const fwdX = Math.sin(a.heading);
          const fwdZ = Math.cos(a.heading);
          for (const side of [-2.4, 2.4]) {
            this.spawnParticle(
              a.x + rightX * side - fwdX * 3.2,
              a.y + 0.6,
              a.z + rightZ * side - fwdZ * 3.2,
              -fwdX * 5 + (Math.random() - 0.5) * 1.2,
              (Math.random() - 0.5) * 0.6,
              -fwdZ * 5 + (Math.random() - 0.5) * 1.2,
              0.65,
              0.45,
              0xf1f5f9,
            );
          }
        }
      } else if (a.planeHandle) {
        a.planeHandle.propLeft.rotation.z += dt * 42;
        a.planeHandle.propRight.rotation.z -= dt * 42;
      }

      if (a.dropCooldown > 0) a.dropCooldown -= dt;
      const distToDrop = Math.hypot(a.x - a.dropX, a.z - a.dropZ);
      if (a.dropsRemaining > 0 && a.dropCooldown <= 0 && distToDrop < a.dropTriggerDist) {
        a.dropsRemaining--;
        a.dropCooldown = a.isIntro ? 0.36 : 0.65;
        this.spawnParatrooper(a.x, a.y - 2.5, a.z, a.dropFallSpeed, a.isIntro);
      }

      if (a.life >= a.maxLife) {
        this.airSupportGroup.remove(group);
        this.aircraft.splice(i, 1);
      }
    }

    // 3. Update descending & water-landed paratroopers
    for (let i = this.paratroopers.length - 1; i >= 0; i--) {
      const p = this.paratroopers[i];
      if (!p.landed) {
        p.y -= p.fallSpeed * dt;
        p.x += p.driftVx * dt;
        p.z += p.driftVz * dt;

        // Keep paratrooper over safe water if wind nudges close to shore
        const sdf = signedDistanceToLake(p.x, p.z);
        if (sdf > -6) {
          const n = lakeShoreNormal(p.x, p.z);
          p.x -= n.x * (sdf + 6);
          p.z -= n.z * (sdf + 6);
        }

        p.model.group.position.set(p.x, p.y, p.z);
        p.model.group.rotation.z = Math.sin(totalTime * 2.4 + i) * 0.14;
        p.model.group.rotation.x = Math.cos(totalTime * 1.9 + i) * 0.08;
        p.pickupRing.position.set(p.x, 0.1, p.z);
        p.pickupRing.scale.setScalar(0.35 + (1 - Math.min(1, p.y / 48)) * 0.65);

        if (p.y <= 0) {
          p.y = 0;
          p.landed = true;
          p.model.chuteGroup.visible = false;
          p.model.group.rotation.set(0, totalTime + i, 0);
          p.model.group.position.set(p.x, -0.35, p.z);
          p.pickupRing.scale.setScalar(1);
          this.audio.playSplash(0.6);
          this.spawnWaterRipple(p.x, p.z, 8.5);

          for (let k = 0; k < 12; k++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 2 + Math.random() * 4.5;
            this.spawnParticle(
              p.x,
              0.25,
              p.z,
              Math.cos(ang) * spd,
              3.5 + Math.random() * 4.5,
              Math.sin(ang) * spd,
              0.7,
              0.5,
              0xe0f2fe,
            );
          }
        }
      } else {
        // Bob gently in water & signal with strobe + orange flare smoke
        p.model.group.position.y = -0.35 + Math.sin(totalTime * 2.8 + i) * 0.08;
        const blink = Math.sin(totalTime * 10 + i * 1.7) > 0.15;
        p.model.beaconMat.emissiveIntensity = blink ? 4.5 : 0.35;
        p.model.beaconLight.intensity = blink ? 9 : 0.6;
        p.pickupRing.rotation.z = totalTime * 0.8;

        p.smokeTimer += dt;
        if (p.smokeTimer > 0.22) {
          p.smokeTimer = 0;
          this.spawnParticle(
            p.x,
            0.7,
            p.z,
            -1.1 + (Math.random() - 0.5) * 0.6,
            2.9 + Math.random() * 0.8,
            (Math.random() - 0.5) * 0.6,
            1.8,
            0.95,
            0xf97316,
          );
        }
      }
    }

    // 4. Update expanding splash & rotor downwash water ripples
    for (let i = this.waterRipples.length - 1; i >= 0; i--) {
      const wr = this.waterRipples[i];
      wr.age += dt;
      const t = wr.age / wr.maxAge;
      wr.mesh.scale.setScalar(1 + t * wr.maxScale);
      (wr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
      if (wr.age >= wr.maxAge) {
        this.airSupportGroup.remove(wr.mesh);
        (wr.mesh.geometry as THREE.BufferGeometry).dispose();
        (wr.mesh.material as THREE.Material).dispose();
        this.waterRipples.splice(i, 1);
      }
    }
  }

  private spawnIntroAirdrop(): void {
    // Two low-flying assault helicopters sweeping from the narrows toward Oleszno pier & northern basin
    const dropPoint1 = pierLocalToWorld(10, 92);
    const startPoint1 = { x: 24, z: -22 };
    const endPoint1 = pierLocalToWorld(6, 138);
    const dx = endPoint1.x - startPoint1.x;
    const dz = endPoint1.z - startPoint1.z;
    const heading = Math.atan2(dx, dz);
    const speed = 34;

    const leadHandle = createHelicopterModel(this.textures.contactShadow);
    leadHandle.group.position.set(startPoint1.x, 16.5, startPoint1.z);
    leadHandle.group.rotation.y = heading;
    this.airSupportGroup.add(leadHandle.group);

    this.aircraft.push({
      kind: 'heli',
      role: 'airdrop',
      x: startPoint1.x,
      y: 16.5,
      z: startPoint1.z,
      heading,
      speed,
      turnRate: 0.06,
      dropTriggerDist: 30,
      dropX: dropPoint1.x,
      dropZ: dropPoint1.z,
      dropsRemaining: 2,
      dropCooldown: 0,
      dropFallSpeed: 11.2,
      orbitCenterX: 0,
      orbitCenterZ: 0,
      orbitRadius: 0,
      orbitAngle: 0,
      orbitAngularSpeed: 0,
      downwashTimer: 0,
      isIntro: true,
      life: 0,
      maxLife: 5.5,
      heliHandle: leadHandle,
    });

    // Wingman assault helicopter flying in low echelon formation
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const wingStartX = startPoint1.x + rightX * 14 - fwdX * 14;
    const wingStartZ = startPoint1.z + rightZ * 14 - fwdZ * 14;
    const wingDrop = pierLocalToWorld(24, 108);

    const wingHandle = createHelicopterModel(this.textures.contactShadow);
    wingHandle.group.position.set(wingStartX, 19.0, wingStartZ);
    wingHandle.group.rotation.y = heading;
    this.airSupportGroup.add(wingHandle.group);

    this.aircraft.push({
      kind: 'heli',
      role: 'airdrop',
      x: wingStartX,
      y: 19.0,
      z: wingStartZ,
      heading,
      speed,
      turnRate: 0.055,
      dropTriggerDist: 30,
      dropX: wingDrop.x,
      dropZ: wingDrop.z,
      dropsRemaining: 2,
      dropCooldown: 0.18,
      dropFallSpeed: 11.6,
      orbitCenterX: 0,
      orbitCenterZ: 0,
      orbitRadius: 0,
      orbitAngle: 0,
      orbitAngularSpeed: 0,
      downwashTimer: 0.16,
      isIntro: true,
      life: 0,
      maxLife: 5.8,
      heliHandle: wingHandle,
    });
  }

  private spawnSupportHelicopters(): void {
    const orbitVariant = Math.random() < 0.4;
    if (orbitVariant) {
      // Helicopter circling over the central narrows with searchlight & rotor downwash
      const center = { x: 10, z: 28 };
      const radius = 32;
      const startAngle = Math.random() * Math.PI * 2;
      const x = center.x + Math.cos(startAngle) * radius;
      const z = center.z + Math.sin(startAngle) * radius;
      const altitude = 24;
      const heliHandle = createHelicopterModel(this.textures.contactShadow);
      heliHandle.group.position.set(x, altitude, z);
      this.airSupportGroup.add(heliHandle.group);

      this.aircraft.push({
        kind: 'heli',
        role: 'support_orbit',
        x,
        y: altitude,
        z,
        heading: startAngle + Math.PI / 2,
        speed: 15,
        turnRate: 0,
        dropTriggerDist: 0,
        dropX: 0,
        dropZ: 0,
        dropsRemaining: 0,
        dropCooldown: 0,
        dropFallSpeed: 0,
        orbitCenterX: center.x,
        orbitCenterZ: center.z,
        orbitRadius: radius,
        orbitAngle: startAngle,
        orbitAngularSpeed: 0.45,
        downwashTimer: 0,
        isIntro: false,
        life: 0,
        maxLife: 22,
        heliHandle,
      });
      return;
    }

    // Slow patrol helicopter over lake / survivors, optionally with formation wingman
    const target =
      this.pickupZones[0] ??
      (this.paratroopers.length > 0 ? this.paratroopers[0] : { x: 40, z: -30 });
    const angle = Math.random() * Math.PI * 2;
    const dist = 190;
    const startX = target.x - Math.sin(angle) * dist;
    const startZ = target.z - Math.cos(angle) * dist;
    const altitude = 24;
    const speed = 17;

    const leadHandle = createHelicopterModel(this.textures.contactShadow);
    leadHandle.group.position.set(startX, altitude, startZ);
    this.airSupportGroup.add(leadHandle.group);

    this.aircraft.push({
      kind: 'heli',
      role: 'support_patrol',
      x: startX,
      y: altitude,
      z: startZ,
      heading: angle,
      speed,
      turnRate: (Math.random() > 0.5 ? 1 : -1) * 0.025,
      dropTriggerDist: 0,
      dropX: 0,
      dropZ: 0,
      dropsRemaining: 0,
      dropCooldown: 0,
      dropFallSpeed: 0,
      orbitCenterX: 0,
      orbitCenterZ: 0,
      orbitRadius: 0,
      orbitAngle: 0,
      orbitAngularSpeed: 0,
      downwashTimer: 0,
      isIntro: false,
      life: 0,
      maxLife: (dist * 2.15) / speed,
      heliHandle: leadHandle,
    });

    // 55% chance of a wingman helicopter trailing in echelon formation
    if (Math.random() < 0.55) {
      const rightX = Math.cos(angle);
      const rightZ = -Math.sin(angle);
      const fwdX = Math.sin(angle);
      const fwdZ = Math.cos(angle);
      const wingX = startX + rightX * 15 - fwdX * 18;
      const wingZ = startZ + rightZ * 15 - fwdZ * 18;
      const wingHandle = createHelicopterModel(this.textures.contactShadow);
      wingHandle.group.position.set(wingX, altitude + 3, wingZ);
      this.airSupportGroup.add(wingHandle.group);

      this.aircraft.push({
        kind: 'heli',
        role: 'support_patrol',
        x: wingX,
        y: altitude + 3,
        z: wingZ,
        heading: angle,
        speed,
        turnRate: 0.025,
        dropTriggerDist: 0,
        dropX: 0,
        dropZ: 0,
        dropsRemaining: 0,
        dropCooldown: 0,
        dropFallSpeed: 0,
        orbitCenterX: 0,
        orbitCenterZ: 0,
        orbitRadius: 0,
        orbitAngle: 0,
        orbitAngularSpeed: 0,
        downwashTimer: 0.16,
        isIntro: false,
        life: 0,
        maxLife: (dist * 2.15) / speed,
        heliHandle: wingHandle,
      });
    }
  }

  private spawnAirdropAircraft(): void {
    const dropCandidates = [
      { x: 105, z: -118 },
      { x: 48, z: -72 },
      { x: 12, z: 28 },
      { x: -12, z: 145 },
      { x: -135, z: 185 },
      { x: 175, z: -115 },
    ];
    const dropTarget = dropCandidates[Math.floor(Math.random() * dropCandidates.length)];
    const kind: 'heli' | 'plane' = Math.random() < 0.5 ? 'heli' : 'plane';
    const speed = kind === 'heli' ? 24 : 40;
    const altitude = kind === 'heli' ? 36 : 52;
    const entryAngle = Math.random() * Math.PI * 2;
    const startDist = 225;
    const startX = dropTarget.x - Math.sin(entryAngle) * startDist;
    const startZ = dropTarget.z - Math.cos(entryAngle) * startDist;
    const turnRate = (Math.random() > 0.5 ? 1 : -1) * (0.04 + Math.random() * 0.04);

    let heliHandle: HelicopterModelHandle | undefined;
    let planeHandle: TransportPlaneModelHandle | undefined;
    if (kind === 'heli') {
      heliHandle = createHelicopterModel(this.textures.contactShadow);
      heliHandle.group.position.set(startX, altitude, startZ);
      this.airSupportGroup.add(heliHandle.group);
    } else {
      planeHandle = createTransportPlaneModel();
      planeHandle.group.position.set(startX, altitude, startZ);
      this.airSupportGroup.add(planeHandle.group);
    }

    this.aircraft.push({
      kind,
      role: 'airdrop',
      x: startX,
      y: altitude,
      z: startZ,
      heading: entryAngle,
      speed,
      turnRate,
      dropTriggerDist: 32,
      dropX: dropTarget.x,
      dropZ: dropTarget.z,
      dropsRemaining: Math.random() < 0.55 ? 2 : 1,
      dropCooldown: 0,
      dropFallSpeed: 5.8,
      orbitCenterX: 0,
      orbitCenterZ: 0,
      orbitRadius: 0,
      orbitAngle: 0,
      orbitAngularSpeed: 0,
      downwashTimer: 0,
      isIntro: false,
      life: 0,
      maxLife: (startDist * 2.1) / speed,
      heliHandle,
      planeHandle,
    });
  }

  private spawnParatrooper(
    x: number,
    y: number,
    z: number,
    fallSpeed = 5.6,
    isIntro = false,
  ): void {
    const model = createParatrooperModel();
    model.group.position.set(x, y, z);
    this.airSupportGroup.add(model.group);

    const pickupRing = new THREE.Mesh(
      new THREE.RingGeometry(8.5, 9.8, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      }),
    );
    pickupRing.rotation.x = -Math.PI / 2;
    pickupRing.position.set(x, 0.1, z);
    this.airSupportGroup.add(pickupRing);

    this.paratroopers.push({
      x,
      y,
      z,
      driftVx: -1.4 + (Math.random() - 0.5) * 0.8,
      driftVz: 0.5 + (Math.random() - 0.5) * 0.8,
      fallSpeed,
      landed: false,
      isIntro,
      smokeTimer: 0,
      pickupRing,
      model,
    });
  }

  private spawnWaterRipple(x: number, z: number, maxScale = 8.5): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.75, 28),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.09, z);
    this.airSupportGroup.add(mesh);
    this.waterRipples.push({ mesh, age: 0, maxAge: 1.25, maxScale });
  }

  private spawnMortarNearBoats(): void {
    const boatingRacers = this.racers.filter((r) => r.stage === 'boat');
    if (boatingRacers.length === 0) return;
    const target = boatingRacers[Math.floor(Math.random() * boatingRacers.length)];
    // Predict slightly ahead of boat so player can dodge!
    const tx = target.boatX + target.boatVx * 1.1 + (Math.random() - 0.5) * 18;
    const tz = target.boatZ + target.boatVz * 1.1 + (Math.random() - 0.5) * 18;
    if (signedDistanceToLake(tx, tz) > -4) return;

    const radius = 11.5;
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.9, radius, 32),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(tx, 0.14, tz);

    const fillMesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius - 0.8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
      }),
    );
    fillMesh.rotation.x = -Math.PI / 2;
    fillMesh.position.set(tx, 0.11, tz);
    fillMesh.scale.setScalar(0.05);

    const plumeGroup = new THREE.Group();
    plumeGroup.position.set(tx, 0, tz);
    const plumeCone = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xf0f9ff,
        roughness: 0.4,
        transparent: true,
        opacity: 0.88,
      }),
    );
    plumeCone.position.y = 7.5;
    plumeGroup.add(plumeCone);
    plumeGroup.visible = false;

    this.evacGroup.add(ringMesh, fillMesh, plumeGroup);
    this.mortars.push({
      x: tx,
      z: tz,
      timer: 0,
      duration: 2.5,
      radius,
      exploded: false,
      plumeTimer: 0,
      ringMesh,
      fillMesh,
      plumeGroup,
    });
  }

  private updateRacer(r: RacerEntity, dt: number, totalTime: number): void {
    if (r.splashCooldown > 0) r.splashCooldown -= dt;
    if (r.cameraShake > 0) r.cameraShake = Math.max(0, r.cameraShake - dt * 1.4);
    if (r.oilPenaltyTimer > 0) r.oilPenaltyTimer = Math.max(0, r.oilPenaltyTimer - dt);
    if (r.stunTimer > 0) r.stunTimer = Math.max(0, r.stunTimer - dt);

    if (r.stage === 'foot') {
      this.updateFootRacer(r, dt);
    } else {
      this.updateBoatRacer(r, dt, totalTime);
    }
  }

  private getHumanInput(id: 1 | 2): { x: number; y: number; action: boolean } {
    if (this.config.rival !== 'split' && id === 1) {
      // In Solo & 1P vs Bot, human can use WASD, Arrow keys, Space/Enter, and mobile touch controls
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? -1 : 0;
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
      const up = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
      const down = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? -1 : 0;
      const x = THREE.MathUtils.clamp(left + right + this.touchInput.x, -1, 1);
      const y = THREE.MathUtils.clamp(up + down + this.touchInput.y, -1, 1);
      const action =
        this.keys.has('Space') ||
        this.keys.has('Enter') ||
        this.keys.has('NumpadEnter') ||
        this.touchInput.action;
      return { x, y, action };
    }

    if (id === 1) {
      const left = this.keys.has('KeyA') ? -1 : 0;
      const right = this.keys.has('KeyD') ? 1 : 0;
      const up = this.keys.has('KeyW') ? 1 : 0;
      const down = this.keys.has('KeyS') ? -1 : 0;
      return {
        x: THREE.MathUtils.clamp(left + right + this.touchInput.x, -1, 1),
        y: THREE.MathUtils.clamp(up + down + this.touchInput.y, -1, 1),
        action: this.keys.has('Space') || this.touchInput.action,
      };
    } else {
      const left = this.keys.has('ArrowLeft') ? -1 : 0;
      const right = this.keys.has('ArrowRight') ? 1 : 0;
      const up = this.keys.has('ArrowUp') ? 1 : 0;
      const down = this.keys.has('ArrowDown') ? -1 : 0;
      return {
        x: left + right,
        y: up + down,
        action: this.keys.has('Enter') || this.keys.has('NumpadEnter'),
      };
    }
  }

  private updateFootRacer(r: RacerEntity, dt: number): void {
    let moveX = 0;
    let moveZ = 0;
    let boostPressed = false;

    if (!r.isBot) {
      const inp = this.getHumanInput(r.id);
      moveX = inp.x;
      moveZ = -inp.y; // W/Up = -Z (North / up-screen)
      boostPressed = inp.action;
    } else {
      // Smart bot follows front pier walkway directly to its corner boat slip
      const wpList = [
        pierLocalToWorld(r.id === 1 ? -14.2 : 14.2, 34.5),
        { x: r.boatX, z: r.boatZ },
      ];
      const target = wpList[Math.min(r.botPierStep, wpList.length - 1)];
      const dx = target.x - r.footX;
      const dz = target.z - r.footZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2 && r.botPierStep < wpList.length - 1) {
        r.botPierStep++;
      }
      if (dist > 0.2) {
        moveX = dx / dist;
        moveZ = dz / dist;
      }
    }

    // Smoothly interpolate sprint boost (+30%)
    r.boostLevel = THREE.MathUtils.damp(r.boostLevel, boostPressed ? 1 : 0, 5.5, dt);

    const mag = Math.hypot(moveX, moveZ);
    const onDeckOrShore = isOnPierOrShoreApron(r.footX, r.footZ);
    const lakeDist = signedDistanceToLake(r.footX, r.footZ);
    const wasInWater = r.inWater;
    r.inWater = !onDeckOrShore && lakeDist < 0;

    if (r.inWater && !wasInWater) {
      this.audio.playSplash(0.65);
      for (let k = 0; k < 8; k++) {
        this.spawnParticle(
          r.footX,
          0.2,
          r.footZ,
          (Math.random() - 0.5) * 4,
          2.5 + Math.random() * 2,
          (Math.random() - 0.5) * 4,
          0.55,
          0.45,
          0xe0f2fe,
        );
      }
    }

    const baseSpeed = (r.inWater ? 3.8 : 9.4) * (1 + 0.3 * r.boostLevel);
    if (mag > 0.05) {
      const nx = moveX / mag;
      const nz = moveZ / mag;
      r.footX += nx * baseSpeed * dt;
      r.footZ += nz * baseSpeed * dt;
      r.footHeading = Math.atan2(nx, nz);
      r.stridePhase += dt * (r.inWater ? 7 : 14) * (1 + 0.25 * r.boostLevel);
    } else {
      r.stridePhase = 0;
    }

    // Clamp runner to pier/beach area so they don't wander off map
    const { u, v } = worldToPierLocal(r.footX, r.footZ);
    if (v < -16 || Math.abs(u) > 25 || v > 44) {
      const clampedU = THREE.MathUtils.clamp(u, -24, 24);
      const clampedV = THREE.MathUtils.clamp(v, -15, 43);
      const w = pierLocalToWorld(clampedU, clampedV);
      r.footX = w.x;
      r.footZ = w.z;
    }

    // Position 3D runner figure
    const targetY = r.inWater
      ? -0.45
      : onDeckOrShore && worldToPierLocal(r.footX, r.footZ).v >= 0.8
        ? PIER_DECK_Y
        : terrainHeightAt(r.footX, r.footZ);

    r.runnerHandle.group.position.set(r.footX, targetY, r.footZ);
    r.runnerHandle.group.rotation.y = r.footHeading;

    // Stride limb animation
    const swing = mag > 0.05 ? Math.sin(r.stridePhase) * 0.75 : 0;
    r.runnerHandle.leftLeg.rotation.x = swing;
    r.runnerHandle.rightLeg.rotation.x = -swing;
    r.runnerHandle.leftArm.rotation.x = -swing * 0.8;
    r.runnerHandle.rightArm.rotation.x = swing * 0.8;

    // Automatic boarding as soon as runner reaches their boat slip (no extra key press needed)
    const distToBoat = Math.hypot(r.boatX - r.footX, r.boatZ - r.footZ);
    if (distToBoat < 5.6) {
      r.stage = 'boat';
      r.runnerHandle.group.visible = false;
      r.boatHandle.driverFigure.visible = true;
      this.audio.playPickupChirp();
    }
  }

  private updateBoatRacer(r: RacerEntity, dt: number, totalTime: number): void {
    let throttleInput = 0;
    let steerInput = 0;
    let boostPressed = false;

    if (r.stunTimer > 0) {
      throttleInput = 0;
      steerInput = 0;
      boostPressed = false;
    } else if (!r.isBot) {
      const inp = this.getHumanInput(r.id);
      throttleInput = inp.y; // +1 forward, -1 brake/reverse
      steerInput = -inp.x; // A (-1) -> +steer (turn CCW / left), D (+1) -> -steer (turn CW / right)
      boostPressed = inp.action;
    } else {
      const ai = this.computeBotSteering(r);
      throttleInput = ai.throttle;
      steerInput = ai.steer;
    }

    // Smooth interpolated +30% speed boost (with wider turning radius)
    r.boostLevel = THREE.MathUtils.damp(r.boostLevel, boostPressed ? 1 : 0, 4.2, dt);

    // Check environmental zones
    r.inCrosswind =
      this.config.mode === 'regatta' &&
      r.boatX > CROSSWIND_ZONE.minX &&
      r.boatX < CROSSWIND_ZONE.maxX &&
      r.boatZ > CROSSWIND_ZONE.minZ &&
      r.boatZ < CROSSWIND_ZONE.maxZ;

    r.inShallows =
      this.config.mode === 'regatta' &&
      REED_SHALLOWS.some((s) => Math.hypot(r.boatX - s.x, r.boatZ - s.z) < s.radius);

    r.inSmoke =
      this.config.mode === 'evacuation' &&
      SMOKE_SCREENS.some((s) => Math.hypot(r.boatX - s.x, r.boatZ - s.z) < s.radius);

    if (this.config.mode === 'evacuation') {
      for (const oil of OIL_HAZARDS) {
        if (Math.hypot(r.boatX - oil.x, r.boatZ - oil.z) < oil.radius) {
          if (r.oilPenaltyTimer <= 0.1) this.audio.playSplash(0.5);
          r.oilPenaltyTimer = 3.2;
        }
      }
    }

    // Mass scaling from carried soldiers in Evacuation mode (0..6)
    const massFactor = 1 + r.carriedSoldiers * 0.085;
    const oilScale = r.oilPenaltyTimer > 0 ? 0.62 : 1.0;
    const shallowScale = r.inShallows ? 0.45 : 1.0;

    const fwdX = Math.sin(r.boatHeading);
    const fwdZ = Math.cos(r.boatHeading);

    // Steering with realistic boat turn rate (wider turn with heavy load or +30% turbo boost)
    const speed = Math.hypot(r.boatVx, r.boatVz);
    const fwdSpeed = r.boatVx * fwdX + r.boatVz * fwdZ;
    const boostTurnScale = 1 - 0.36 * r.boostLevel;
    const turnAuthority =
      (Math.min(1, 0.35 + speed / 10) / (1 + r.carriedSoldiers * 0.06)) * boostTurnScale;
    const reverseSign = fwdSpeed < -1.5 ? -1 : 1;
    r.boatHeading += steerInput * 2.25 * turnAuthority * reverseSign * dt;

    // Thrust (+30% smooth boost on Space/Enter/Touch Boost)
    const boostThrustMult = 1 + 0.3 * r.boostLevel;
    const maxThrust =
      (throttleInput >= 0 ? 32 * oilScale * shallowScale : 17 * oilScale) * boostThrustMult;
    const accel = (throttleInput * maxThrust) / massFactor;
    r.boatVx += fwdX * accel * dt;
    r.boatVz += fwdZ * accel * dt;
    r.throttle = THREE.MathUtils.damp(r.throttle, throttleInput, 6, dt);

    // Crosswind drift in central narrows
    if (r.inCrosswind) {
      r.boatVx += CROSSWIND_ZONE.forceX * dt;
      r.boatVz += CROSSWIND_ZONE.forceZ * dt;
    }

    // Gentle rotor downwash wind push beneath low-flying support helicopters
    for (const ac of this.aircraft) {
      if (ac.kind !== 'heli' || ac.y > 32) continue;
      const dx = r.boatX - ac.x;
      const dz = r.boatZ - ac.z;
      const d = Math.hypot(dx, dz);
      if (d < 16 && d > 0.2) {
        const push = (1 - d / 16) * 7.5 * dt;
        r.boatVx += (dx / d) * push;
        r.boatVz += (dz / d) * push;
      }
    }

    // Wake wave interference from rival boat's fresh wake trail
    for (let i = this.wakeNodes.length - 1; i >= 0; i -= 3) {
      const wn = this.wakeNodes[i];
      if (wn.ownerId === r.id || wn.age > 2.4) continue;
      const dx = r.boatX - wn.x;
      const dz = r.boatZ - wn.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < 30 && dSq > 0.2) {
        const dist = Math.sqrt(dSq);
        const push = (1 - dist / 5.5) * 14 * dt;
        r.boatVx += (dx / dist) * push;
        r.boatVz += (dz / dist) * push;
        r.boatRoll += Math.sin(totalTime * 18) * 0.08 * dt;
      }
    }

    // Anisotropic water drag (low along keel, higher laterally for realistic stern drift)
    const newFwdX = Math.sin(r.boatHeading);
    const newFwdZ = Math.cos(r.boatHeading);
    const newRightX = Math.cos(r.boatHeading);
    const newRightZ = -Math.sin(r.boatHeading);

    const vFwd = r.boatVx * newFwdX + r.boatVz * newFwdZ;
    const vLat = r.boatVx * newRightX + r.boatVz * newRightZ;

    const longDrag = Math.exp(-(r.inShallows ? 2.8 : 1.15) * dt);
    const latDrag = Math.exp(-3.4 * dt); // allows smooth stern drift!
    const dampedFwd = vFwd * longDrag;
    const dampedLat = vLat * latDrag;

    r.boatVx = newFwdX * dampedFwd + newRightX * dampedLat;
    r.boatVz = newFwdZ * dampedFwd + newRightZ * dampedLat;

    // Integrate position
    r.boatX += r.boatVx * dt;
    r.boatZ += r.boatVz * dt;

    // Shoreline & Islet SDF collision sliding
    const sdf = signedDistanceToLake(r.boatX, r.boatZ);
    const boatRadius = 2.6;
    if (sdf > -boatRadius) {
      const n = lakeShoreNormal(r.boatX, r.boatZ);
      const overlap = sdf + boatRadius;
      // Push back into lake (-normal points toward water)
      r.boatX -= n.x * overlap;
      r.boatZ -= n.z * overlap;
      const vn = r.boatVx * n.x + r.boatVz * n.z;
      if (vn > 0) {
        r.boatVx -= n.x * vn * 1.35;
        r.boatVz -= n.z * vn * 1.35;
      }
    }

    // Pier collision & Evacuation unloading check
    const pierHit = resolvePierBoatCollision(r.boatX, r.boatZ, 2.5);
    if (pierHit.hit) {
      const impactSpeed = Math.hypot(r.boatVx, r.boatVz);
      r.boatX += pierHit.pushX;
      r.boatZ += pierHit.pushZ;
      r.boatVx *= -0.35;
      r.boatVz *= -0.35;

      // High-speed pier crash in Evacuation mode causes 2s stun!
      if (this.config.mode === 'evacuation' && impactSpeed > 13.5 && r.stunTimer <= 0) {
        r.stunTimer = 2.0;
        r.cameraShake = 0.9;
        this.audio.playCollisionThud();
      } else if (impactSpeed > 6) {
        this.audio.playCollisionThud();
      }
    }

    // Drifting logs collision (Regatta)
    if (this.config.mode === 'regatta') {
      for (const l of this.logs) {
        const dx = r.boatX - l.x;
        const dz = r.boatZ - l.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4.2 && dist > 0.01) {
          const nx = dx / dist;
          const nz = dz / dist;
          r.boatX += nx * (4.2 - dist);
          r.boatZ += nz * (4.2 - dist);
          r.boatVx = r.boatVx * 0.45 + nx * 5.0;
          r.boatVz = r.boatVz * 0.45 + nz * 5.0;
          if (r.splashCooldown <= 0) {
            r.splashCooldown = 0.4;
            this.audio.playCollisionThud();
          }
        }
      }

      // Check Regatta Buoy progression
      if (!r.finished && !r.returningToDock) {
        const targetBuoy = REGATTA_BUOYS[r.buoysCleared];
        if (Math.hypot(r.boatX - targetBuoy.x, r.boatZ - targetBuoy.z) < 13.5) {
          r.buoysCleared++;
          if (!r.isBot) this.audio.playBuoyChime();
          if (r.buoysCleared >= REGATTA_BUOYS.length) {
            r.returningToDock = true;
          }
        }
      } else if (r.returningToDock && !r.finished) {
        const slip = r.id === 1 ? BOAT_SLIPS.p1 : BOAT_SLIPS.p2;
        if (
          Math.hypot(r.boatX - slip.x, r.boatZ - slip.z) < 13.5 ||
          pierHit.inUnloadingZone
        ) {
          r.finished = true;
          r.finishTime = this.elapsedTime;
          this.audio.playOffloadSuccess();
          this.finishRegatta(r);
        }
      }
    } else {
      // Evacuation mode: pick up soldiers at orange smoke zones or landed airdrop paratroopers
      if (r.carriedSoldiers < 6 && r.stunTimer <= 0) {
        // Check landed paratroopers first (instant pickup on contact)
        for (let pi = this.paratroopers.length - 1; pi >= 0; pi--) {
          const p = this.paratroopers[pi];
          if (!p.landed) continue;
          if (Math.hypot(r.boatX - p.x, r.boatZ - p.z) < 11.5) {
            r.carriedSoldiers++;
            if (!r.isBot) this.audio.playPickupChirp();
            this.airSupportGroup.remove(p.model.group);
            this.airSupportGroup.remove(p.pickupRing);
            this.paratroopers.splice(pi, 1);
            if (r.carriedSoldiers >= 6) break;
          }
        }
      }

      if (r.carriedSoldiers < 6 && r.stunTimer <= 0) {
        let inAnyZone = false;
        for (const pz of this.pickupZones) {
          if (pz.soldiersRemaining > 0 && Math.hypot(r.boatX - pz.x, r.boatZ - pz.z) < 15.5) {
            inAnyZone = true;
            r.pickupProgress += dt;
            if (r.pickupProgress >= 0.42) {
              r.pickupProgress = 0;
              pz.soldiersRemaining--;
              r.carriedSoldiers++;
              if (!r.isBot) this.audio.playPickupChirp();
            }
            break;
          }
        }
        if (!inAnyZone) r.pickupProgress = 0;
      }

      // Unload at Oleszno pier unloading zone when braked/slowed down!
      const currSpeed = Math.hypot(r.boatVx, r.boatVz);
      if (pierHit.inUnloadingZone && r.carriedSoldiers > 0 && currSpeed < 10.5 && r.stunTimer <= 0) {
        r.evacuatedTotal += r.carriedSoldiers;
        r.carriedSoldiers = 0;
        if (!r.isBot) this.audio.playOffloadSuccess();
      }
    }

    // Update visible seated soldiers inside hull
    r.boatHandle.soldierSlots.forEach((slot, idx) => {
      slot.visible = idx < r.carriedSoldiers;
    });

    // Spawn white kilwater (wake) behind moving boat (amplified during +30% boost)
    const finalSpeed = Math.hypot(r.boatVx, r.boatVz);
    if (finalSpeed > 2.2) {
      const wakeSamples = r.boostLevel > 0.25 && finalSpeed > 6 ? 2 : 1;
      for (let ws = 0; ws < wakeSamples; ws++) {
        const sternX = r.boatX - newFwdX * (3.4 + ws * 0.7);
        const sternZ = r.boatZ - newFwdZ * (3.4 + ws * 0.7);
        const lateralOffset = (Math.random() - 0.5) * (1.1 + r.boostLevel * 0.9);
        if (this.wakeNodes.length >= 280) this.wakeNodes.shift();
        this.wakeNodes.push({
          x: sternX + newRightX * lateralOffset,
          z: sternZ + newRightZ * lateralOffset,
          vx: -newFwdX * (1.8 + r.boostLevel * 1.4) + newRightX * lateralOffset * 1.6,
          vz: -newFwdZ * (1.8 + r.boostLevel * 1.4) + newRightZ * lateralOffset * 1.6,
          age: 0,
          maxAge: 1.7 + Math.random() * 0.7,
          scale: (0.75 + Math.min(1.1, finalSpeed / 18)) * (1 + r.boostLevel * 0.35),
          ownerId: r.id,
        });
      }

      // Occasional crisp bow spray droplets at high speed
      if (finalSpeed > 12 && Math.random() < dt * (16 + r.boostLevel * 18)) {
        this.spawnParticle(
          r.boatX + newFwdX * 2.5 + newRightX * (Math.random() > 0.5 ? 1.1 : -1.1),
          0.35,
          r.boatZ + newFwdZ * 2.5 + newRightZ * (Math.random() > 0.5 ? 1.1 : -1.1),
          newRightX * (Math.random() - 0.5) * 4,
          2.2 + Math.random() * 1.8,
          newRightZ * (Math.random() - 0.5) * 4,
          0.45,
          0.38 + r.boostLevel * 0.14,
          0xf8fafc,
        );
      }
    }

    // Hull banking (roll), pitch on throttle, and bobbing on water waves
    const targetRoll = -steerInput * Math.min(0.24, (finalSpeed / 22) * 0.24);
    const targetPitch = -(r.throttle * (1 + 0.25 * r.boostLevel)) * 0.085;
    r.boatRoll = THREE.MathUtils.damp(r.boatRoll, targetRoll, 7, dt);
    r.boatPitch = THREE.MathUtils.damp(r.boatPitch, targetPitch, 6, dt);

    const waveY =
      Math.sin(r.boatX * 0.19 + totalTime * 2.1) * 0.06 +
      Math.cos(r.boatZ * 0.23 - totalTime * 1.7) * 0.05;
    const massSink = -r.carriedSoldiers * 0.032;

    r.boatHandle.group.position.set(r.boatX, waveY + massSink, r.boatZ);
    r.boatHandle.group.rotation.y = r.boatHeading;
    r.boatHandle.hullGroup.rotation.z = r.boatRoll;
    r.boatHandle.hullGroup.rotation.x = r.boatPitch;
    r.boatHandle.propeller.rotation.z += dt * (4 + finalSpeed * 2.2) * (1 + 0.35 * r.boostLevel);
  }

  private computeBotSteering(r: RacerEntity): { throttle: number; steer: number } {
    let tx = UNLOAD_DOCK_CENTER.x;
    let tz = UNLOAD_DOCK_CENTER.z;
    let slowApproach = false;

    if (this.config.mode === 'regatta') {
      if (r.returningToDock) {
        const slip = BOAT_SLIPS.p2;
        tx = slip.x;
        tz = slip.z;
      } else {
        const buoy = REGATTA_BUOYS[Math.min(r.buoysCleared, REGATTA_BUOYS.length - 1)];
        tx = buoy.x;
        tz = buoy.z;
      }
    } else {
      // Evacuation bot: go to nearest pickup zone or landed paratrooper unless carrying >= 5
      const landedDrops = this.paratroopers.filter((p) => p.landed);
      if (r.carriedSoldiers >= 5 || (this.pickupZones.length === 0 && landedDrops.length === 0)) {
        tx = UNLOAD_DOCK_CENTER.x;
        tz = UNLOAD_DOCK_CENTER.z;
        slowApproach = Math.hypot(tx - r.boatX, tz - r.boatZ) < 28;
      } else {
        let bestDist = Infinity;
        for (const pz of this.pickupZones) {
          if (pz.soldiersRemaining <= 0) continue;
          const d = Math.hypot(pz.x - r.boatX, pz.z - r.boatZ);
          if (d < bestDist) {
            bestDist = d;
            tx = pz.x;
            tz = pz.z;
          }
        }
        for (const p of landedDrops) {
          const d = Math.hypot(p.x - r.boatX, p.z - r.boatZ);
          if (d < bestDist) {
            bestDist = d;
            tx = p.x;
            tz = p.z;
          }
        }
        if (bestDist < 16) slowApproach = true;
      }
    }

    // If north of narrows and target is south of narrows (or vice versa), steer through narrows gate!
    if (r.boatZ < 0 && tz > 70) {
      tx = 12;
      tz = 35;
    } else if (r.boatZ > 70 && tz < 0) {
      tx = 10;
      tz = 32;
    }

    // Avoid mortar circles in Evacuation mode
    for (const m of this.mortars) {
      if (!m.exploded) {
        const dx = r.boatX - m.x;
        const dz = r.boatZ - m.z;
        const d = Math.hypot(dx, dz);
        if (d < m.radius + 8 && d > 0.1) {
          tx = r.boatX + (dx / d) * 24;
          tz = r.boatZ + (dz / d) * 24;
        }
      }
    }

    const desiredAngle = Math.atan2(tx - r.boatX, tz - r.boatZ);
    let diff = desiredAngle - r.boatHeading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const steer = THREE.MathUtils.clamp(diff * 1.8, -1, 1);
    const speed = Math.hypot(r.boatVx, r.boatVz);
    let throttle = Math.abs(diff) > 1.2 ? 0.45 : 0.92;
    if (slowApproach && speed > 7.5) throttle = -0.35;

    return { throttle, steer };
  }

  private resolveBoatToBoatCollision(): void {
    if (this.racers.length < 2) return;
    const a = this.racers[0];
    const b = this.racers[1];
    if (a.stage !== 'boat' || b.stage !== 'boat') return;

    const dx = b.boatX - a.boatX;
    const dz = b.boatZ - a.boatZ;
    const dist = Math.hypot(dx, dz);
    const minDist = 4.6;
    if (dist < minDist && dist > 0.01) {
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = (minDist - dist) * 0.5;
      a.boatX -= nx * overlap;
      a.boatZ -= nz * overlap;
      b.boatX += nx * overlap;
      b.boatZ += nz * overlap;

      const relVx = b.boatVx - a.boatVx;
      const relVz = b.boatVz - a.boatVz;
      const sepVel = relVx * nx + relVz * nz;
      if (sepVel < 0) {
        const impulse = -sepVel * 0.75;
        a.boatVx -= nx * impulse;
        a.boatVz -= nz * impulse;
        b.boatVx += nx * impulse;
        b.boatVz += nz * impulse;
        if (Math.abs(sepVel) > 5) this.audio.playCollisionThud();
      }
    }
  }

  private finishRegatta(winner: RacerEntity): void {
    this.phase = 'finished';
    this.winnerId = winner.id;
    this.winnerName = winner.name;
    this.finishReason =
      this.config.rival === 'solo'
        ? `Wyścig solo ukończony w czasie ${this.formatTime(this.elapsedTime)}`
        : `Ukończono regaty w czasie ${this.formatTime(this.elapsedTime)}`;
    this.emitHud();
  }

  private finishEvacuation(): void {
    this.phase = 'finished';
    const r1 = this.racers[0];
    const r2 = this.racers[1];
    if (!r2 || this.config.rival === 'solo') {
      this.winnerId = 1;
      this.winnerName = r1.name;
      this.finishReason = `Ewakuowano solo: ${r1.evacuatedTotal} żołnierzy na molo w Olesznie`;
    } else if (r1.evacuatedTotal > r2.evacuatedTotal) {
      this.winnerId = 1;
      this.winnerName = r1.name;
      this.finishReason = `Ewakuowano: ${r1.name} (${r1.evacuatedTotal}) · ${r2.name} (${r2.evacuatedTotal})`;
    } else if (r2.evacuatedTotal > r1.evacuatedTotal) {
      this.winnerId = 2;
      this.winnerName = r2.name;
      this.finishReason = `Ewakuowano: ${r1.name} (${r1.evacuatedTotal}) · ${r2.name} (${r2.evacuatedTotal})`;
    } else {
      this.winnerId = 0;
      this.winnerName = 'Remis';
      this.finishReason = `Ewakuowano: ${r1.name} (${r1.evacuatedTotal}) · ${r2.name} (${r2.evacuatedTotal})`;
    }
    this.audio.playOffloadSuccess();
    this.emitHud();
  }

  private formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  }

  private computeGameplayCameraTarget(
    r: RacerEntity,
    aspect: number,
  ): { posX: number; posY: number; posZ: number; lookX: number; lookZ: number; fov: number } {
    const pitchRad = (52 * Math.PI) / 180;
    const tx = r.stage === 'foot' ? r.footX : r.boatX;
    const tz = r.stage === 'foot' ? r.footZ : r.boatZ;
    const speed = r.stage === 'boat' ? Math.hypot(r.boatVx, r.boatVz) : 0;
    const speedRatio = THREE.MathUtils.clamp(speed / 24, 0, 1.35);

    // Wider framing on vertical/portrait mobile + dynamic pull-back with speed & BOOST +30%
    const portraitExtraDist = aspect < 1 ? (1 - Math.max(0.42, aspect)) * 22 : 0;
    const effDist = this.zoomDist + portraitExtraDist + speedRatio * 10 + r.boostLevel * 14;
    const height = effDist * Math.sin(pitchRad);
    const back = effDist * Math.cos(pitchRad);

    const leadX = r.stage === 'boat' ? r.boatVx * 0.48 : 0;
    const leadZ = r.stage === 'boat' ? r.boatVz * 0.48 : 0;

    const portraitFovBonus = aspect < 1 ? Math.min(20, (1 - Math.max(0.42, aspect)) * 36) : 0;
    const fov = 47 + portraitFovBonus + speedRatio * 2.5 + r.boostLevel * 4.5;

    return {
      posX: tx + leadX,
      posY: height,
      posZ: tz + leadZ + back,
      lookX: tx + leadX,
      lookZ: tz + leadZ,
      fov,
    };
  }

  private updateCameras(dt: number): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const split = this.config.rival === 'split' && this.phase !== 'menu';
    const aspect = split ? Math.max(0.4, w / 2 / Math.max(1, h)) : Math.max(0.4, w / Math.max(1, h));

    const updateSingleCam = (
      r: RacerEntity,
      camPos: THREE.Vector3,
      camLook: THREE.Vector3,
      currentFov: number,
    ): number => {
      const target = this.computeGameplayCameraTarget(r, aspect);
      const shakeX = r.cameraShake > 0 ? (Math.random() - 0.5) * r.cameraShake * 2.2 : 0;
      const shakeY = r.cameraShake > 0 ? (Math.random() - 0.5) * r.cameraShake * 1.6 : 0;

      camLook.x = THREE.MathUtils.damp(camLook.x, target.lookX, 6.2, dt);
      camLook.z = THREE.MathUtils.damp(camLook.z, target.lookZ, 6.2, dt);
      camPos.x = THREE.MathUtils.damp(camPos.x, target.posX + shakeX, 5.2, dt);
      camPos.y = THREE.MathUtils.damp(camPos.y, target.posY + shakeY, 4.5, dt);
      camPos.z = THREE.MathUtils.damp(camPos.z, target.posZ, 4.8, dt);
      return THREE.MathUtils.damp(currentFov, target.fov, 4.5, dt);
    };

    if (this.racers[0]) {
      this.cam1Fov = updateSingleCam(this.racers[0], this.cam1Pos, this.cam1Look, this.cam1Fov);
      this.lightingRig.updateSunFollow(this.cam1Look.x, this.cam1Look.z);
    }
    if (split && this.racers[1]) {
      this.cam2Fov = updateSingleCam(this.racers[1], this.cam2Pos, this.cam2Look, this.cam2Fov);
    }
  }

  private renderFrame(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const split = this.config.rival === 'split' && this.phase !== 'menu';

    if (!split) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.camera1.fov = this.cam1Fov;
      this.camera1.aspect = w / h;
      this.camera1.updateProjectionMatrix();
      this.camera1.position.copy(this.cam1Pos);
      this.camera1.lookAt(this.cam1Look);
      this.renderer.render(this.scene, this.camera1);
    } else {
      const halfW = Math.floor(w / 2);
      this.renderer.setScissorTest(true);

      // Left viewport: Player 1
      this.renderer.setViewport(0, 0, halfW, h);
      this.renderer.setScissor(0, 0, halfW, h);
      this.camera1.fov = this.cam1Fov;
      this.camera1.aspect = halfW / h;
      this.camera1.updateProjectionMatrix();
      this.camera1.position.copy(this.cam1Pos);
      this.camera1.lookAt(this.cam1Look);
      this.renderer.render(this.scene, this.camera1);

      // Right viewport: Player 2
      this.renderer.setViewport(halfW, 0, w - halfW, h);
      this.renderer.setScissor(halfW, 0, w - halfW, h);
      this.camera2.fov = this.cam2Fov;
      this.camera2.aspect = (w - halfW) / h;
      this.camera2.updateProjectionMatrix();
      this.camera2.position.copy(this.cam2Pos);
      this.camera2.lookAt(this.cam2Look);
      this.renderer.render(this.scene, this.camera2);
    }
  }

  private emitHudThrottled(dt: number): void {
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const players: PlayerHudState[] = this.racers.map((r) => {
      const x = r.stage === 'foot' ? r.footX : r.boatX;
      const z = r.stage === 'foot' ? r.footZ : r.boatZ;
      let targetX = r.boatX;
      let targetZ = r.boatZ;
      let targetLabel = 'Motorówka';

      if (r.stage === 'boat') {
        if (this.config.mode === 'regatta') {
          if (r.returningToDock) {
            const slip = r.id === 1 ? BOAT_SLIPS.p1 : BOAT_SLIPS.p2;
            targetX = slip.x;
            targetZ = slip.z;
            targetLabel = 'Powrót do boksu';
          } else {
            const buoy = REGATTA_BUOYS[Math.min(r.buoysCleared, REGATTA_BUOYS.length - 1)];
            targetX = buoy.x;
            targetZ = buoy.z;
            targetLabel = `Boja ${r.buoysCleared + 1}/7`;
          }
        } else {
          const landedDrops = this.paratroopers.filter((p) => p.landed);
          if (
            r.carriedSoldiers >= 6 ||
            (r.carriedSoldiers > 0 && this.pickupZones.length === 0 && landedDrops.length === 0)
          ) {
            targetX = UNLOAD_DOCK_CENTER.x;
            targetZ = UNLOAD_DOCK_CENTER.z;
            targetLabel = 'Rozładunek na molo';
          } else {
            let bestD = Infinity;
            for (const pz of this.pickupZones) {
              const d = Math.hypot(pz.x - x, pz.z - z);
              if (d < bestD) {
                bestD = d;
                targetX = pz.x;
                targetZ = pz.z;
                targetLabel =
                  r.carriedSoldiers > 0
                    ? 'Desant (lub powrót)'
                    : EVAC_PICKUP_SPOTS[pz.spotIndex].label;
              }
            }
            for (const p of landedDrops) {
              const d = Math.hypot(p.x - x, p.z - z);
              if (d < bestD) {
                bestD = d;
                targetX = p.x;
                targetZ = p.z;
                targetLabel = 'Spadochroniarz w wodzie';
              }
            }
          }
        }
      }

      const speedMs = r.stage === 'foot' ? 0 : Math.hypot(r.boatVx, r.boatVz);
      return {
        id: r.id,
        name: r.name,
        isBot: r.isBot,
        color: r.colorHex,
        stage: r.stage,
        inWater: r.inWater,
        speedKmh: Math.round(speedMs * 3.6),
        x,
        z,
        heading: r.stage === 'foot' ? r.footHeading : r.boatHeading,
        buoysCleared: r.buoysCleared,
        totalBuoys: REGATTA_BUOYS.length,
        returningToDock: r.returningToDock,
        finished: r.finished,
        finishTime: r.finishTime,
        carriedSoldiers: r.carriedSoldiers,
        maxCapacity: 6,
        evacuatedTotal: r.evacuatedTotal,
        inCrosswind: r.inCrosswind,
        inShallows: r.inShallows,
        inSmoke: r.inSmoke,
        oilPenaltyTimer: r.oilPenaltyTimer,
        stunTimer: r.stunTimer,
        boostLevel: r.boostLevel,
        isBoosting: r.boostLevel > 0.12,
        targetX,
        targetZ,
        targetLabel,
        targetDistance: Math.round(Math.hypot(targetX - x, targetZ - z)),
      };
    });

    const p1 = this.racers[0];
    const p2 = this.racers[1];

    this.onHudUpdate({
      phase: this.phase,
      mode: this.config.mode,
      rival: this.config.rival,
      playerCount: this.config.playerCount,
      lighting: this.config.lighting,
      countdownValue: Math.max(0, Math.ceil(this.phaseTimer)),
      introTimer: this.phase === 'intro' ? this.phaseTimer : 0,
      goBannerTimer: this.goBannerTimer,
      elapsedTime: this.elapsedTime,
      remainingTime: this.remainingTime,
      players,
      buoys: REGATTA_BUOYS.map((b, idx) => ({
        x: b.x,
        z: b.z,
        clearedByP1: p1 ? p1.buoysCleared > idx : false,
        clearedByP2: p2 ? p2.buoysCleared > idx : false,
        isNextForP1: p1 ? p1.buoysCleared === idx : false,
      })),
      pickups: [
        ...this.pickupZones.map((pz) => ({
          x: pz.x,
          z: pz.z,
          count: pz.soldiersRemaining,
          isAirdrop: false,
        })),
        ...this.paratroopers
          .filter((p) => p.landed)
          .map((p) => ({
            x: p.x,
            z: p.z,
            count: 1,
            isAirdrop: true,
          })),
      ],
      mortars: this.mortars
        .filter((m) => !m.exploded)
        .map((m) => ({
          x: m.x,
          z: m.z,
          progress: m.timer / m.duration,
          radius: m.radius,
        })),
      aircraft: this.aircraft.map((a) => ({
        x: a.x,
        z: a.z,
        heading: a.heading,
        kind: a.kind,
      })),
      winnerId: this.winnerId,
      winnerName: this.winnerName,
      finishReason: this.finishReason,
      muted: this.audio.isMuted(),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    clearTimeout(this.animFrameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.lightingRig.dispose();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
