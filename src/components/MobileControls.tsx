import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Shield, Zap } from 'lucide-react';
import type { InputState } from '../game/engine';
import type { HudSnapshot } from '../game/types';

type HoldAction = 'left' | 'right' | 'down' | 'shoot' | 'jump';

interface MobileControlsProps {
  inputRef: { current: InputState };
  hud: HudSnapshot;
  autoFire: boolean;
  onToggleAutoFire: () => void;
}

export function MobileControls({
  inputRef,
  hud,
  autoFire,
  onToggleAutoFire,
}: MobileControlsProps) {
  const pointersRef = useRef<Record<HoldAction, Set<number>>>({
    left: new Set(),
    right: new Set(),
    down: new Set(),
    shoot: new Set(),
    jump: new Set(),
  });

  const [pressed, setPressed] = useState<Record<HoldAction | 'shield', boolean>>({
    left: false,
    right: false,
    down: false,
    shoot: false,
    jump: false,
    shield: false,
  });

  const syncHoldAction = useCallback(
    (action: HoldAction) => {
      const active = pointersRef.current[action].size > 0;
      setPressed((prev) => (prev[action] === active ? prev : { ...prev, [action]: active }));

      if (action === 'left') inputRef.current.left = active;
      else if (action === 'right') inputRef.current.right = active;
      else if (action === 'down') inputRef.current.down = active;
      else if (action === 'shoot') inputRef.current.shoot = active;
      else if (action === 'jump') inputRef.current.jumpHeld = active;
    },
    [inputRef]
  );

  const releaseAllPointers = useCallback(() => {
    const map = pointersRef.current;
    (Object.keys(map) as HoldAction[]).forEach((action) => {
      map[action].clear();
      syncHoldAction(action);
    });
  }, [syncHoldAction]);

  useEffect(() => {
    window.addEventListener('blur', releaseAllPointers);
    return () => {
      window.removeEventListener('blur', releaseAllPointers);
      releaseAllPointers();
    };
  }, [releaseAllPointers]);

  const handleHoldDown = (action: HoldAction) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }

    const wasActive = pointersRef.current[action].size > 0;
    pointersRef.current[action].add(e.pointerId);

    if (action === 'jump' && !wasActive) {
      inputRef.current.jumpPressed = true;
    }
    syncHoldAction(action);
  };

  const handleHoldUp = (action: HoldAction) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointersRef.current[action].has(e.pointerId)) {
      pointersRef.current[action].delete(e.pointerId);
      syncHoldAction(action);
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleShieldDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    inputRef.current.shieldPressed = true;
    setPressed((prev) => ({ ...prev, shield: true }));
  };

  const handleShieldUp = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setPressed((prev) => (prev.shield ? { ...prev, shield: false } : prev));
  };

  const shieldProgress = hud.shieldActive ? hud.shieldActiveRatio : hud.shieldCooldownRatio;
  const shieldStatusText = hud.shieldActive
    ? 'ACTIVE'
    : hud.shieldReady
      ? 'SHIELD'
      : `${Math.round(hud.shieldCooldownRatio * 100)}%`;

  return (
    <div
      className="game-canvas-lock pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4 [@media(max-height:480px)]:pb-2.5"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Left Thumb Zone: Movement & Drop */}
      <div className="pointer-events-auto flex items-end gap-2 sm:gap-2.5">
        <button
          type="button"
          aria-label="Move Left"
          onPointerDown={handleHoldDown('left')}
          onPointerUp={handleHoldUp('left')}
          onPointerCancel={handleHoldUp('left')}
          onLostPointerCapture={handleHoldUp('left')}
          className={`flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-sm transition-transform duration-75 sm:h-15 sm:w-15 [@media(max-height:480px)]:h-13 [@media(max-height:480px)]:w-13 ${
            pressed.left
              ? 'scale-95 border-sky-400 bg-slate-800/90 text-white'
              : 'border-slate-600/75 bg-slate-950/65 text-slate-100'
          }`}
        >
          <ArrowLeft className="h-6 w-6" />
          <span className="mt-0.5 text-[9px] font-semibold tracking-wider text-slate-300">LEFT</span>
        </button>

        <button
          type="button"
          aria-label="Drop Down"
          onPointerDown={handleHoldDown('down')}
          onPointerUp={handleHoldUp('down')}
          onPointerCancel={handleHoldUp('down')}
          onLostPointerCapture={handleHoldUp('down')}
          className={`flex h-13 w-12 flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-sm transition-transform duration-75 sm:h-14 sm:w-14 [@media(max-height:480px)]:h-12 [@media(max-height:480px)]:w-12 ${
            pressed.down
              ? 'scale-95 border-sky-400 bg-slate-800/90 text-white'
              : 'border-slate-700/75 bg-slate-950/60 text-slate-200'
          }`}
        >
          <ArrowDown className="h-5 w-5" />
          <span className="mt-0.5 text-[9px] font-semibold tracking-wider text-slate-400">DROP</span>
        </button>

        <button
          type="button"
          aria-label="Move Right"
          onPointerDown={handleHoldDown('right')}
          onPointerUp={handleHoldUp('right')}
          onPointerCancel={handleHoldUp('right')}
          onLostPointerCapture={handleHoldUp('right')}
          className={`flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-sm transition-transform duration-75 sm:h-15 sm:w-15 [@media(max-height:480px)]:h-13 [@media(max-height:480px)]:w-13 ${
            pressed.right
              ? 'scale-95 border-sky-400 bg-slate-800/90 text-white'
              : 'border-slate-600/75 bg-slate-950/65 text-slate-100'
          }`}
        >
          <ArrowRight className="h-6 w-6" />
          <span className="mt-0.5 text-[9px] font-semibold tracking-wider text-slate-300">RIGHT</span>
        </button>
      </div>

      {/* Right Thumb Zone: Auto-Fire, Shield, Fire & Jump */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5 sm:gap-2">
        <button
          type="button"
          aria-pressed={autoFire}
          aria-label={autoFire ? 'Disable Auto Fire' : 'Enable Auto Fire'}
          onClick={onToggleAutoFire}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold tracking-wide backdrop-blur-sm transition-colors ${
            autoFire
              ? 'border-amber-400/80 bg-amber-500/25 text-amber-200'
              : 'border-slate-700/80 bg-slate-950/65 text-slate-300 hover:border-slate-500'
          }`}
        >
          <Zap className={`h-3.5 w-3.5 ${autoFire ? 'text-amber-300' : 'text-slate-400'}`} />
          <span className="whitespace-nowrap">Auto Fire: {autoFire ? 'On' : 'Off'}</span>
        </button>

        <div className="flex items-end gap-2 sm:gap-2.5">
          {/* Energy Shield Button with live charge meter */}
          <button
            type="button"
            aria-label="Activate Energy Shield"
            onPointerDown={handleShieldDown}
            onPointerUp={handleShieldUp}
            onPointerCancel={handleShieldUp}
            onPointerLeave={handleShieldUp}
            className={`relative flex h-14 w-14 flex-col items-center justify-center overflow-hidden rounded-2xl border-2 backdrop-blur-sm transition-transform duration-75 sm:h-15 sm:w-15 [@media(max-height:480px)]:h-13 [@media(max-height:480px)]:w-13 ${
              pressed.shield ? 'scale-95' : ''
            } ${
              hud.shieldActive
                ? 'border-sky-300 bg-sky-500/35 text-sky-100'
                : hud.shieldReady
                  ? 'border-sky-400/80 bg-slate-950/70 text-sky-300'
                  : 'border-slate-700/80 bg-slate-950/65 text-slate-400'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 bottom-0 transition-[height] duration-100 ${
                hud.shieldActive
                  ? 'bg-sky-400/35'
                  : hud.shieldReady
                    ? 'bg-sky-500/15'
                    : 'bg-slate-600/30'
              }`}
              style={{ height: `${Math.max(0, Math.min(1, shieldProgress)) * 100}%` }}
            />
            <Shield className="relative z-10 h-5 w-5" />
            <span className="relative z-10 mt-0.5 font-mono text-[9px] font-bold tracking-wider tabular-nums">
              {shieldStatusText}
            </span>
          </button>

          {/* Fire Cannon Button */}
          <button
            type="button"
            aria-label="Fire Cannon"
            onPointerDown={handleHoldDown('shoot')}
            onPointerUp={handleHoldUp('shoot')}
            onPointerCancel={handleHoldUp('shoot')}
            onLostPointerCapture={handleHoldUp('shoot')}
            className={`flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-sm transition-transform duration-75 sm:h-15 sm:w-15 [@media(max-height:480px)]:h-13 [@media(max-height:480px)]:w-13 ${
              pressed.shoot || autoFire
                ? 'scale-95 border-amber-400 bg-amber-500/30 text-amber-200'
                : 'border-amber-500/75 bg-slate-950/70 text-amber-300'
            }`}
          >
            <Crosshair className="h-5 w-5" />
            <span className="mt-0.5 text-[9px] font-semibold tracking-wider">FIRE</span>
          </button>

          {/* Jump / Jet Boost Button */}
          <button
            type="button"
            aria-label="Jump and Double Jump"
            onPointerDown={handleHoldDown('jump')}
            onPointerUp={handleHoldUp('jump')}
            onPointerCancel={handleHoldUp('jump')}
            onLostPointerCapture={handleHoldUp('jump')}
            className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 transition-transform duration-75 sm:h-[68px] sm:w-[68px] [@media(max-height:480px)]:h-14 [@media(max-height:480px)]:w-14 ${
              pressed.jump
                ? 'scale-95 border-sky-200 bg-sky-400 text-slate-950'
                : 'border-sky-300/80 bg-sky-500/90 text-slate-950'
            }`}
          >
            <ArrowUp className="h-6 w-6 stroke-[2.5] sm:h-7 sm:w-7" />
            <span className="text-[10px] font-bold tracking-wider">JUMP</span>
          </button>
        </div>
      </div>
    </div>
  );
}
