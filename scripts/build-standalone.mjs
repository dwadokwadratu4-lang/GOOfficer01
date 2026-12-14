import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const result = await build({
  entryPoints: ['src/standaloneEntry.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  target: 'es2022',
  external: ['three', 'three/*'],
  minify: false,
});

const jsCode = result.outputFiles[0].text;

const html = `<!doctype html>
<html lang="pl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>GO Officer! — Jezioro Bucierz Duży i Pomost w Olesznie</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body, #app { width: 100%; height: 100dvh; margin: 0; padding: 0; overflow: hidden; background: #090d16; color: #f1f5f9; font-family: 'Plus Jakarta Sans', system-ui, sans-serif; user-select: none; touch-action: none; }
    .canvas-mount { width: 100%; height: 100%; touch-action: none; }
    .overlay { position: fixed; inset: 0; pointer-events: none; z-index: 10; }
    .touch-layer { display: none; position: fixed; inset-x: 0; left: 0; right: 0; bottom: 0; justify-content: space-between; align-items: flex-end; padding: 0 16px max(16px, env(safe-area-inset-bottom)); pointer-events: none; z-index: 20; }
    .touch-stick { pointer-events: auto; position: relative; width: 124px; height: 124px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.25); background: rgba(2,6,23,0.58); touch-action: none; display: flex; align-items: center; justify-content: center; }
    .touch-knob { width: 46px; height: 46px; border-radius: 50%; background: rgba(251,191,36,0.82); border: 2px solid rgba(255,255,255,0.85); }
    .t-lbl { position: absolute; font-size: 10px; font-weight: 600; color: rgba(203,213,225,0.8); }
    .t-top { top: 7px; } .t-bot { bottom: 7px; } .t-l { left: 9px; } .t-r { right: 9px; }
    .touch-action { pointer-events: auto; width: 78px; height: 78px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.3); background: rgba(2,6,23,0.65); color: #fff; font-family: 'Chakra Petch', sans-serif; font-weight: 700; font-size: 13px; display: flex; flex-direction: column; align-items: center; justify-content: center; touch-action: none; cursor: pointer; }
    .touch-action small { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 10px; font-weight: 500; opacity: 0.85; }
    .touch-action.pressed { background: rgba(251,191,36,0.85); border-color: #fcd34d; color: #020617; transform: scale(0.95); }
    .mono { font-family: 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
    .amber { color: #fcd34d; }
    .orange { color: #fdba74; }
    .emerald { color: #6ee7b7; }
    .sky { color: #7dd3fc; }
    .muted { color: #94a3b8; font-size: 12px; }
    .menu-backdrop { pointer-events: auto; position: fixed; inset: 0; height: 100dvh; display: flex; align-items: center; justify-content: center; padding: max(8px, env(safe-area-inset-top)) 10px max(8px, env(safe-area-inset-bottom)); background: rgba(2, 6, 23, 0.68); }
    .menu-panel, .summary-panel { width: 100%; max-width: 840px; max-height: 92dvh; display: flex; flex-direction: column; overflow: hidden; border-radius: 12px; border: 1px solid rgba(255,255,255,0.14); background: rgba(2, 6, 23, 0.94); box-shadow: 0 24px 60px rgba(0,0,0,0.6); }
    .summary-panel { max-width: 500px; padding: 22px; overflow-y: auto; }
    .kicker { font-size: 11px; font-weight: 600; color: rgba(252,211,77,0.9); }
    h1, h2 { font-family: 'Chakra Petch', sans-serif; margin: 3px 0 0; color: #fff; }
    h1 { font-size: 26px; line-height: 1.05; }
    h2 { font-size: 22px; }
    .menu-head { flex-shrink: 0; border-bottom: 1px solid rgba(255,255,255,0.1); padding: 12px 18px; }
    .menu-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 18px; }
    .section-label { font-size: 11px; font-weight: 600; color: #cbd5e1; margin: 10px 0 6px; }
    .section-label:first-child { margin-top: 0; }
    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
    .mt-12 { margin-top: 8px; }
    .choice-card { text-align: left; padding: 11px 12px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(15,23,42,0.75); color: #cbd5e1; cursor: pointer; }
    .choice-card p { font-size: 11.5px; line-height: 1.4; margin: 5px 0 0; }
    .choice-title { font-family: 'Chakra Petch', sans-serif; font-size: 15px; font-weight: 700; color: #fff; }
    .seg-btn { padding: 9px 8px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.12); background: rgba(15,23,42,0.75); color: #cbd5e1; font-size: 11.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .active-amber { border-color: #fbbf24; background: rgba(245,158,11,0.15); color: #fff; }
    .active-orange { border-color: #fb923c; background: rgba(249,115,22,0.15); color: #fff; }
    .active-sky { border-color: #38bdf8; background: rgba(14,165,233,0.15); color: #fff; }
    .active-slate { border-color: #cbd5e1; background: rgba(148,163,184,0.18); color: #fff; }
    .active-indigo { border-color: #818cf8; background: rgba(99,102,241,0.18); color: #fff; }
    .controls-box { margin-top: 10px; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.1); background: rgba(15,23,42,0.55); font-size: 11px; color: #cbd5e1; line-height: 1.5; }
    .menu-foot { flex-shrink: 0; position: sticky; bottom: 0; padding: 10px 18px; border-top: 1px solid rgba(255,255,255,0.14); background: rgba(2,6,23,0.98); display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .menu-foot-note { font-size: 12px; color: #94a3b8; }
    .cta-btn { padding: 12px 26px; border-radius: 8px; border: none; background: #f97316; color: #020617; font-family: 'Chakra Petch', sans-serif; font-size: 16px; font-weight: 700; cursor: pointer; white-space: nowrap; }
    .cta-btn:hover { background: #fb923c; }
    .desktop-only { display: block; }
    @media (max-width: 899px), (pointer: coarse) {
      .desktop-only { display: none !important; }
    }
    @media (max-width: 767px) {
      .menu-head { padding: 10px 14px; }
      .menu-body { padding: 10px 14px; }
      .menu-foot { padding: 10px 14px; }
      .menu-foot-note { display: none; }
      .cta-btn { width: 100%; }
      .grid-2 { grid-template-columns: 1fr; gap: 8px; }
      h1 { font-size: 22px; }
      .choice-card { padding: 9px 10px; }
      .choice-title { font-size: 14px; }
    }
    .hud-shell { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 10px; }
    .split-divider { position: fixed; top: 0; bottom: 0; left: 50%; width: 2px; background: rgba(2,6,23,0.9); border-left: 1px solid rgba(255,255,255,0.16); }
    .hud-top, .hud-bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .hud-bottom { align-items: flex-end; }
    .hud-left-col { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
    .hud-right-col { display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
    .hud-pill, .hud-card, .minimap-box, .intro-banner { pointer-events: auto; border: 1px solid rgba(255,255,255,0.15); background: rgba(2,6,23,0.88); border-radius: 8px; padding: 7px 12px; }
    .hud-pill .title { font-family: 'Chakra Petch', sans-serif; font-weight: 700; font-size: 13px; }
    .hud-pill .sep { color: #64748b; margin: 0 5px; }
    .hud-actions { display: flex; gap: 6px; pointer-events: auto; }
    .icon-btn { height: 34px; padding: 0 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.15); background: rgba(2,6,23,0.88); color: #e2e8f0; font-size: 12px; font-weight: 600; cursor: pointer; }
    .intro-banner { align-self: center; text-align: center; margin-top: auto; margin-bottom: 48px; border-color: rgba(251,191,36,0.35); }
    .intro-banner .kicker { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #fcd34d; }
    .intro-banner .title { font-family: 'Chakra Petch', sans-serif; font-weight: 700; font-size: 16px; margin-top: 2px; }
    .intro-banner .sub { font-size: 12px; color: #cbd5e1; margin-top: 4px; }
    .skip-btn { pointer-events: auto; position: fixed; right: 16px; bottom: 18px; z-index: 25; border-radius: 8px; border: 1px solid rgba(252,211,77,0.6); background: rgba(2,6,23,0.92); color: #fde68a; font-family: 'Chakra Petch', sans-serif; font-size: 12px; font-weight: 700; padding: 8px 14px; cursor: pointer; }
    .skip-btn:hover { background: #fbbf24; color: #020617; }
    .go-banner { align-self: center; border-radius: 12px; border: 1px solid rgba(252,211,77,0.68); background: rgba(2,6,23,0.92); padding: 10px 24px; font-family: 'Chakra Petch', sans-serif; font-size: 44px; font-weight: 700; color: #fcd34d; box-shadow: 0 18px 40px rgba(0,0,0,0.65); }
    .countdown-big { align-self: center; font-family: 'Chakra Petch', sans-serif; font-size: 68px; font-weight: 700; color: #fcd34d; text-shadow: 0 4px 18px rgba(0,0,0,0.8); }
    .boost-wrap { margin-top: 6px; padding-top: 5px; border-top: 1px solid rgba(255,255,255,0.1); }
    .boost-head { display: flex; justify-content: space-between; font-size: 10px; font-weight: 700; color: #fcd34d; margin-bottom: 3px; }
    .boost-track { width: 100%; height: 6px; border-radius: 999px; background: #1e293b; overflow: hidden; }
    .boost-fill { height: 100%; background: #fbbf24; border-radius: 999px; }
    .player-col { display: flex; flex-direction: column; gap: 6px; }
    .player-col.align-right { align-items: flex-end; }
    .hud-card { min-width: 175px; padding: 8px 12px; }
    .hud-card-head { display: flex; justify-content: space-between; gap: 10px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 5px; margin-bottom: 6px; font-size: 12px; }
    .player-id { display: flex; align-items: center; gap: 6px; font-family: 'Chakra Petch', sans-serif; font-weight: 700; }
    .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; }
    .hud-card-body { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .compass-wrap { display: flex; align-items: center; gap: 8px; }
    .compass-box { width: 30px; height: 30px; border-radius: 6px; background: #0f172a; border: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: center; }
    .compass-arrow { width: 18px; height: 18px; }
    .target-name { font-size: 11px; font-weight: 600; max-width: 92px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .stat-box { text-align: right; }
    .stat-label { font-size: 10px; color: #94a3b8; }
    .stat-val { font-family: 'JetBrains Mono', monospace; font-size: 14px; font-weight: 700; }
    .warn-chip { background: rgba(69,26,3,0.92); border: 1px solid rgba(251,191,36,0.5); color: #fde68a; font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 6px; }
    .minimap-box { padding: 6px; }
    .minimap-head { display: flex; justify-content: space-between; font-size: 11px; color: #cbd5e1; margin-bottom: 4px; }
    .sum-list { margin-top: 14px; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; background: rgba(15,23,42,0.75); }
    .sum-row { display: flex; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 14px; }
    .sum-row:last-child { border-bottom: none; }
    .sum-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
        "three/examples/jsm/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="app"></div>
  <script type="module">
${jsCode}
  </script>
</body>
</html>
`;

fs.mkdirSync('public', { recursive: true });
fs.writeFileSync(path.join('public', 'jeziora-bucierz.html'), html, 'utf8');
console.log('Generated public/jeziora-bucierz.html (' + Math.round(html.length / 1024) + ' KB)');
