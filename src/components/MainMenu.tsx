import { Anchor, Compass, Download, Flame, Moon, Sun, Users, CloudFog } from 'lucide-react';
import type { GameConfig, GameMode, LightingPreset, PlayerCount } from '../game/types';

interface MainMenuProps {
  config: GameConfig;
  onChangeConfig: (next: GameConfig) => void;
  onStart: () => void;
}

export function MainMenu({ config, onChangeConfig, onStart }: MainMenuProps) {
  const setMode = (mode: GameMode) => onChangeConfig({ ...config, mode });
  const setPlayers = (playerCount: PlayerCount) => onChangeConfig({ ...config, playerCount });
  const setLighting = (lighting: LightingPreset) => onChangeConfig({ ...config, lighting });

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65">
      <div className="w-full max-w-4xl max-h-[94vh] overflow-y-auto rounded-xl border border-white/15 bg-slate-950/92 p-4 sm:p-8 shadow-2xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-white/10 pb-4 sm:pb-5">
          <div>
            <div className="text-xs font-medium text-amber-300/90 tracking-wide">
              Poligon Drawski · Oleszno · Jezioro Bucierz Duży
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight mt-1">
              GO Officer!
            </h1>
          </div>

          <a
            href="/jeziora-bucierz.html"
            download="jeziora-bucierz.html"
            className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-2 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>Pobierz wersję 1-plikową (.html)</span>
          </a>
        </div>

        {/* Mode Selection */}
        <div className="mt-4 sm:mt-6">
          <div className="text-xs font-semibold text-slate-300 mb-2">Wybierz tryb misji</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('regatta')}
              className={`text-left rounded-lg border p-3.5 sm:p-4 transition-colors cursor-pointer ${
                config.mode === 'regatta'
                  ? 'border-amber-400 bg-amber-500/12 text-white'
                  : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 font-display text-base sm:text-lg font-bold">
                <Anchor className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" />
                <span>Regaty wokół Bucierza</span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                Sprint po kratowym pomoście w Olesznie, okrążenie 7 żółtych boi przez przewężenie i powrót do boksu. Uważaj na pnie, płycizny i boczny wiatr.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('evacuation')}
              className={`text-left rounded-lg border p-3.5 sm:p-4 transition-colors cursor-pointer ${
                config.mode === 'evacuation'
                  ? 'border-orange-400 bg-orange-500/12 text-white'
                  : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 font-display text-base sm:text-lg font-bold">
                <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-orange-400 shrink-0" />
                <span>Ewakuacja Desantu</span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                3-minutowa akcja bojowa. Podejmuj żołnierzy z zatoczek i zrzutów spadochronowych (maks. 6 na pokładzie) i bezpiecznie wyhamuj na pomoście pod ostrzałem moździerzy.
              </p>
            </button>
          </div>
        </div>

        {/* Players & Lighting Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 sm:mt-5">
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">Liczba graczy</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPlayers(1)}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  config.playerCount === 1
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <Compass className="w-4 h-4" />
                <span>1 Gracz vs Bot</span>
              </button>
              <button
                type="button"
                onClick={() => setPlayers(2)}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  config.playerCount === 2
                    ? 'border-sky-400 bg-sky-500/15 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>2 Graczy (1 ekran)</span>
              </button>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">Oświetlenie i pora dnia</div>
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setLighting('golden')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  config.lighting === 'golden'
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Złota Godzina</span>
              </button>
              <button
                type="button"
                onClick={() => setLighting('mist')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  config.lighting === 'mist'
                    ? 'border-slate-300 bg-slate-400/15 text-white'
                    : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <CloudFog className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                <span>Poranna Mgła</span>
              </button>
              <button
                type="button"
                onClick={() => setLighting('dusk')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

        {/* Dynamic Active Controls Legend & Primary CTA */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {config.playerCount === 1 ? (
            <div className="text-xs text-slate-300 space-y-1">
              <div>
                <span className="font-semibold text-sky-300">Aktywne sterowanie (Mjr Gracz 1):</span>{' '}
                WASD lub Strzałki (ruch / ster) · Spacja lub Enter (dopalacz +30% / sprint)
              </div>
              <div className="text-slate-400">
                Automatyczne wejście do motorówki przy boksie · Przeciwnikiem kieruje Bot · Telefon: pad + BOOST +30% · Kamera: Kółko / +/-
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-300 space-y-1">
              <div>
                <span className="font-semibold text-sky-300">Gracz 1 (lewy ekran):</span> WASD (ruch / ster) · Spacja (dopalacz +30%)
              </div>
              <div>
                <span className="font-semibold text-orange-300">Gracz 2 (prawy ekran):</span> Strzałki · Enter (dopalacz +30%){' '}
                <span className="text-slate-500">|</span> Automatyczne wejście do łodzi · Kamera: Kółko / +/- · M (dźwięk)
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onStart}
            className="px-7 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-base font-bold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Rozpocznij grę
          </button>
        </div>
      </div>
    </div>
  );
}
