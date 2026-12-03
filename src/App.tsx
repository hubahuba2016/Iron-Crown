import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameOverlays, type TouchButtonsMode } from './components/GameOverlays';
import { MobileControls } from './components/MobileControls';
import { IronCrownEngine, type InputState } from './game/engine';
import { sound } from './game/sound';
import { loadGameSprites } from './game/sprites';
import { loadHighScoreRecord } from './game/storage';
import type { GameState, HudSnapshot } from './game/types';

const TOUCH_MODE_STORAGE_KEY = 'iron_crown_touch_mode';

function loadTouchMode(): TouchButtonsMode {
  try {
    const val = localStorage.getItem(TOUCH_MODE_STORAGE_KEY);
    if (val === 'auto' || val === 'on' || val === 'off') return val;
  } catch {
    // Ignore storage access errors
  }
  return 'auto';
}

function detectTouchEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const narrowViewport = window.innerWidth < 1024;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return narrowViewport || coarsePointer || hasTouchPoints;
}

function createInitialHud(): HudSnapshot {
  const rec = loadHighScoreRecord();
  return {
    score: 0,
    highScore: rec.highScore,
    isNewHighScore: false,
    distance: 0,
    kills: 0,
    combo: 1,
    comboTimerRatio: 0,
    hp: 100,
    maxHp: 100,
    shieldActive: false,
    shieldActiveRatio: 0,
    shieldReady: true,
    shieldCooldownRatio: 1,
    speedMultiplier: 1,
    bestDistance: rec.bestDistance,
    bestKills: rec.bestKills,
    bestCombo: rec.bestCombo,
    deathReason: '',
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const engineRef = useRef<IronCrownEngine | null>(null);
  const dprRef = useRef<number>(1);

  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    jumpHeld: false,
    jumpPressed: false,
    down: false,
    shoot: false,
    shieldPressed: false,
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(() => createInitialHud());
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => sound.isMusicEnabled());
  const [touchButtonsMode, setTouchButtonsMode] = useState<TouchButtonsMode>(() => loadTouchMode());
  const [autoTouchDetected, setAutoTouchDetected] = useState<boolean>(() => detectTouchEnvironment());
  const [autoFire, setAutoFire] = useState<boolean>(false);

  const autoFireRef = useRef<boolean>(false);
  const showTouchRef = useRef<boolean>(false);
  const gameOverAtRef = useRef<number>(0);

  const showTouchControls =
    touchButtonsMode === 'on' || (touchButtonsMode === 'auto' && autoTouchDetected);

  useEffect(() => {
    autoFireRef.current = autoFire;
  }, [autoFire]);

  useEffect(() => {
    showTouchRef.current = showTouchControls;
  }, [showTouchControls]);

  const clearInputs = useCallback(() => {
    inputRef.current.left = false;
    inputRef.current.right = false;
    inputRef.current.down = false;
    inputRef.current.shoot = false;
    inputRef.current.jumpHeld = false;
    inputRef.current.jumpPressed = false;
    inputRef.current.shieldPressed = false;
  }, []);

  // Reset held inputs if leaving active gameplay
  useEffect(() => {
    if (gameState !== 'PLAYING') {
      clearInputs();
    }
  }, [gameState, clearInputs]);

  // Listen for viewport changes, coarse pointers, and real touch input
  useEffect(() => {
    const updateEnv = () => {
      setAutoTouchDetected((prev) => prev || detectTouchEnvironment());
      if (!detectTouchEnvironment()) {
        // Allow hiding auto controls if resized back to large desktop without touch
        const coarse =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches;
        const hasTouch =
          typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
        if (!coarse && !hasTouch) {
          setAutoTouchDetected(false);
        }
      }
    };

    const onFirstTouch = () => {
      setAutoTouchDetected(true);
    };

    window.addEventListener('resize', updateEnv);
    window.addEventListener('touchstart', onFirstTouch, { passive: true });
    return () => {
      window.removeEventListener('resize', updateEnv);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  const syncHudFromEngine = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextState = engine.getState();
    setGameState((prev) => {
      if (prev !== 'GAME_OVER' && nextState === 'GAME_OVER') {
        gameOverAtRef.current = performance.now();
      }
      return nextState;
    });
    setHud(engine.getHudSnapshot());
  }, []);

  const handleStart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    sound.unlock();
    engine.startNewRun();
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getState();
    if (current === 'PLAYING') {
      engine.setState('PAUSED');
      syncHudFromEngine();
    } else if (current === 'PAUSED') {
      sound.unlock();
      engine.setState('PLAYING');
      syncHudFromEngine();
    }
  }, [syncHudFromEngine]);

  const handleResume = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    sound.unlock();
    engine.setState('PLAYING');
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handleRestart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    sound.unlock();
    engine.startNewRun();
    syncHudFromEngine();
  }, [syncHudFromEngine]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleToggleMusic = useCallback(() => {
    const nextMusic = sound.toggleMusic();
    setMusicEnabled(nextMusic);
  }, []);

  const handleToggleAutoFire = useCallback(() => {
    setAutoFire((prev) => !prev);
  }, []);

  const handleCycleTouchMode = useCallback(() => {
    setTouchButtonsMode((prev) => {
      const next: TouchButtonsMode =
        prev === 'auto' ? 'on' : prev === 'on' ? 'off' : 'auto';
      try {
        localStorage.setItem(TOUCH_MODE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Keep background music synchronized with current game state
  useEffect(() => {
    sound.setGameState(gameState);
  }, [gameState]);

  // Unlock Web Audio context on first user gesture for background music
  useEffect(() => {
    const unlockAudio = () => {
      sound.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Initialize sprites, engine, and main animation loop
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;

    const setup = async () => {
      try {
        const sprites = await loadGameSprites();
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setLoadError('Unable to initialize 2D graphics context.');
          setLoading(false);
          return;
        }

        const updateCanvasSize = () => {
          const container = containerRef.current;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const w = Math.max(
            300,
            container?.clientWidth ||
              window.visualViewport?.width ||
              window.innerWidth
          );
          const h = Math.max(
            240,
            container?.clientHeight ||
              window.visualViewport?.height ||
              window.innerHeight
          );
          const targetW = Math.floor(w * dpr);
          const targetH = Math.floor(h * dpr);
          dprRef.current = dpr;
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          engineRef.current?.resize(w, h);
        };

        const initW =
          containerRef.current?.clientWidth ||
          window.visualViewport?.width ||
          window.innerWidth;
        const initH =
          containerRef.current?.clientHeight ||
          window.visualViewport?.height ||
          window.innerHeight;

        const engine = new IronCrownEngine(sprites, initW, initH);
        engineRef.current = engine;
        updateCanvasSize();
        window.addEventListener('resize', updateCanvasSize);
        window.addEventListener('orientationchange', updateCanvasSize);
        window.visualViewport?.addEventListener('resize', updateCanvasSize);

        let resizeObserver: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
          resizeObserver = new ResizeObserver(() => {
            updateCanvasSize();
          });
          resizeObserver.observe(containerRef.current);
        }

        setLoading(false);
        syncHudFromEngine();

        let lastTime = performance.now();
        let hudSyncAccumulator = 0;

        const tick = (now: number) => {
          if (cancelled) return;
          const dt = (now - lastTime) / 1000;
          lastTime = now;

          const currentInput = inputRef.current;
          const prevState = engine.getState();

          const effectiveInput: InputState =
            autoFireRef.current && showTouchRef.current
              ? { ...currentInput, shoot: true }
              : currentInput;

          engine.update(dt, effectiveInput);

          // Consume single-frame edge triggers
          currentInput.jumpPressed = false;
          currentInput.shieldPressed = false;

          const dpr = dprRef.current;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          engine.render(ctx);

          const nextState = engine.getState();
          hudSyncAccumulator += dt;
          if (nextState !== prevState || hudSyncAccumulator >= 0.065) {
            hudSyncAccumulator = 0;
            syncHudFromEngine();
          }

          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);

        return () => {
          window.removeEventListener('resize', updateCanvasSize);
          window.removeEventListener('orientationchange', updateCanvasSize);
          window.visualViewport?.removeEventListener('resize', updateCanvasSize);
          resizeObserver?.disconnect();
        };
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to load game sprites.'
          );
          setLoading(false);
        }
      }
      return undefined;
    };

    let cleanupResize: (() => void) | undefined;
    setup().then((fn) => {
      cleanupResize = fn;
    });

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (cleanupResize) cleanupResize();
    };
  }, [syncHudFromEngine]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const engine = engineRef.current;
      const state = engine?.getState();

      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
        if (state === 'PLAYING' || state === 'PAUSED') {
          handleTogglePause();
        }
        return;
      }

      if (state === 'TITLE_MENU' && (code === 'Enter' || code === 'Space') && !e.repeat) {
        handleStart();
        return;
      }

      if (
        state === 'GAME_OVER' &&
        (code === 'Enter' || code === 'Space') &&
        !e.repeat &&
        performance.now() - gameOverAtRef.current > 450
      ) {
        handleRestart();
        return;
      }

      if (code === 'KeyA' || code === 'ArrowLeft') inputRef.current.left = true;
      if (code === 'KeyD' || code === 'ArrowRight') inputRef.current.right = true;
      if (code === 'KeyS' || code === 'ArrowDown') inputRef.current.down = true;
      if (code === 'KeyJ' || code === 'KeyF' || code === 'Enter') {
        inputRef.current.shoot = true;
      }

      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        if (!inputRef.current.jumpHeld) {
          inputRef.current.jumpPressed = true;
        }
        inputRef.current.jumpHeld = true;
      }

      if ((code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') && !e.repeat) {
        inputRef.current.shieldPressed = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyA' || code === 'ArrowLeft') inputRef.current.left = false;
      if (code === 'KeyD' || code === 'ArrowRight') inputRef.current.right = false;
      if (code === 'KeyS' || code === 'ArrowDown') inputRef.current.down = false;
      if (code === 'KeyJ' || code === 'KeyF' || code === 'Enter') {
        inputRef.current.shoot = false;
      }
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        inputRef.current.jumpHeld = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
    };
  }, [clearInputs, handleRestart, handleStart, handleToggleMute, handleTogglePause]);

  return (
    <main
      ref={containerRef}
      className="game-canvas-lock fixed inset-0 h-[100dvh] w-full overflow-hidden bg-[#080D18]"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        onPointerDown={(e) => {
          if (gameState !== 'PLAYING' || e.pointerType !== 'mouse') return;
          if (e.button === 0) {
            inputRef.current.shoot = true;
          } else if (e.button === 2) {
            inputRef.current.shieldPressed = true;
          }
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== 'mouse') return;
          if (e.button === 0) {
            inputRef.current.shoot = false;
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') {
            inputRef.current.shoot = false;
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
        }}
      />

      {!loading && !loadError && (
        <GameHud
          hud={hud}
          gameState={gameState}
          muted={muted}
          musicEnabled={musicEnabled}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onToggleMusic={handleToggleMusic}
        />
      )}

      {!loading && !loadError && (
        <GameOverlays
          gameState={gameState}
          hud={hud}
          touchControlsActive={showTouchControls}
          touchButtonsMode={touchButtonsMode}
          onStart={handleStart}
          onResume={handleResume}
          onRestart={handleRestart}
          onCycleTouchMode={handleCycleTouchMode}
        />
      )}

      {/* Multi-touch on-screen buttons for phones, tablets, and narrow viewports */}
      {!loading && !loadError && gameState === 'PLAYING' && showTouchControls && (
        <MobileControls
          inputRef={inputRef}
          hud={hud}
          autoFire={autoFire}
          onToggleAutoFire={handleToggleAutoFire}
        />
      )}

      {loading && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#080D18]">
          <div className="text-center">
            <div
              className="text-3xl font-bold text-slate-100"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Iron Crown
            </div>
            <p className="mt-2 text-sm text-slate-400">Loading tactical assets…</p>
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#080D18] p-6">
          <div className="max-w-md rounded-xl border border-red-500/40 bg-slate-900 p-6 text-center">
            <h2 className="text-lg font-semibold text-red-300">Unable to Load Assets</h2>
            <p className="mt-2 text-sm text-slate-300">{loadError}</p>
          </div>
        </div>
      )}
    </main>
  );
}
