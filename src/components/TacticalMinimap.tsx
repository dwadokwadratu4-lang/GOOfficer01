import { useEffect, useRef } from 'react';
import {
  BOAT_SLIPS,
  LAKE_ISLET,
  LAKE_POLYGON,
  PIER_ORIGIN,
  pierLocalToWorld,
} from '../game/lakeGeography';
import type { HudSnapshot } from '../game/types';

interface TacticalMinimapProps {
  hud: HudSnapshot;
  compact?: boolean;
}

export function TacticalMinimap({ hud, compact = false }: TacticalMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Enlarged ~38% over prior sizes (104 -> 144 mobile, 168 -> 228 desktop)
  const size = compact ? 144 : hud.playerCount === 2 ? 190 : 228;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = compact ? 7 : 10;
    const toMap = (wx: number, wz: number): [number, number] => {
      const mx = ((wx + 285) / 565) * (w - pad * 2) + pad;
      const my = ((wz + 270) / 545) * (h - pad * 2) + pad;
      return [mx, my];
    };

    ctx.fillStyle = 'rgba(10, 16, 26, 0.94)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    const step = compact ? 24 : 32;
    for (let g = step; g < w; g += step) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(w, g);
      ctx.stroke();
    }

    // Lake Bucierz Duży contour
    ctx.beginPath();
    LAKE_POLYGON.forEach((pt, idx) => {
      const [mx, my] = toMap(pt.x, pt.z);
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(20, 78, 98, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Eastern Islet
    const [ix, iy] = toMap(LAKE_ISLET.x, LAKE_ISLET.z);
    ctx.beginPath();
    ctx.arc(ix, iy, compact ? 3.2 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = '#425e33';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Oleszno square-A pier silhouette + boat slips (two parallel arms, crossbar, front edge)
    const pCornerFL = pierLocalToWorld(-15, 35);
    const pCornerFR = pierLocalToWorld(15, 35);
    const pCornerBL = pierLocalToWorld(-15, 0);
    const pCornerBR = pierLocalToWorld(15, 0);
    const pMidL = pierLocalToWorld(-15, 17.5);
    const pMidR = pierLocalToWorld(15, 17.5);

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
    drawSeg(pCornerBL, pCornerFL);
    drawSeg(pCornerBR, pCornerFR);
    drawSeg(pCornerFL, pCornerFR);
    drawSeg(pMidL, pMidR);

    // Slip beacon marker at Oleszno pier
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
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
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
        ctx.strokeStyle = pk.isAirdrop ? 'rgba(254, 240, 138, 0.85)' : 'rgba(251, 146, 60, 0.7)';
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

    // Helicopters & transport aircraft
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
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    });

    // Boats / Runners with prominent bow-direction sightline + crisp arrow
    hud.players.forEach((pl) => {
      const [rx, ry] = toMap(pl.x, pl.z);
      const rot = Math.atan2(Math.sin(pl.heading), -Math.cos(pl.heading));
      const s = compact ? 1.05 : 1.3;

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rot);

      // Forward bow sightline vector
      ctx.beginPath();
      ctx.moveTo(0, -5 * s);
      ctx.lineTo(0, -16 * s);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = compact ? 1.4 : 1.8;
      ctx.stroke();

      // Boat / Major chevron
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

    // Subtle pier origin tick if offscreen edge needed (keep PIER_ORIGIN referenced)
    void PIER_ORIGIN;
  }, [hud, compact]);

  return (
    <div className="border border-white/20 bg-slate-950/92 rounded-lg p-1.5 sm:p-2 shadow-xl">
      <div className="flex items-center justify-between px-1 pb-1 text-[10px] sm:text-xs font-medium text-slate-300 tracking-wide">
        <span>Bucierz Duży</span>
        <span className="text-amber-300">Oleszno</span>
      </div>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className="block rounded border border-white/10"
      />
    </div>
  );
}
