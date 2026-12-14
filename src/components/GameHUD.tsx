import {
  AlertTriangle,
  Anchor,
  Compass,
  FastForward,
  LogOut,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { HudSnapshot, PlayerHudState } from '../game/types';
import { TacticalMinimap } from './TacticalMinimap';

interface GameHUDProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onExitToMenu: () => void;
  onSkipIntro: () => void;
}

function formatRaceTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.ceil(sec % 60);
  if (s === 60) return `${String(m + 1).padStart(2, '0')}:00`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function PlayerPanel({
  player,
  mode,
  alignRight,
  compact,
}: {
  player: PlayerHudState;
  mode: HudSnapshot['mode'];
  alignRight?: boolean;
  compact?: boolean;
}) {
  const angleDeg =
    (Math.atan2(player.targetX - player.x, -(player.targetZ - player.z)) * 180) / Math.PI;

  const warnings: string[] = [];
  if (player.stunTimer > 0) warnings.push(`Ogłuszenie (${player.stunTimer.toFixed(1)}s)`);
  if (player.oilPenaltyTimer > 0) warnings.push('Plama oleju — spadek mocy');
  if (player.inCrosswind) warnings.push('Boczny wiatr w przewężeniu');
  if (player.inShallows) warnings.push('Mielizna przy trzcinach');
  if (player.inSmoke) warnings.push('Zasłona dymna');
  if (player.stage === 'foot' && player.inWater) warnings.push('W wodzie — płyń do łodzi');

  return (
    <div
      className={`pointer-events-none flex flex-col gap-1.5 ${
        alignRight ? 'items-end text-right' : 'items-start text-left'
      }`}
    >
      {warnings.length > 0 && (
        <div className="flex flex-col gap-1">
          {warnings.map((w) => (
            <div
              key={w}
              className="inline-flex items-center gap-1.5 rounded bg-amber-950/90 border border-amber-400/50 px-2 py-0.5 text-[11px] sm:text-xs font-medium text-amber-200"
            >
              <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      <div
        className={`rounded-lg border border-white/15 bg-slate-950/88 shadow-lg ${
          compact ? 'px-2.5 py-1.5 min-w-[168px]' : 'px-3.5 py-2.5 min-w-[230px]'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5 border-b border-white/10 pb-1 mb-1.5">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block w-2.5 h-2.5 rounded-sm"
              style={{ backgroundColor: player.color }}
            />
            <span className="font-display text-xs sm:text-sm font-bold text-white tracking-wide">
              {player.name}
            </span>
          </div>
          <span className="font-mono-tabular text-[11px] sm:text-xs text-slate-300">
            {player.stage === 'foot' ? 'Pomost' : `${player.speedKmh} km/h`}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`relative flex items-center justify-center rounded-md bg-slate-900 border border-white/10 ${
                compact ? 'w-7 h-7' : 'w-9 h-9'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-slate-500 absolute opacity-40" />
              <svg
                viewBox="0 0 24 24"
                className={`${compact ? 'w-5 h-5' : 'w-6 h-6'} transition-transform duration-75`}
                style={{ transform: `rotate(${angleDeg}deg)` }}
              >
                <polygon
                  points="12,3 18,19 12,15 6,19"
                  fill={mode === 'regatta' ? '#facc15' : '#f97316'}
                />
              </svg>
            </div>
            <div>
              <div className="text-[11px] sm:text-xs font-medium text-slate-200 leading-tight max-w-[92px] sm:max-w-[115px] truncate">
                {player.targetLabel}
              </div>
              <div className="font-mono-tabular text-[11px] text-slate-400">
                {player.targetDistance} m
              </div>
            </div>
          </div>

          {mode === 'regatta' ? (
            <div className="text-right">
              <div className="flex items-center justify-end gap-1 text-[10px] sm:text-xs text-slate-400">
                <Anchor className="w-3 h-3" />
                <span>Boje</span>
              </div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-amber-300">
                {player.buoysCleared}/{player.totalBuoys}
              </div>
            </div>
          ) : (
            <div className="text-right">
              <div className="flex items-center justify-end gap-1 text-[10px] sm:text-xs text-slate-400">
                <Users className="w-3 h-3" />
                <span>Załoga</span>
              </div>
              <div className="font-mono-tabular text-sm sm:text-base font-bold text-orange-300">
                {player.carriedSoldiers}/{player.maxCapacity} ·{' '}
                <span className="text-emerald-300">{player.evacuatedTotal}</span>
              </div>
            </div>
          )}
        </div>

        {player.boostLevel > 0.04 && (
          <div className="mt-1.5 pt-1 border-t border-white/10">
            <div className="flex items-center justify-between text-[10px] font-semibold text-amber-300 mb-1">
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3 h-3" />
                <span>TURBO +30%</span>
              </span>
              <span className="font-mono-tabular">{Math.round(player.boostLevel * 100)}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full"
                style={{ width: `${Math.min(100, Math.round(player.boostLevel * 100))}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function GameHUD({ hud, onToggleMute, onExitToMenu, onSkipIntro }: GameHUDProps) {
  const p1 = hud.players[0];
  const p2 = hud.players[1];
  const isSplit = hud.playerCount === 2;
  const isIntro = hud.phase === 'intro';

  const introCaption =
    hud.introTimer < 2.0
      ? {
          kicker: 'Jezioro Bucierz Duży · Poligon Drawski',
          title: 'Przelot śmigłowców nad przewężeniem w stronę Oleszna',
          sub: 'Operacja wsparcia desantu rozpoczyna się na Twoich oczach',
        }
      : hud.introTimer < 4.0
        ? {
            kicker: 'Mjr [Gracz 1] · Pomost w Olesznie',
            title: 'Zrzut spadochroniarzy na taflę jeziora',
            sub: 'Major obserwuje lądowanie desantu w zatoczkach',
          }
        : {
            kicker: 'Sygnał startowy',
            title: 'GO OFFICER! Ruszaj po deskach do motorówki!',
            sub: 'Wejście do łodzi przy boksie nastąpi automatycznie',
          };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Split-screen center divider */}
      {isSplit && !isIntro && (
        <div className="pointer-events-none fixed inset-y-0 left-1/2 -translate-x-px w-0.5 bg-slate-950/90 border-x border-white/15" />
      )}

      {/* Top bar: Top-left mission clock (+ mobile P1 card), Top-right controls + enlarged Minimap */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-2">
          <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 rounded-lg border border-white/15 bg-slate-950/88 px-2.5 sm:px-3.5 py-1.5 sm:py-2 shadow-lg">
            <span className="font-display text-xs sm:text-sm font-bold text-amber-300 whitespace-nowrap">
              GO Officer!
            </span>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
              |
            </span>
            <span className="hidden sm:inline font-display text-xs sm:text-sm font-semibold text-white whitespace-nowrap">
              {hud.mode === 'regatta' ? 'Regaty wokół Bucierza' : 'Ewakuacja Desantu'}
            </span>
            <span className="text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-tabular text-sm sm:text-base font-bold text-white">
              {hud.mode === 'regatta'
                ? formatRaceTime(hud.elapsedTime)
                : formatCountdown(hud.remainingTime)}
            </span>
          </div>

          {/* Mobile P1 card sits cleanly at top-left so bottom corners stay free for touch controls */}
          {!isIntro && (
            <div className="sm:hidden">
              {p1 && <PlayerPanel player={p1} mode={hud.mode} compact />}
            </div>
          )}
        </div>

        {/* Bot scoreboard in 1P vs Bot desktop */}
        {!isSplit && !isIntro && p2 && (
          <div className="hidden sm:flex items-center gap-3 rounded-lg border border-white/15 bg-slate-950/88 px-3.5 py-2 text-xs text-slate-300">
            <span
              className="inline-block w-2 h-2 rounded-sm"
              style={{ backgroundColor: p2.color }}
            />
            <span className="font-medium text-white">{p2.name}</span>
            <span className="text-slate-500">·</span>
            <span className="font-mono-tabular">
              {hud.mode === 'regatta'
                ? `Boje ${p2.buoysCleared}/${p2.totalBuoys}`
                : `Ewakuowano ${p2.evacuatedTotal} (pokład ${p2.carriedSoldiers}/6)`}
            </span>
          </div>
        )}

        {/* Top-right controls + Enlarged Minimap */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              title={hud.muted ? 'Włącz dźwięk (M)' : 'Wycisz dźwięk (M)'}
              className="flex items-center justify-center w-9 h-9 rounded-lg border border-white/15 bg-slate-950/88 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onExitToMenu}
              className="flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-white/15 bg-slate-950/88 text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Menu</span>
            </button>
          </div>

          {!isIntro && (
            <>
              <div className="sm:hidden">
                <TacticalMinimap hud={hud} compact />
              </div>
              <div className="hidden sm:block">
                <TacticalMinimap hud={hud} />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Intro 3-shot captions & GO OFFICER! banner */}
      {isIntro && (
        <div className="self-center mt-auto mb-14 sm:mb-8 rounded-lg border border-amber-400/35 bg-slate-950/88 px-4 sm:px-6 py-2.5 sm:py-3 text-center mx-2 shadow-xl">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            {introCaption.kicker}
          </div>
          <div className="font-display text-sm sm:text-lg font-bold text-white tracking-wide mt-0.5">
            {introCaption.title}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-300 mt-0.5">{introCaption.sub}</div>
        </div>
      )}

      {isIntro && (
        <button
          type="button"
          onClick={onSkipIntro}
          className="pointer-events-auto fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 inline-flex items-center gap-1.5 rounded-lg border border-amber-300/60 bg-slate-950/92 hover:bg-amber-400 hover:text-slate-950 px-3.5 py-2 text-xs font-display font-bold text-amber-200 shadow-lg transition-colors cursor-pointer"
        >
          <span>Pomiń [Spacja/Tap]</span>
          <FastForward className="w-3.5 h-3.5" />
        </button>
      )}

      {hud.goBannerTimer > 0 && (
        <div className="self-center flex flex-col items-center justify-center">
          <div className="rounded-xl border border-amber-300/70 bg-slate-950/92 px-6 py-2.5 shadow-2xl">
            <div className="font-display text-4xl sm:text-6xl font-bold text-amber-300 tracking-wide">
              GO OFFICER!
            </div>
          </div>
        </div>
      )}

      {hud.phase === 'countdown' && (
        <div className="self-center flex flex-col items-center justify-center">
          <div className="font-display text-6xl sm:text-7xl font-bold text-amber-300 drop-shadow-[0_4px_16px_rgba(0,0,0,0.8)]">
            {hud.countdownValue > 0 ? hud.countdownValue : 'START!'}
          </div>
        </div>
      )}

      {/* Desktop Bottom HUD row (Player cards only; minimap is permanently in top-right corner) */}
      {!isIntro && (
        <div className="hidden sm:flex items-end justify-between gap-4">
          {p1 && <PlayerPanel player={p1} mode={hud.mode} />}
          {isSplit && p2 && <PlayerPanel player={p2} mode={hud.mode} alignRight />}
        </div>
      )}
    </div>
  );
}
