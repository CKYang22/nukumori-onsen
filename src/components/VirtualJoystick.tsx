import { useCallback, useEffect, useRef, useState } from 'react';
import { computeJoystickOutput } from '../world/controlsMath.ts';

export interface VirtualJoystickProps {
  onVectorChange: (x: number, y: number) => void;
  className?: string;
}

const PAD_SIZE = 112;
const MAX_RADIUS = 38;

export function VirtualJoystick({ onVectorChange, className = '' }: VirtualJoystickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onChangeRef = useRef(onVectorChange);
  onChangeRef.current = onVectorChange;

  const [dragging, setDragging] = useState(false);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const resetStick = useCallback(() => {
    activePointerIdRef.current = null;
    setDragging(false);
    setKnobPos({ x: 0, y: 0 });
    onChangeRef.current(0, 0);
  }, []);

  useEffect(() => {
    window.addEventListener('blur', resetStick);
    return () => {
      window.removeEventListener('blur', resetStick);
      onChangeRef.current(0, 0);
    };
  }, [resetStick]);

  const updateFromClientPos = (clientX: number, clientY: number) => {
    const dx = clientX - centerRef.current.x;
    const dy = clientY - centerRef.current.y;
    const out = computeJoystickOutput(dx, dy, MAX_RADIUS, 0.12);
    setKnobPos({ x: out.knobOffsetX, y: out.knobOffsetY });
    onChangeRef.current(out.x, out.y);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerIdRef.current !== null) return;

    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };

    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic event environments without pointer capture
    }
    setDragging(true);
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic event release errors
    }
    resetStick();
  };

  return (
    <div
      ref={padRef}
      role="application"
      aria-label="移动虚拟摇杆"
      data-testid="virtual-joystick"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        width: PAD_SIZE,
        height: PAD_SIZE,
        touchAction: 'none',
        background:
          'radial-gradient(circle at 32% 28%, rgba(255, 250, 240, 0.16), rgba(20, 23, 29, 0.52) 74%)',
        boxShadow:
          'inset 0 1px 2px rgba(255, 255, 255, 0.18), 0 8px 24px rgba(0, 0, 0, 0.34)',
      }}
      className={`relative rounded-full border border-[#f3efe6]/28 flex items-center justify-center select-none pointer-events-auto cursor-grab active:cursor-grabbing ${className}`}
    >
      {/* Subtle inner frosted ring & cardinal direction hairlines */}
      <div className="absolute w-14 h-14 rounded-full border border-[#f3efe6]/14 pointer-events-none" />
      <span
        aria-hidden="true"
        className="absolute top-2.5 left-1/2 -translate-x-1/2 w-0.5 h-2 rounded-full bg-[#f3efe6]/30 pointer-events-none"
      />
      <span
        aria-hidden="true"
        className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-0.5 h-2 rounded-full bg-[#f3efe6]/30 pointer-events-none"
      />
      <span
        aria-hidden="true"
        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-2 h-0.5 rounded-full bg-[#f3efe6]/30 pointer-events-none"
      />
      <span
        aria-hidden="true"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-2 h-0.5 rounded-full bg-[#f3efe6]/30 pointer-events-none"
      />

      {/* Spring-back thumb knob */}
      <div
        data-testid="virtual-joystick-knob"
        style={{
          transform: `translate3d(${knobPos.x.toFixed(1)}px, ${knobPos.y.toFixed(1)}px, 0)`,
          background:
            'radial-gradient(circle at 34% 30%, rgba(252, 247, 238, 0.94), rgba(201, 158, 99, 0.84))',
          boxShadow:
            '0 4px 12px rgba(0, 0, 0, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.65)',
        }}
        className={`w-11 h-11 rounded-full border border-[#fff7ea]/45 pointer-events-none ${
          dragging ? 'transition-none' : 'transition-transform duration-150 ease-out'
        }`}
      />
    </div>
  );
}
