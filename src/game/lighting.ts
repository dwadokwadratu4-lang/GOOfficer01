import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { LightingPreset } from './types';

export interface LightingRig {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  pierLights: THREE.PointLight[];
  duskEmissives: { material: THREE.MeshStandardMaterial; baseIntensity: number }[];
  applyPreset: (preset: LightingPreset) => void;
  updateSunFollow: (targetX: number, targetZ: number) => void;
  dispose: () => void;
}

export function createLightingRig(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): LightingRig {
  // Studio environment reflections for metallic boat trim, water speculars, and glass
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmremGenerator.dispose();

  const sunLight = new THREE.DirectionalLight(0xffdca8, 2.2);
  sunLight.position.set(120, 90, 80);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 480;
  const d = 140;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x88b4e6, 0x3b4928, 0.85);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.55);
  rimLight.position.set(-140, 65, -120);
  scene.add(rimLight);

  const pierLights: THREE.PointLight[] = [];
  const duskEmissives: { material: THREE.MeshStandardMaterial; baseIntensity: number }[] = [];

  const applyPreset = (preset: LightingPreset) => {
    if (preset === 'golden') {
      const skyColor = new THREE.Color(0xdca97a);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(0xd8a679, 0.0021);
      sunLight.color.setHex(0xffcb82);
      sunLight.intensity = 2.65;
      sunLight.position.set(160, 58, 95);
      hemiLight.color.setHex(0x9ac6f0);
      hemiLight.groundColor.setHex(0x554229);
      hemiLight.intensity = 0.82;
      rimLight.color.setHex(0xffe1b5);
      rimLight.intensity = 0.55;
      scene.environmentIntensity = 0.72;
      renderer.toneMappingExposure = 1.08;
      pierLights.forEach((l) => (l.intensity = 0));
      duskEmissives.forEach((e) => (e.material.emissiveIntensity = 0.15));
    } else if (preset === 'mist') {
      const skyColor = new THREE.Color(0xaec0cc);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(0xb2c3cf, 0.0044);
      sunLight.color.setHex(0xedf4fa);
      sunLight.intensity = 1.65;
      sunLight.position.set(95, 110, 65);
      hemiLight.color.setHex(0xd2e1eb);
      hemiLight.groundColor.setHex(0x4a5b48);
      hemiLight.intensity = 1.05;
      rimLight.color.setHex(0xcbe0ef);
      rimLight.intensity = 0.45;
      scene.environmentIntensity = 0.65;
      renderer.toneMappingExposure = 1.05;
      pierLights.forEach((l) => (l.intensity = 0));
      duskEmissives.forEach((e) => (e.material.emissiveIntensity = 0.25));
    } else {
      // 'dusk' - Zmierzch ze światłami na pomoście i bojach
      const skyColor = new THREE.Color(0x161f36);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(0x172038, 0.0028);
      sunLight.color.setHex(0x7d9be0);
      sunLight.intensity = 0.95;
      sunLight.position.set(-110, 75, -90);
      hemiLight.color.setHex(0x3a4f7a);
      hemiLight.groundColor.setHex(0x151d26);
      hemiLight.intensity = 0.68;
      rimLight.color.setHex(0xf59e60);
      rimLight.intensity = 0.52;
      scene.environmentIntensity = 0.42;
      renderer.toneMappingExposure = 1.25;
      pierLights.forEach((l) => (l.intensity = 16));
      duskEmissives.forEach((e) => (e.material.emissiveIntensity = e.baseIntensity));
    }
  };

  const updateSunFollow = (targetX: number, targetZ: number) => {
    const offsetX = sunLight.position.x - sunLight.target.position.x;
    const offsetZ = sunLight.position.z - sunLight.target.position.z;
    sunLight.target.position.set(targetX, 0, targetZ);
    sunLight.position.x = targetX + offsetX;
    sunLight.position.z = targetZ + offsetZ;
  };

  return {
    sunLight,
    hemiLight,
    rimLight,
    pierLights,
    duskEmissives,
    applyPreset,
    updateSunFollow,
    dispose: () => {
      envRT.dispose();
    },
  };
}
