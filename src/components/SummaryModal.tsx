import { RotateCcw, Home, Trophy } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface SummaryModalProps {
  hud: HudSnapshot;
  onRematch: () => void;
  onBackToMenu: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function SummaryModal({ hud, onRematch, onBackToMenu }: SummaryModalProps) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 bg-slate-950/75">
      <div className="w-full max-w-lg rounded-xl border border-white/15 bg-slate-950/95 p-6 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center justify-center w-11 h-11 rounded-lg bg-amber-400/15 border border-amber-400/40">
            <Trophy className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-400">
              {hud.mode === 'regatta' ? 'Regaty wokół Bucierza' : 'Ewakuacja Desantu'}
              {hud.rival === 'solo' ? ' · Solo na czas' : ''}
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              {hud.rival === 'solo'
                ? 'Misja zakończona'
                : hud.winnerId === 0
                  ? 'Remis na Jeziorze Bucierz'
                  : `Zwycięzca: ${hud.winnerName}`}
            </h2>
          </div>
        </div>

        <p className="text-sm text-slate-300 mt-4">{hud.finishReason}</p>

        <div className="mt-4 divide-y divide-white/10 rounded-lg border border-white/10 bg-slate-900/70">
          {hud.players.map((pl) => (
            <div key={pl.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <span
                  className="inline-block w-3 h-3 rounded-sm"
                  style={{ backgroundColor: pl.color }}
                />
                <span className="font-semibold text-white">{pl.name}</span>
              </div>
              <div className="font-mono-tabular text-slate-200">
                {hud.mode === 'regatta'
                  ? pl.finishTime !== null
                    ? formatTime(pl.finishTime)
                    : `Boje ${pl.buoysCleared}/${pl.totalBuoys}`
                  : `${pl.evacuatedTotal} ewakuowanych`}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Menu główne</span>
          </button>
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Rewanż</span>
          </button>
        </div>
      </div>
    </div>
  );
}
