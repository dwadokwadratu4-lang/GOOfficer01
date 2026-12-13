import { useEffect, useRef } from 'react';
import { LAKE_ISLET, LAKE_POLYGON, PIER_ORIGIN, pierLocalToWorld } from '../game/lakeGeography';
import type { HudSnapshot } from '../game/types';

interface TacticalMinimapProps {
  hud: HudSnapshot;
  compact?: boolean;
}

export function TacticalMinimap({ hud, compact = false }: TacticalMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = compact ? 104 : 168;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const pad = compact ? 5 : 8;
    const toMap = (wx: number, wz: number): [number, number] => {
      const mx = ((wx + 285) / 565) * (w - pad * 2) + pad;
      const my = ((wz + 270) / 545) * (h - pad * 2) + pad;
      return [mx, my];
    };

    ctx.fillStyle = 'rgba(10, 16, 26, 0.9)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    const step = compact ? 22 : 28;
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
    ctx.fillStyle = 'rgba(20, 74, 92, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Eastern Islet
    const [ix, iy] = toMap(LAKE_ISLET.x, LAKE_ISLET.z);
    ctx.beginPath();
    ctx.arc(ix, iy, compact ? 2.4 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#364d2b';
    ctx.fill();

    // Oleszno Lattice Pier marker
    const pierOuter = pierLocalToWorld(0, 34);
    const [p0x, p0y] = toMap(PIER_ORIGIN.x, PIER_ORIGIN.z);
    const [p1x, p1y] = toMap(pierOuter.x, pierOuter.z);
    ctx.strokeStyle = '#d6b88d';
    ctx.lineWidth = compact ? 2 : 3;
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.stroke();

    if (hud.mode === 'regatta') {
      hud.buoys.forEach((b) => {
        const [bx, by] = toMap(b.x, b.z);
        ctx.beginPath();
        ctx.arc(bx, by, b.isNextForP1 ? (compact ? 3 : 4.2) : (compact ? 2 : 2.8), 0, Math.PI * 2);
        ctx.fillStyle = b.clearedByP1 ? '#10b981' : b.isNextForP1 ? '#fde047' : '#f59e0b';
        ctx.fill();
        if (b.isNextForP1) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });
    } else {
      hud.pickups.forEach((pk) => {
        const [px, py] = toMap(pk.x, pk.z);
        ctx.beginPath();
        ctx.arc(px, py, compact ? 2.6 : 3.8, 0, Math.PI * 2);
        ctx.fillStyle = pk.isAirdrop ? '#fb923c' : '#f97316';
        ctx.fill();
        ctx.strokeStyle = pk.isAirdrop ? '#fef08a' : '#ffedd5';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      hud.mortars.forEach((m) => {
        const [mx, my] = toMap(m.x, m.z);
        ctx.beginPath();
        ctx.arc(mx, my, compact ? 3.2 : 4.8, 0, Math.PI * 2);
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
      ctx.moveTo(0, -4);
      ctx.lineTo(3, 3);
      ctx.lineTo(-3, 3);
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
      const s = compact ? 0.75 : 1;
      ctx.beginPath();
      ctx.moveTo(0, -5.5 * s);
      ctx.lineTo(4 * s, 4.5 * s);
      ctx.lineTo(-4 * s, 4.5 * s);
      ctx.closePath();
      ctx.fillStyle = pl.color;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    });
  }, [hud, compact]);

  return (
    <div className="border border-white/15 bg-slate-950/90 rounded-lg p-1 sm:p-1.5 shadow-xl">
      {!compact && (
        <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-medium text-slate-300 tracking-wide">
          <span>Jezioro Bucierz Duży</span>
          <span className="text-slate-400">Oleszno</span>
        </div>
      )}
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className="block rounded border border-white/10"
      />
    </div>
  );
}
