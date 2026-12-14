import { BucierzGameEngine } from './game/engine';
import {
  BOAT_SLIPS,
  LAKE_ISLET,
  LAKE_POLYGON,
  PIER_ORIGIN,
  pierLocalToWorld,
} from './game/lakeGeography';
import type { GameConfig, HudSnapshot, PlayerHudState, RivalMode } from './game/types';

const root = document.getElementById('app')!;
const canvasMount = document.createElement('div');
canvasMount.className = 'canvas-mount';
root.appendChild(canvasMount);

const overlay = document.createElement('div');
overlay.className = 'overlay';
root.appendChild(overlay);

const touchLayer = document.createElement('div');
touchLayer.className = 'touch-layer';
root.appendChild(touchLayer);

const config: GameConfig = {
  mode: 'regatta',
  rival: 'solo',
  playerCount: 1,
  lighting: 'golden',
};

let lastHud: HudSnapshot | null = null;
const engine = new BucierzGameEngine(canvasMount, (hud) => {
  lastHud = hud;
  renderUi(hud);
  updateTouchVisibility(hud);
});

const touchState = { x: 0, y: 0, action: false, pointerId: -1 };

function isSplitAllowed(): boolean {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return !coarse && window.innerWidth >= 900;
}

function isTouchUiActive(): boolean {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  return coarse || hasTouch || window.innerWidth < 900;
}

function setupTouchPad(): void {
  touchLayer.innerHTML = `
    <div class="touch-stick" id="t-stick">
      <span class="t-lbl t-top">Gaz</span>
      <span class="t-lbl t-bot">Wstecz</span>
      <span class="t-lbl t-l">L</span>
      <span class="t-lbl t-r">P</span>
      <div class="touch-knob" id="t-knob"></div>
    </div>
    <button type="button" class="touch-action" id="t-act">
      <span>BOOST</span>
      <small>+30%</small>
    </button>
  `;

  const stick = touchLayer.querySelector('#t-stick') as HTMLElement;
  const knob = touchLayer.querySelector('#t-knob') as HTMLElement;
  const actBtn = touchLayer.querySelector('#t-act') as HTMLElement;

  const updateStick = (cx: number, cy: number) => {
    const rect = stick.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const oy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = cx - ox;
    let dy = cy - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    touchState.x = dx / maxR;
    touchState.y = -dy / maxR;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    engine.setTouchInput(touchState.x, touchState.y, touchState.action);
  };

  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchState.pointerId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  });
  stick.addEventListener('pointermove', (e) => {
    if (touchState.pointerId !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  });
  const reset = (e: PointerEvent) => {
    if (touchState.pointerId !== e.pointerId) return;
    touchState.pointerId = -1;
    touchState.x = 0;
    touchState.y = 0;
    knob.style.transform = 'translate(0px, 0px)';
    engine.setTouchInput(0, 0, touchState.action);
  };
  stick.addEventListener('pointerup', reset);
  stick.addEventListener('pointercancel', reset);

  actBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    actBtn.setPointerCapture(e.pointerId);
    touchState.action = true;
    actBtn.classList.add('pressed');
    engine.setTouchInput(touchState.x, touchState.y, true);
  });
  const endAct = () => {
    touchState.action = false;
    actBtn.classList.remove('pressed');
    engine.setTouchInput(touchState.x, touchState.y, false);
  };
  actBtn.addEventListener('pointerup', endAct);
  actBtn.addEventListener('pointercancel', endAct);
}

setupTouchPad();

function updateTouchVisibility(hud: HudSnapshot): void {
  const show = isTouchUiActive() && (hud.phase === 'playing' || hud.phase === 'countdown');
  touchLayer.style.display = show ? 'flex' : 'none';
}

