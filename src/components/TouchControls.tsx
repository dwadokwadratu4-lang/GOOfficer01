import { useEffect, useRef, useState } from 'react';

interface TouchControlsProps {
  onChange: (x: number, y: number, action: boolean) => void;
}

export function TouchControls({ onChange }: TouchControlsProps) {
  const [visible, setVisible] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [actionDown, setActionDown] = useState(false);
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ x: 0, y: 0, action: false, pointerId: -1 });

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setVisible(coarse || hasTouch || window.innerWidth < 900);
    };
    check();
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('resize', check);
      onChange(0, 0, false);
    };
  }, [onChange]);

  if (!visible) return null;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    const nx = dx / maxR;
    const ny = -dy / maxR; // up on pad = +1 forward throttle
    stateRef.current.x = nx;
    stateRef.current.y = ny;
    setKnob({ x: dx, y: dy });
    onChange(nx, ny, stateRef.current.action);
  };

  const resetStick = () => {
    stateRef.current.pointerId = -1;
    stateRef.current.x = 0;
    stateRef.current.y = 0;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0, stateRef.current.action);
  };

  const setAction = (pressed: boolean) => {
    stateRef.current.action = pressed;
    setActionDown(pressed);
    onChange(stateRef.current.x, stateRef.current.y, pressed);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-4 sm:px-6 sm:pb-6">
      {/* Left analog directional pad */}
      <div
        ref={stickRef}
        onPointerDown={(e) => {
          e.preventDefault();
          stateRef.current.pointerId = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stateRef.current.pointerId !== e.pointerId) return;
          e.preventDefault();
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stateRef.current.pointerId === e.pointerId) resetStick();
        }}
        onPointerCancel={(e) => {
          if (stateRef.current.pointerId === e.pointerId) resetStick();
        }}
        className="pointer-events-auto relative w-32 h-32 rounded-full border border-white/25 bg-slate-950/55 touch-none flex items-center justify-center shadow-lg"
      >
        <span className="absolute top-2 text-[10px] font-semibold text-slate-300/80">Gaz</span>
        <span className="absolute bottom-2 text-[10px] font-semibold text-slate-300/80">Wstecz</span>
        <span className="absolute left-2.5 text-[10px] font-semibold text-slate-300/80">L</span>
        <span className="absolute right-2.5 text-[10px] font-semibold text-slate-300/80">P</span>

        <div
          className="w-12 h-12 rounded-full bg-amber-400/80 border-2 border-white/80 shadow-md"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right action button (board boat / interact) */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setAction(true);
        }}
        onPointerUp={() => setAction(false)}
        onPointerCancel={() => setAction(false)}
        className={`pointer-events-auto w-20 h-20 rounded-full border-2 touch-none flex flex-col items-center justify-center text-xs font-display font-bold tracking-wide shadow-lg transition-transform ${
          actionDown
            ? 'scale-95 border-amber-300 bg-amber-400/85 text-slate-950'
            : 'border-white/30 bg-slate-950/65 text-white'
        }`}
      >
        <span>BOOST</span>
        <span className="text-[10px] font-sans font-semibold opacity-90">+30%</span>
      </button>
    </div>
  );
}
