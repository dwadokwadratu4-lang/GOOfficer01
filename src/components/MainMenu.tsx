import { useEffect, useState } from 'react';
import {
  Anchor,
  CloudFog,
  Compass,
  Flame,
  Moon,
  Sun,
  Timer,
  Users,
} from 'lucide-react';
import type { GameConfig, GameMode, LightingPreset, RivalMode } from '../game/types';

interface MainMenuProps {
  config: GameConfig;
  onChangeConfig: (next: GameConfig) => void;
  onStart: () => void;
}

export function MainMenu({ config, onChangeConfig, onStart }: MainMenuProps) {
  const [allowSplitScreen, setAllowSplitScreen] = useState(false);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setAllowSplitScreen(!coarse && window.innerWidth >= 900);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const setMode = (mode: GameMode) => onChangeConfig({ ...config, mode });
  const setRival = (rival: RivalMode) =>
    onChangeConfig({
      ...config,
      rival,
      playerCount: rival === 'split' ? 2 : 1,
    });
  const setLighting = (lighting: LightingPreset) => onChangeConfig({ ...config, lighting });

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center h-[100dvh] bg-slate-950/65 px-2.5 sm:px-4"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <div className="w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden rounded-xl border border-white/15 bg-slate-950/94 shadow-2xl">
        {/* Top Header (always visible, never clipped) */}
        <div className="shrink-0 flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-2.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-medium text-amber-300/90 tracking-wide truncate">
              Poligon Drawski · Oleszno · Jezioro Bucierz Duży
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight leading-none mt-0.5 sm:mt-1">
              GO Officer!
            </h1>
          </div>
        </div>

        {/* Scrollable Middle Options Section */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2.5 sm:px-6 sm:py-4 space-y-2.5 sm:space-y-4">
          {/* Mission Mode */}
          <div>
            <div className="text-[11px] sm:text-xs font-semibold text-slate-300 mb-1.5 sm:mb-2">
              Wybierz tryb misji
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMode('regatta')}
                className={`text-left rounded-lg border p-2.5 sm:p-3.5 transition-colors cursor-pointer ${
                  config.mode === 'regatta'
                    ? 'border-amber-400 bg-amber-500/12 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 font-display text-sm sm:text-lg font-bold">
                  <Anchor className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                  <span>Regaty wokół Bucierza</span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 mt-1 leading-snug sm:leading-relaxed">
                  Okrąż 7 żółtych boi przez przewężenie i wróć do boksu na molo w Olesznie.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('evacuation')}
                className={`text-left rounded-lg border p-2.5 sm:p-3.5 transition-colors cursor-pointer ${
                  config.mode === 'evacuation'
                    ? 'border-orange-400 bg-orange-500/12 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 font-display text-sm sm:text-lg font-bold">
                  <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-orange-400 shrink-0" />
                  <span>Ewakuacja Desantu</span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 mt-1 leading-snug sm:leading-relaxed">
                  3-minutowa akcja: podejmuj żołnierzy z zatoczek oraz zrzutów i wyhamuj przy molo.
                </p>
              </button>
            </div>
          </div>

          {/* Rival & Lighting Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
            <div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-300 mb-1.5 sm:mb-2">
                Tryb rywalizacji
              </div>
              <div
                className={`grid gap-1.5 sm:gap-2 ${
                  allowSplitScreen ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setRival('solo')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    config.rival === 'solo'
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>Solo — na czas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRival('bot')}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    config.rival === 'bot'
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>1 Gracz vs Bot</span>
                </button>
                {allowSplitScreen && (
                  <button
                    type="button"
                    onClick={() => setRival('split')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      config.rival === 'split'
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>2 Graczy</span>
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-300 mb-1.5 sm:mb-2">
                Oświetlenie i pora dnia
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setLighting('golden')}
                  className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    config.lighting === 'golden'
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Złota</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLighting('mist')}
                  className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    config.lighting === 'mist'
                      ? 'border-slate-300 bg-slate-400/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <CloudFog className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  <span>Mgła</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLighting('dusk')}
                  className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    config.lighting === 'dusk'
                      ? 'border-indigo-400 bg-indigo-500/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                  <span>Zmierzch</span>
                </button>
              </div>
            </div>
          </div>

          {/* Active controls summary */}
          <div className="rounded-lg border border-white/10 bg-slate-900/55 px-3 py-2 text-[11px] sm:text-xs text-slate-300">
            {config.rival === 'split' ? (
              <div className="space-y-0.5">
                <div>
                  <span className="font-semibold text-sky-300">Gracz 1 (lewy):</span> WASD + Spacja (+30%) ·{' '}
                  <span className="font-semibold text-orange-300">Gracz 2 (prawy):</span> Strzałki + Enter (+30%)
                </div>
                <div className="text-slate-400">
                  Automatyczne wejście do łodzi · Kamera: Kółko / +/- · M (dźwięk)
                </div>
              </div>
            ) : (
              <div className="space-y-0.5">
                <div>
                  <span className="font-semibold text-sky-300">
                    Sterowanie ({config.rival === 'solo' ? 'Solo na czas' : 'Mjr vs Bot'}):
                  </span>{' '}
                  WASD / Strzałki lub pad dotykowy · Spacja / Enter / BOOST (+30%)
                </div>
                <div className="text-slate-400">
                  Automatyczne wejście do motorówki przy boksie · Kamera: Kółko / +/-
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA Bar (always 100% visible on mobile without scrolling) */}
        <div className="shrink-0 sticky bottom-0 border-t border-white/15 bg-slate-950/98 px-3.5 py-2.5 sm:px-6 sm:py-3.5 flex items-center justify-between gap-3">
          <div className="hidden sm:block text-xs text-slate-400">
            {config.rival === 'solo'
              ? 'Solo — Wyścig z czasem na Jeziorze Bucierz Duży'
              : config.rival === 'bot'
                ? 'Pojedynek z Botem (Komandor)'
                : 'Tryb 2 Graczy na jednym ekranie'}
          </div>
          <button
            type="button"
            onClick={onStart}
            className="w-full sm:w-auto px-7 py-3 rounded-lg bg-orange-500 hover:bg-orange-400 active:bg-orange-600 text-slate-950 font-display text-base sm:text-lg font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shadow-lg"
          >
            Rozpocznij grę
          </button>
        </div>
      </div>
    </div>
  );
}