window.addEventListener('resize', () => {
  if (!isSplitAllowed() && config.rival === 'split') {
    config.rival = 'solo';
    config.playerCount = 1;
    if (lastHud && lastHud.phase === 'menu') renderUi(lastHud);
  }
  if (lastHud) updateTouchVisibility(lastHud);
});

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function fmtCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.ceil(sec % 60);
  if (s === 60) return `${String(m + 1).padStart(2, '0')}:00`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderPlayerCard(pl: PlayerHudState, mode: HudSnapshot['mode'], right: boolean): string {
  const deg = (Math.atan2(pl.targetX - pl.x, -(pl.targetZ - pl.z)) * 180) / Math.PI;
  const warnings: string[] = [];
  if (pl.stunTimer > 0) warnings.push(`Ogłuszenie (${pl.stunTimer.toFixed(1)}s)`);
  if (pl.oilPenaltyTimer > 0) warnings.push('Plama oleju — spadek mocy');
  if (pl.inCrosswind) warnings.push('Boczny wiatr w przewężeniu');
  if (pl.inShallows) warnings.push('Mielizna przy trzcinach');
  if (pl.inSmoke) warnings.push('Zasłona dymna');
  if (pl.stage === 'foot' && pl.inWater) warnings.push('W wodzie — płyń do łodzi');

  const warnHtml = warnings.map((w) => `<div class="warn-chip">${w}</div>`).join('');

  const statHtml =
    mode === 'regatta'
      ? `<div class="stat-box"><div class="stat-label">Boje</div><div class="stat-val amber">${pl.buoysCleared}/${pl.totalBuoys}</div></div>`
      : `<div class="stat-box"><div class="stat-label">Załoga</div><div class="stat-val orange">${pl.carriedSoldiers}/${pl.maxCapacity} · <span class="emerald">${pl.evacuatedTotal}</span></div></div>`;

  const boostHtml =
    pl.boostLevel > 0.04
      ? `<div class="boost-wrap">
           <div class="boost-head"><span>TURBO +30%</span><span class="mono">${Math.round(pl.boostLevel * 100)}%</span></div>
           <div class="boost-track"><div class="boost-fill" style="width:${Math.min(100, Math.round(pl.boostLevel * 100))}%"></div></div>
         </div>`
      : '';

  return `
    <div class="player-col ${right ? 'align-right' : ''}">
      ${warnHtml}
      <div class="hud-card">
        <div class="hud-card-head">
          <span class="player-id"><i class="swatch" style="background:${pl.color}"></i>${pl.name}</span>
          <span class="mono">${pl.stage === 'foot' ? 'Pomost' : `${pl.speedKmh} km/h`}</span>
        </div>
        <div class="hud-card-body">
          <div class="compass-wrap">
            <div class="compass-box">
              <svg viewBox="0 0 24 24" class="compass-arrow" style="transform:rotate(${deg}deg)">
                <polygon points="12,3 18,19 12,15 6,19" fill="${mode === 'regatta' ? '#facc15' : '#f97316'}" />
              </svg>
            </div>
            <div>
              <div class="target-name">${pl.targetLabel}</div>
              <div class="mono muted">${pl.targetDistance} m</div>
            </div>
          </div>
          ${statHtml}
        </div>
        ${boostHtml}
      </div>
    </div>
  `;
}

