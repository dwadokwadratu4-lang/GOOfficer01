import { BucierzGameEngine } from './game/engine';
import { LAKE_ISLET, LAKE_POLYGON, PIER_ORIGIN, pierLocalToWorld } from './game/lakeGeography';
import type { GameConfig, HudSnapshot, PlayerHudState } from './game/types';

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

let config: GameConfig = {
  mode: 'regatta',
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

function drawMinimap(canvas: HTMLCanvasElement, hud: HudSnapshot): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const toMap = (wx: number, wz: number): [number, number] => [
    ((wx + 285) / 565) * (w - 14) + 7,
    ((wz + 270) / 545) * (h - 14) + 7,
  ];

  ctx.fillStyle = 'rgba(10,16,26,0.92)';
  ctx.fillRect(0, 0, w, h);

  ctx.beginPath();
  LAKE_POLYGON.forEach((pt, i) => {
    const [mx, my] = toMap(pt.x, pt.z);
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(20,74,92,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148,163,184,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const [ix, iy] = toMap(LAKE_ISLET.x, LAKE_ISLET.z);
  ctx.beginPath();
  ctx.arc(ix, iy, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#364d2b';
  ctx.fill();

  const pOut = pierLocalToWorld(0, 34);
  const [p0x, p0y] = toMap(PIER_ORIGIN.x, PIER_ORIGIN.z);
  const [p1x, p1y] = toMap(pOut.x, pOut.z);
  ctx.strokeStyle = '#d6b88d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p0x, p0y);
  ctx.lineTo(p1x, p1y);
  ctx.stroke();

  if (hud.mode === 'regatta') {
    hud.buoys.forEach((b) => {
      const [bx, by] = toMap(b.x, b.z);
      ctx.beginPath();
      ctx.arc(bx, by, b.isNextForP1 ? 3.8 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = b.clearedByP1 ? '#10b981' : b.isNextForP1 ? '#fde047' : '#f59e0b';
      ctx.fill();
    });
  } else {
    hud.pickups.forEach((pk) => {
      const [px, py] = toMap(pk.x, pk.z);
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = pk.isAirdrop ? '#fb923c' : '#f97316';
      ctx.fill();
      ctx.strokeStyle = pk.isAirdrop ? '#fef08a' : '#ffedd5';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    hud.mortars.forEach((m) => {
      const [mx, my] = toMap(m.x, m.z);
      ctx.beginPath();
      ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  hud.aircraft.forEach((ac) => {
    const [ax, ay] = toMap(ac.x, ac.z);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(Math.sin(ac.heading), -Math.cos(ac.heading)));
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(2.6, 2.6);
    ctx.lineTo(-2.6, 2.6);
    ctx.closePath();
    ctx.fillStyle = ac.kind === 'heli' ? '#fde047' : '#e2e8f0';
    ctx.fill();
    ctx.restore();
  });

  hud.players.forEach((pl) => {
    const [rx, ry] = toMap(pl.x, pl.z);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(Math.atan2(Math.sin(pl.heading), -Math.cos(pl.heading)));
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(3.6, 4);
    ctx.lineTo(-3.6, 4);
    ctx.closePath();
    ctx.fillStyle = pl.color;
    ctx.fill();
    ctx.restore();
  });
}

function renderUi(hud: HudSnapshot): void {
  if (hud.phase === 'menu') {
    const controlsHtml =
      config.playerCount === 1
        ? `<div class="controls-help">
             <div><strong class="sky">Aktywne sterowanie (Mjr Gracz 1):</strong> WASD lub Strzałki (ruch / ster) · Spacja lub Enter (dopalacz +30% / sprint)</div>
             <div>Automatyczne wejście do łodzi przy boksie · Przeciwnikiem kieruje Bot · Telefon: pad + BOOST +30% · Kamera: Kółko / +/-</div>
           </div>`
        : `<div class="controls-help">
             <div><strong class="sky">Gracz 1 (lewy):</strong> WASD + Spacja (+30%) · <strong class="orange">Gracz 2 (prawy):</strong> Strzałki + Enter (+30%)</div>
             <div>Automatyczne wejście do łodzi · Kamera: Kółko myszy lub +/- · M (dźwięk)</div>
           </div>`;

    overlay.innerHTML = `
      <div class="menu-backdrop">
        <div class="menu-panel">
          <div class="menu-head">
            <div>
              <div class="kicker">Poligon Drawski · Oleszno · Jezioro Bucierz Duży</div>
              <h1>GO Officer!</h1>
            </div>
          </div>

          <div class="section-label">Wybierz tryb misji</div>
          <div class="grid-2">
            <button class="choice-card ${config.mode === 'regatta' ? 'active-amber' : ''}" data-mode="regatta">
              <div class="choice-title">Regaty wokół Bucierza</div>
              <p>Sprint po kratowym pomoście w Olesznie, okrążenie 7 żółtych boi przez przewężenie i powrót do boksu.</p>
            </button>
            <button class="choice-card ${config.mode === 'evacuation' ? 'active-orange' : ''}" data-mode="evacuation">
              <div class="choice-title">Ewakuacja Desantu</div>
              <p>3-minutowa akcja bojowa. Podejmuj żołnierzy z zatoczek i zrzutów spadochronowych (maks. 6 na pokładzie) i wyhamuj przy pomoście.</p>
            </button>
          </div>

          <div class="grid-2 mt-16">
            <div>
              <div class="section-label">Liczba graczy</div>
              <div class="grid-2">
                <button class="seg-btn ${config.playerCount === 1 ? 'active-sky' : ''}" data-players="1">1 Gracz vs Bot</button>
                <button class="seg-btn ${config.playerCount === 2 ? 'active-sky' : ''}" data-players="2">2 Graczy (1 ekran)</button>
              </div>
            </div>
            <div>
              <div class="section-label">Oświetlenie i pora dnia</div>
              <div class="grid-3">
                <button class="seg-btn ${config.lighting === 'golden' ? 'active-amber' : ''}" data-light="golden">Złota Godzina</button>
                <button class="seg-btn ${config.lighting === 'mist' ? 'active-slate' : ''}" data-light="mist">Poranna Mgła</button>
                <button class="seg-btn ${config.lighting === 'dusk' ? 'active-indigo' : ''}" data-light="dusk">Zmierzch</button>
              </div>
            </div>
          </div>

          <div class="menu-foot">
            ${controlsHtml}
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
    overlay.querySelectorAll('[data-players]').forEach((el) => {
      el.addEventListener('click', () => {
        config.playerCount = Number(el.getAttribute('data-players')) as 1 | 2;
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
  const clockStr = hud.mode === 'regatta' ? fmtTime(hud.elapsedTime) : fmtCountdown(hud.remainingTime);

  let centerBanner = '';
  if (isIntro) {
    centerBanner = `<div class="intro-banner"><div class="kicker">Mjr [Gracz 1] · Pomost w Olesznie</div><div class="title">Zrzut desantu na Jezioro Bucierz Duży</div><div class="sub">Po sygnale biegnij po kładce — wejście do motorówki nastąpi automatycznie</div></div>`;
  } else if (hud.goBannerTimer > 0) {
    centerBanner = `<div class="go-banner">GO Officer!</div>`;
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
          <div class="kicker">${hud.mode === 'regatta' ? 'Regaty wokół Bucierza' : 'Ewakuacja Desantu'}</div>
          <h2>${hud.winnerId === 0 ? 'Remis na Jeziorze Bucierz' : `Zwycięzca: ${hud.winnerName}`}</h2>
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

  const mmSize = isMobile ? 104 : 160;
  const minimapHtml = `
    <div class="minimap-box">
      ${isMobile ? '' : '<div class="minimap-head"><span>Jezioro Bucierz Duży</span><span>Oleszno</span></div>'}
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
          ${!isIntro && isMobile ? minimapHtml : ''}
        </div>
      </div>

      ${centerBanner}

      ${
        !isIntro && !isMobile
          ? `<div class="hud-bottom">
              ${p1 ? renderPlayerCard(p1, hud.mode, false) : ''}
              <div class="hud-right">
                ${minimapHtml}
                ${isSplit && p2 ? renderPlayerCard(p2, hud.mode, true) : ''}
              </div>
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
  if (mm) drawMinimap(mm, hud);

  overlay.querySelector('#btn-mute')?.addEventListener('click', () => engine.toggleMute());
  overlay.querySelector('#btn-exit')?.addEventListener('click', () => engine.returnToMenu());
  overlay.querySelector('#btn-skip')?.addEventListener('click', () => engine.skipIntro());
  overlay.querySelector('#btn-menu')?.addEventListener('click', () => engine.returnToMenu());
  overlay.querySelector('#btn-rematch')?.addEventListener('click', () => engine.startGame(config));
}

if (lastHud) renderUi(lastHud);
