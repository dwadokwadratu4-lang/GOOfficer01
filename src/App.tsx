import { useCallback, useEffect, useRef, useState } from 'react';
import { BucierzGameEngine } from './game/engine';
import type { GameConfig, HudSnapshot } from './game/types';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { SummaryModal } from './components/SummaryModal';
import { TouchControls } from './components/TouchControls';

const INITIAL_CONFIG: GameConfig = {
  mode: 'regatta',
  rival: 'solo',
  playerCount: 1,
  lighting: 'golden',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BucierzGameEngine | null>(null);
  const [config, setConfig] = useState<GameConfig>(INITIAL_CONFIG);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new BucierzGameEngine(mountRef.current, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const syncNarrowMode = () => {
      const isNarrow =
        window.innerWidth < 900 ||
        (window.matchMedia?.('(pointer: coarse)').matches ?? false);
      if (isNarrow) {
        setConfig((prev) =>
          prev.rival === 'split' ? { ...prev, rival: 'solo', playerCount: 1 } : prev,
        );
      }
    };
    syncNarrowMode();
    window.addEventListener('resize', syncNarrowMode);
    return () => window.removeEventListener('resize', syncNarrowMode);
  }, []);

  const handleChangeConfig = useCallback(
    (next: GameConfig) => {
      const normalized: GameConfig = {
        ...next,
        playerCount: next.rival === 'split' ? 2 : 1,
      };
      setConfig(normalized);
      if (engineRef.current && normalized.lighting !== config.lighting) {
        engineRef.current.setLighting(normalized.lighting);
      }
    },
    [config.lighting],
  );

  const handleStart = useCallback(() => {
    engineRef.current?.startGame(config);
  }, [config]);

  const handleRematch = useCallback(() => {
    engineRef.current?.startGame(config);
  }, [config]);

  const handleExitToMenu = useCallback(() => {
    engineRef.current?.returnToMenu();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleTouchChange = useCallback((x: number, y: number, action: boolean) => {
    engineRef.current?.setTouchInput(x, y, action);
  }, []);

  const phase = hud?.phase ?? 'menu';

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 touch-none">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {phase === 'menu' && (
        <MainMenu
          config={config}
          onChangeConfig={handleChangeConfig}
          onStart={handleStart}
        />
      )}

      {hud && phase !== 'menu' && (
        <GameHUD
          hud={hud}
          onToggleMute={handleToggleMute}
          onExitToMenu={handleExitToMenu}
          onSkipIntro={() => engineRef.current?.skipIntro()}
        />
      )}

      {hud && (phase === 'playing' || phase === 'countdown') && (
        <TouchControls onChange={handleTouchChange} />
      )}

      {hud && phase === 'finished' && (
        <SummaryModal
          hud={hud}
          onRematch={handleRematch}
          onBackToMenu={handleExitToMenu}
        />
      )}
    </div>
  );
}