function drawMinimap(canvas: HTMLCanvasElement, hud: HudSnapshot, compact: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const pad = compact ? 7 : 10;
  const toMap = (wx: number, wz: number): [number, number] => [
    ((wx + 285) / 565) * (w - pad * 2) + pad,
    ((wz + 270) / 545) * (h - pad * 2) + pad,
  ];

  ctx.fillStyle = 'rgba(10,16,26,0.94)';
  ctx.fillRect(0, 0, w, h);

  ctx.beginPath();
  LAKE_POLYGON.forEach((pt, i) => {
    const [mx, my] = toMap(pt.x, pt.z);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(20,78,98,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(203,213,225,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const [ix, iy] = toMap(LAKE_ISLET.x, LAKE_ISLET.z);
  ctx.beginPath();
  ctx.arc(ix, iy, compact ? 3.2 : 4.8, 0, Math.PI * 2);
  ctx.fillStyle = '#425e33';
  ctx.fill();

  const drawSeg = (a: { x: number; z: number }, b: { x: number; z: number }) => {
    const [ax, ay] = toMap(a.x, a.z);
    const [bx, by] = toMap(b.x, b.z);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  };
  ctx.strokeStyle = '#e7cba0';
  ctx.lineWidth = compact ? 1.8 : 2.5;
  drawSeg(pierLocalToWorld(-15, 0), pierLocalToWorld(-15, 35));
  drawSeg(pierLocalToWorld(15, 0), pierLocalToWorld(15, 35));
  drawSeg(pierLocalToWorld(-15, 35), pierLocalToWorld(15, 35));
  drawSeg(pierLocalToWorld(-15, 17.5), pierLocalToWorld(15, 17.5));

  const [slipX, slipY] = toMap(BOAT_SLIPS.p1.x, BOAT_SLIPS.p1.z);
  ctx.beginPath();
  ctx.arc(slipX, slipY, compact ? 2.4 : 3.2, 0, Math.PI * 2);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();

  if (hud.mode === 'regatta') {
    hud.buoys.forEach((b) => {
      const [bx, by] = toMap(b.x, b.z);
      const r = b.isNextForP1 ? (compact ? 4.4 : 6.0) : compact ? 2.8 : 3.8;
      if (b.isNextForP1) {
        ctx.beginPath();
        ctx.arc(bx, by, r + 2.8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,224,71,0.75)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fillStyle = b.clearedByP1 ? '#10b981' : b.isNextForP1 ? '#fde047' : '#f59e0b';
      ctx.fill();
      ctx.strokeStyle = b.isNextForP1 ? '#ffffff' : '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  } else {
    hud.pickups.forEach((pk) => {
      const [px, py] = toMap(pk.x, pk.z);
      const r = compact ? 3.8 : 5.2;
      ctx.beginPath();
      ctx.arc(px, py, r + 2.2, 0, Math.PI * 2);
      ctx.strokeStyle = pk.isAirdrop ? 'rgba(254,240,138,0.85)' : 'rgba(251,146,60,0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = pk.isAirdrop ? '#fb923c' : '#f97316';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    hud.mortars.forEach((m) => {
      const [mx, my] = toMap(m.x, m.z);
      ctx.beginPath();
      ctx.arc(mx, my, compact ? 4.2 : 5.8, 0, Math.PI * 2);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  hud.aircraft.forEach((ac) => {
    const [ax, ay] = toMap(ac.x, ac.z);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(Math.sin(ac.heading), -Math.cos(ac.heading)));
    const s = compact ? 1.15 : 1.35;
    ctx.beginPath();
    ctx.moveTo(0, -4.5 * s);
    ctx.lineTo(3.4 * s, 3.2 * s);
    ctx.lineTo(-3.4 * s, 3.2 * s);
    ctx.closePath();
    ctx.fillStyle = ac.kind === 'heli' ? '#fde047' : '#e2e8f0';
    ctx.fill();
    ctx.restore();
  });

  hud.players.forEach((pl) => {
    const [rx, ry] = toMap(pl.x, pl.z);
    const s = compact ? 1.05 : 1.3;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(Math.atan2(Math.sin(pl.heading), -Math.cos(pl.heading)));

    ctx.beginPath();
    ctx.moveTo(0, -5 * s);
    ctx.lineTo(0, -16 * s);
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = compact ? 1.4 : 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -7.5 * s);
    ctx.lineTo(5.2 * s, 5.5 * s);
    ctx.lineTo(0, 2.8 * s);
    ctx.lineTo(-5.2 * s, 5.5 * s);
    ctx.closePath();
    ctx.fillStyle = pl.color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  });

  void PIER_ORIGIN;
}

function renderUi(hud: HudSnapshot): void {
  if (hud.phase === 'menu') {
    if (!isSplitAllowed() && config.rival === 'split') {
      config.rival = 'solo';
      config.playerCount = 1;
    }

    const controlsHtml =
      config.rival === 'split'
        ? `<div class="controls-box">
             <div><strong class="sky">Gracz 1 (lewy):</strong> WASD + Spacja (+30%) · <strong class="orange">Gracz 2 (prawy):</strong> Strzałki + Enter (+30%)</div>
             <div>Automatyczne wejście do łodzi · Kamera: Kółko myszy lub +/- · M (dźwięk)</div>
           </div>`
        : `<div class="controls-box">
             <div><strong class="sky">Sterowanie (${config.rival === 'solo' ? 'Solo na czas' : 'Mjr vs Bot'}):</strong> WASD / Strzałki lub pad · Spacja / Enter / BOOST (+30%)</div>
             <div>Automatyczne wejście do motorówki przy boksie · Kamera: Kółko / +/-</div>
           </div>`;

    overlay.innerHTML = `
      <div class="menu-backdrop">
        <div class="menu-panel">
          <div class="menu-head">
            <div class="kicker">Poligon Drawski · Oleszno · Jezioro Bucierz Duży</div>
            <h1>GO Officer!</h1>
          </div>

          <div class="menu-body">
            <div class="section-label">Wybierz tryb misji</div>
            <div class="grid-2">
              <button class="choice-card ${config.mode === 'regatta' ? 'active-amber' : ''}" data-mode="regatta">
                <div class="choice-title">Regaty wokół Bucierza</div>
                <p>Okrąż 7 żółtych boi przez przewężenie i wróć do boksu na molo w Olesznie.</p>
              </button>
              <button class="choice-card ${config.mode === 'evacuation' ? 'active-orange' : ''}" data-mode="evacuation">
                <div class="choice-title">Ewakuacja Desantu</div>
                <p>3-minutowa akcja: podejmuj żołnierzy z zatoczek oraz zrzutów i wyhamuj przy molo.</p>
              </button>
            </div>

            <div class="grid-2 mt-12">
              <div>
                <div class="section-label">Tryb rywalizacji</div>
                <div class="${isSplitAllowed() ? 'grid-3' : 'grid-2'}">
                  <button class="seg-btn ${config.rival === 'solo' ? 'active-sky' : ''}" data-rival="solo">Solo — na czas</button>
                  <button class="seg-btn ${config.rival === 'bot' ? 'active-sky' : ''}" data-rival="bot">1 Gracz vs Bot</button>
                  <button class="seg-btn desktop-only ${config.rival === 'split' ? 'active-sky' : ''}" data-rival="split">2 Graczy</button>
                </div>
              </div>
              <div>
                <div class="section-label">Oświetlenie i pora dnia</div>
                <div class="grid-3">
                  <button class="seg-btn ${config.lighting === 'golden' ? 'active-amber' : ''}" data-light="golden">Złota</button>
                  <button class="seg-btn ${config.lighting === 'mist' ? 'active-slate' : ''}" data-light="mist">Mgła</button>
                  <button class="seg-btn ${config.lighting === 'dusk' ? 'active-indigo' : ''}" data-light="dusk">Zmierzch</button>
                </div>
              </div>
            </div>

            ${controlsHtml}
          </div>

          <div class="menu-foot">
            <div class="menu-foot-note">${
              config.rival === 'solo'
                ? 'Solo — Wyścig z czasem na Jeziorze Bucierz Duży'
                : config.rival === 'bot'
                  ? 'Pojedynek z Botem (Komandor)'
                  : 'Tryb 2 Graczy na jednym ekranie'
            }</div>
            <button class="cta-btn" id="btn-start">Rozpocznij grę</button>
          </div>
        </div>
      </div>
    `;

    overlay.querySelectorAll('[data-mode]').forEach((el) => {
      el.addEventListener('click', () => {
        config.mode = el.getAttribute('data-mode') as GameConfig['mode'];
        renderUi(hud);
      });
    });
    overlay.querySelectorAll('[data-rival]').forEach((el) => {
      el.addEventListener('click', () => {
        const nextRival = el.getAttribute('data-rival') as RivalMode;
        config.rival = nextRival;
        config.playerCount = nextRival === 'split' ? 2 : 1;
        renderUi(hud);
      });
    });
    overlay.querySelectorAll('[data-light]').forEach((el) => {
      el.addEventListener('click', () => {
        config.lighting = el.getAttribute('data-light') as GameConfig['lighting'];
        engine.setLighting(config.lighting);
        renderUi(hud);
      });
    });
    overlay.querySelector('#btn-start')?.addEventListener('click', () => engine.startGame(config));
    return;
  }

  const p1 = hud.players[0];
  const p2 = hud.players[1];
  const isSplit = hud.playerCount === 2;
  const isMobile = window.innerWidth < 640;
  const isIntro = hud.phase === 'intro';
  const clockStr =
    hud.mode === 'regatta' ? fmtTime(hud.elapsedTime) : fmtCountdown(hud.remainingTime);

  let centerBanner = '';
  if (isIntro) {
    const cap =
      hud.introTimer < 2.0
        ? {
            k: 'Jezioro Bucierz Duży · Poligon Drawski',
            t: 'Przelot śmigłowców nad przewężeniem w stronę Oleszna',
            s: 'Operacja wsparcia desantu rozpoczyna się na Twoich oczach',
          }
        : hud.introTimer < 4.0
          ? {
              k: 'Mjr [Gracz 1] · Pomost w Olesznie',
              t: 'Zrzut spadochroniarzy na taflę jeziora',
              s: 'Major obserwuje lądowanie desantu w zatoczkach',
            }
          : {
              k: 'Sygnał startowy',
              t: 'GO OFFICER! Ruszaj po deskach do motorówki!',
              s: 'Wejście do łodzi przy boksie nastąpi automatycznie',
            };
    centerBanner = `<div class="intro-banner"><div class="kicker">${cap.k}</div><div class="title">${cap.t}</div><div class="sub">${cap.s}</div></div>`;
  } else if (hud.goBannerTimer > 0) {
    centerBanner = `<div class="go-banner">GO OFFICER!</div>`;
  } else if (hud.phase === 'countdown') {
    centerBanner = `<div class="countdown-big">${hud.countdownValue > 0 ? hud.countdownValue : 'START!'}</div>`;
  }

  let summaryHtml = '';
  if (hud.phase === 'finished') {
    const rows = hud.players
      .map(
        (pl) => `<div class="sum-row"><span><i class="swatch" style="background:${pl.color}"></i>${pl.name}</span><span class="mono">${
          hud.mode === 'regatta'
            ? pl.finishTime !== null
              ? fmtTime(pl.finishTime)
              : `Boje ${pl.buoysCleared}/${pl.totalBuoys}`
            : `${pl.evacuatedTotal} ewakuowanych`
        }</span></div>`,
      )
      .join('');
    summaryHtml = `
      <div class="menu-backdrop">
        <div class="summary-panel">
          <div class="kicker">${hud.mode === 'regatta' ? 'Regaty wokół Bucierza' : 'Ewakuacja Desantu'}${hud.rival === 'solo' ? ' · Solo na czas' : ''}</div>
          <h2>${hud.rival === 'solo' ? 'Misja zakończona' : hud.winnerId === 0 ? 'Remis na Jeziorze Bucierz' : `Zwycięzca: ${hud.winnerName}`}</h2>
          <p class="muted">${hud.finishReason}</p>
          <div class="sum-list">${rows}</div>
          <div class="sum-actions">
            <button class="seg-btn" id="btn-menu">Menu główne</button>
            <button class="cta-btn" id="btn-rematch">Rewanż</button>
          </div>
        </div>
      </div>
    `;
  }

  const mmSize = isMobile ? 144 : isSplit ? 190 : 228;
  const minimapHtml = `
    <div class="minimap-box">
      <div class="minimap-head"><span>Bucierz Duży</span><span class="amber">Oleszno</span></div>
      <canvas id="minimap-canvas" width="${mmSize}" height="${mmSize}"></canvas>
    </div>
  `;

  overlay.innerHTML = `
    <div class="hud-shell">
      ${isSplit && !isIntro ? '<div class="split-divider"></div>' : ''}
      <div class="hud-top">
        <div class="hud-left-col">
          <div class="hud-pill">
            <span class="title amber">GO Officer!</span>
            <span class="sep">·</span>
            <span class="title">${hud.mode === 'regatta' ? 'Regaty' : 'Ewakuacja'}</span>
            <span class="sep">·</span>
            <span class="mono">${clockStr}</span>
          </div>
          ${!isIntro && isMobile && p1 ? renderPlayerCard(p1, hud.mode, false) : ''}
        </div>
        <div class="hud-right-col">
          <div class="hud-actions">
            <button class="icon-btn" id="btn-mute">${hud.muted ? 'OFF' : 'ON'}</button>
            <button class="icon-btn" id="btn-exit">Menu</button>
          </div>
          ${!isIntro ? minimapHtml : ''}
        </div>
      </div>

      ${centerBanner}

      ${
        !isIntro && !isMobile
          ? `<div class="hud-bottom">
              ${p1 ? renderPlayerCard(p1, hud.mode, false) : ''}
              ${isSplit && p2 ? renderPlayerCard(p2, hud.mode, true) : ''}
            </div>`
          : isIntro
            ? ''
            : '<div></div>'
      }
    </div>
    ${isIntro ? '<button type="button" class="skip-btn" id="btn-skip">Pomiń [Spacja/Tap]</button>' : ''}
    ${summaryHtml}
  `;

  const mm = overlay.querySelector('#minimap-canvas') as HTMLCanvasElement | null;
  if (mm) drawMinimap(mm, hud, isMobile);

  overlay.querySelector('#btn-mute')?.addEventListener('click', () => engine.toggleMute());
  overlay.querySelector('#btn-exit')?.addEventListener('click', () => engine.returnToMenu());
  overlay.querySelector('#btn-skip')?.addEventListener('click', () => engine.skipIntro());
  overlay.querySelector('#btn-menu')?.addEventListener('click', () => engine.returnToMenu());
  overlay.querySelector('#btn-rematch')?.addEventListener('click', () => engine.startGame(config));
}

if (lastHud) renderUi(lastHud);
