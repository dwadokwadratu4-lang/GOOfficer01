import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTextures {
  woodPlank: THREE.CanvasTexture;
  terrainDetail: THREE.CanvasTexture;
  barracksWall: THREE.CanvasTexture;
  roofCorrugated: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  oilSlick: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Weathered wooden pier plank texture
  const [woodCanvas, wctx] = makeCanvas(512, 512);
  wctx.fillStyle = '#8b6e52';
  wctx.fillRect(0, 0, 512, 512);
  const plankCount = 12;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = (i % 3 === 0 ? -12 : i % 2 === 0 ? 8 : 0) + ((i * 37) % 15) - 7;
    const r = Math.min(255, Math.max(0, 140 + shade));
    const g = Math.min(255, Math.max(0, 112 + shade));
    const b = Math.min(255, Math.max(0, 82 + shade));
    wctx.fillStyle = `rgb(${r},${g},${b})`;
    wctx.fillRect(0, i * plankH + 2, 512, plankH - 3);
    // Grain streaks
    wctx.strokeStyle = 'rgba(48, 34, 22, 0.22)';
    wctx.lineWidth = 1.5;
    for (let k = 0; k < 7; k++) {
      const y = i * plankH + 5 + ((k * 7) % (plankH - 6));
      wctx.beginPath();
      wctx.moveTo(0, y);
      wctx.bezierCurveTo(170, y + (k % 2 ? 2 : -2), 340, y + (k % 2 ? -2 : 2), 512, y);
      wctx.stroke();
    }
    // Plank gap
    wctx.fillStyle = '#332417';
    wctx.fillRect(0, i * plankH, 512, 2.5);
  }
  const woodPlank = new THREE.CanvasTexture(woodCanvas);
  woodPlank.wrapS = THREE.RepeatWrapping;
  woodPlank.wrapT = THREE.RepeatWrapping;
  woodPlank.repeat.set(2, 6);
  woodPlank.colorSpace = THREE.SRGBColorSpace;
  woodPlank.anisotropy = maxAnisotropy;

  // 2. Terrain grass / pine needle / soil micro-texture
  const [terrCanvas, tctx] = makeCanvas(512, 512);
  tctx.fillStyle = '#4e633b';
  tctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const size = 2 + (i % 4);
    tctx.fillStyle = i % 3 === 0 ? 'rgba(105,124,74,0.28)' : i % 2 === 0 ? 'rgba(54,72,38,0.28)' : 'rgba(130,115,82,0.14)';
    tctx.fillRect(x, y, size, size);
  }
  const terrainDetail = new THREE.CanvasTexture(terrCanvas);
  terrainDetail.wrapS = THREE.RepeatWrapping;
  terrainDetail.wrapT = THREE.RepeatWrapping;
  terrainDetail.repeat.set(28, 28);
  terrainDetail.colorSpace = THREE.SRGBColorSpace;
  terrainDetail.anisotropy = maxAnisotropy;

  // 3. Military barracks wall with windows
  const [wallCanvas, bctx] = makeCanvas(512, 256);
  bctx.fillStyle = '#c8beaa';
  bctx.fillRect(0, 0, 512, 256);
  // Subtle stucco noise
  for (let i = 0; i < 1500; i++) {
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,55,45,0.06)';
    bctx.fillRect((i * 47) % 512, (i * 89) % 256, 3, 3);
  }
  // Two floors of barracks windows
  for (let row = 0; row < 2; row++) {
    const wy = 40 + row * 105;
    for (let col = 0; col < 8; col++) {
      const wx = 22 + col * 61;
      bctx.fillStyle = '#25313c';
      bctx.fillRect(wx, wy, 34, 52);
      bctx.strokeStyle = '#ece6d8';
      bctx.lineWidth = 3;
      bctx.strokeRect(wx, wy, 34, 52);
      // Window pane divider
      bctx.beginPath();
      bctx.moveTo(wx + 17, wy);
      bctx.lineTo(wx + 17, wy + 52);
      bctx.stroke();
    }
  }
  // Base plinth
  bctx.fillStyle = '#6f6b64';
  bctx.fillRect(0, 224, 512, 32);
  const barracksWall = new THREE.CanvasTexture(wallCanvas);
  barracksWall.wrapS = THREE.RepeatWrapping;
  barracksWall.wrapT = THREE.ClampToEdgeWrapping;
  barracksWall.colorSpace = THREE.SRGBColorSpace;
  barracksWall.anisotropy = maxAnisotropy;

  // 4. Slate / corrugated roof texture
  const [roofCanvas, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#383d44';
  rctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 8) {
    rctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
    rctx.fillRect(x, 0, 4, 256);
  }
  const roofCorrugated = new THREE.CanvasTexture(roofCanvas);
  roofCorrugated.wrapS = THREE.RepeatWrapping;
  roofCorrugated.wrapT = THREE.RepeatWrapping;
  roofCorrugated.repeat.set(4, 2);
  roofCorrugated.colorSpace = THREE.SRGBColorSpace;
  roofCorrugated.anisotropy = maxAnisotropy;

  // 5. Asphalt road texture
  const [aspCanvas, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#373b40';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    actx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    actx.fillRect((i * 31) % 256, (i * 59) % 256, 2, 2);
  }
  // Faint dashed center stripe
  actx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  actx.fillRect(124, 20, 8, 84);
  actx.fillRect(124, 148, 8, 84);
  const asphalt = new THREE.CanvasTexture(aspCanvas);
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(1, 12);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.anisotropy = maxAnisotropy;

  // 6. Soft radial sprite for wake foam, smoke, and flares
  const [partCanvas, pctx] = makeCanvas(128, 128);
  const grad = pctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  pctx.fillStyle = grad;
  pctx.fillRect(0, 0, 128, 128);
  const softParticle = new THREE.CanvasTexture(partCanvas);
  softParticle.colorSpace = THREE.SRGBColorSpace;

  // 7. Iridescent oil slick texture
  const [oilCanvas, octx] = makeCanvas(256, 256);
  const ograd = octx.createRadialGradient(128, 128, 10, 128, 128, 120);
  ograd.addColorStop(0, 'rgba(16, 18, 28, 0.92)');
  ograd.addColorStop(0.55, 'rgba(42, 36, 68, 0.78)');
  ograd.addColorStop(0.8, 'rgba(32, 82, 92, 0.45)');
  ograd.addColorStop(1, 'rgba(15, 23, 42, 0)');
  octx.fillStyle = ograd;
  octx.fillRect(0, 0, 256, 256);
  const oilSlick = new THREE.CanvasTexture(oilCanvas);
  oilSlick.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft contact shadow decal
  const [shadCanvas, sctx] = makeCanvas(128, 128);
  const sgrad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sgrad.addColorStop(0, 'rgba(0,0,0,0.55)');
  sgrad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  sgrad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    woodPlank,
    terrainDetail,
    barracksWall,
    roofCorrugated,
    asphalt,
    softParticle,
    oilSlick,
    contactShadow,
    dispose: () => {
      woodPlank.dispose();
      terrainDetail.dispose();
      barracksWall.dispose();
      roofCorrugated.dispose();
      asphalt.dispose();
      softParticle.dispose();
      oilSlick.dispose();
      contactShadow.dispose();
    },
  };
}
