import { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import type { MoveInput } from '../game/SniperViewport';

interface MoveJoystickProps {
  moveInputRef: React.MutableRefObject<MoveInput>;
}

export function MoveJoystick({ moveInputRef }: MoveJoystickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const maxRadius = 36;

  const updateFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    moveInputRef.current.x = dx / maxRadius;
    moveInputRef.current.y = -dy / maxRadius;
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    moveInputRef.current.x = 0;
    moveInputRef.current.y = 0;
  };

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            e.stopPropagation();
            resetStick();
          }
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            resetStick();
          }
        }}
        aria-label="Moverse"
        className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-slate-950/60 border-2 border-white/25 touch-none-canvas flex items-center justify-center shadow-lg"
      >
        <ChevronUp className="absolute top-1.5 left-1/2 -translate-x-1/2 w-4 h-4 text-white/45 pointer-events-none" />
        <ChevronDown className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-4 h-4 text-white/45 pointer-events-none" />
        <ChevronLeft className="absolute left-1.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45 pointer-events-none" />
        <ChevronRight className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45 pointer-events-none" />

        {/* Movable thumb knob */}
        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className="w-12 h-12 rounded-full bg-white/85 border-2 border-slate-900/40 shadow-md pointer-events-none transition-transform duration-75"
        />
      </div>
      <span className="text-[11px] font-bold tracking-wider text-white/80 uppercase drop-shadow">
        MOVERSE
      </span>
    </div>
  );
}
