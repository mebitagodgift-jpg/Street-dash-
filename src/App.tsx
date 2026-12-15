import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Download,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RunnerEngine } from './game/RunnerEngine';
import { CHARACTERS, CharacterId, GameState, HudState } from './game/types';
import { soundEngine } from './game/audio';

const INITIAL_HUD: HudState = {
  score: 0,
  highScore: 0,
  coins: 0,
  totalCoins: 0,
  distance: 0,
  speedMultiplier: 1.0,
  isNewBest: false,
  activeCharacter: 'kairo',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunnerEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('menu');
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [selectedChar, setSelectedChar] = useState<CharacterId>('kairo');
  const [initError, setInitError] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [volume, setVolume] = useState<number>(() => soundEngine.getVolume());
  const [showVolumeMenu, setShowVolumeMenu] = useState<boolean>(false);
  const [exportingZip, setExportingZip] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [showTouchPad, setShowTouchPad] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return (
        window.matchMedia?.('(pointer: coarse)')?.matches ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    let engine: RunnerEngine | null = null;
    try {
      engine = new RunnerEngine(
        mountEl,
        selectedChar,
        (nextHud) => setHud(nextHud),
        (nextState) => setGameState(nextState),
        (fatalMsg) => setInitError(fatalMsg)
      );
      engineRef.current = engine;
      setInitError(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'WebGL initialization failed on this device.';
      console.error('RunnerEngine init failed:', err);
      setInitError(msg);
    }

    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectCharacter = (charId: CharacterId) => {
    soundEngine.unlock();
    setSelectedChar(charId);
    engineRef.current?.setCharacter(charId);
  };

  const handleStart = () => {
    setShowVolumeMenu(false);
    engineRef.current?.startGame();
  };

  const handleTogglePause = () => {
    setShowVolumeMenu(false);
    engineRef.current?.togglePause();
  };

  const handleMenu = () => {
    setShowVolumeMenu(false);
    engineRef.current?.returnToMenu();
  };

  const handleToggleMute = () => {
    soundEngine.unlock();
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const handleVolumeChange = (nextVol: number) => {
    soundEngine.unlock();
    const clamped = Math.max(0, Math.min(1, nextVol));
    soundEngine.setVolume(clamped);
    setVolume(clamped);
    if (clamped > 0 && muted) {
      setMuted(false);
    }
  };

  const effectiveVolumePct = muted ? 0 : Math.round(volume * 100);

  const handleExportProjectZip = async () => {
    if (exportingZip) return;
    setExportingZip(true);
    setExportNotice(null);
    try {
      const res = await fetch('/STREET-DASH-3D-Project.zip', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Export archive is not available.');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'STREET-DASH-3D-Project.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      setExportNotice('Saved STREET-DASH-3D-Project.zip');
    } catch {
      const fallback = document.createElement('a');
      fallback.href = '/STREET-DASH-3D-Project.zip';
      fallback.download = 'STREET-DASH-3D-Project.zip';
      document.body.appendChild(fallback);
      fallback.click();
      document.body.removeChild(fallback);
      setExportNotice('Started download');
    } finally {
      setExportingZip(false);
    }
  };

  return (
    <div className="fixed inset-0 w-screen h-dvh overflow-hidden bg-slate-950 select-none">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full z-0"
        aria-label="Street Dash 3D game viewport"
      />

      {/* Top HUD Bar (always visible, unobtrusive) */}
      <header className="absolute top-0 left-0 right-0 z-20 pointer-events-none px-3 pt-3 sm:px-6 sm:pt-4 flex items-start justify-between gap-2">
        {gameState === 'playing' || gameState === 'paused' ? (
          <>
            {/* Score & Speed Readout */}
            <div className="pointer-events-auto flex items-center gap-3 bg-slate-950/85 border border-white/15 rounded-xl px-3 sm:px-4 py-2 shadow-lg shrink-0">
              <div>
                <div className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-400">
                  SCORE
                </div>
                <div className="font-mono-num text-lg sm:text-2xl font-bold text-white leading-tight">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="h-7 w-px bg-white/15 hidden sm:block" aria-hidden="true" />
              <div className="hidden sm:block">
                <div className="text-[11px] font-semibold tracking-wider text-slate-400">
                  PACE
                </div>
                <div className="font-mono-num text-sm sm:text-base font-bold text-amber-400 leading-tight">
                  {hud.speedMultiplier.toFixed(1)}x
                </div>
              </div>
            </div>

            {/* Coins & Action Controls */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-slate-950/85 border border-white/15 rounded-xl px-2.5 sm:px-3.5 py-2 shadow-lg">
                <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-mono-num text-sm sm:text-lg font-bold text-amber-300">
                  {hud.coins}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowTouchPad((v) => !v)}
                aria-label="Toggle on-screen touch buttons"
                title="Toggle on-screen touch buttons"
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  showTouchPad
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950/85 text-slate-200 border-white/15 hover:bg-slate-900'
                }`}
              >
                <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                title={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                className={`h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl border text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  muted || volume === 0
                    ? 'bg-slate-950/85 border-white/15 text-slate-400 hover:bg-slate-900'
                    : 'bg-slate-950/85 border-amber-400/50 text-amber-300 hover:bg-slate-900'
                }`}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 shrink-0" />
                )}
                <span>{muted || volume === 0 ? 'Muted' : 'Sound'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowVolumeMenu((v) => !v)}
                aria-label="Adjust volume"
                title="Adjust volume"
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  showVolumeMenu
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950/85 text-slate-200 border-white/15 hover:bg-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePause}
                aria-label={gameState === 'paused' ? 'Resume game' : 'Pause game'}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-slate-950/85 border border-white/15 text-white hover:bg-slate-900 flex items-center justify-center transition-colors cursor-pointer"
              >
                {gameState === 'paused' ? (
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                ) : (
                  <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Menu / Game Over Top Stats */}
            <div className="pointer-events-auto flex items-center gap-3 sm:gap-4 bg-slate-950/85 border border-white/15 rounded-xl px-3.5 sm:px-4 py-2 shadow-lg text-sm">
              <div className="flex items-center gap-1.5 text-slate-200">
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-slate-400">Best</span>
                <span className="font-mono-num font-bold text-white">
                  {hud.highScore.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <div className="flex items-center gap-1.5 text-slate-200">
                <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.totalCoins.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMute}
                title={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                className={`h-11 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  muted || volume === 0
                    ? 'bg-slate-950/85 border-white/15 text-slate-400 hover:bg-slate-900'
                    : 'bg-slate-950/85 border-amber-400/50 text-amber-300 hover:bg-slate-900'
                }`}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 shrink-0" />
                )}
                <span>{muted || volume === 0 ? 'Muted' : 'Sound ON'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowVolumeMenu((v) => !v)}
                aria-label="Adjust volume"
                title="Adjust volume"
                className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                  showVolumeMenu
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950/85 text-slate-200 border-white/15 hover:bg-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </>
        )}
      </header>

      {/* Top-Right Compact Volume Popover */}
      {showVolumeMenu && (
        <div
          data-ui-control="true"
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="absolute top-16 right-4 sm:right-6 z-30 w-56 bg-slate-950/95 border border-white/15 rounded-xl p-3.5 shadow-2xl"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2">
            <span>Music & SFX Volume</span>
            <span className="font-mono-num text-amber-400">{effectiveVolumePct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={effectiveVolumePct}
            onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
            aria-label="Master volume"
            className="w-full h-2 accent-amber-400 cursor-pointer"
          />
        </div>
      )}

      {/* WebGL Error Fallback Card (prevents blank white screen on unsupported GPUs) */}
      {initError && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/90">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-6 text-center shadow-2xl">
            <h1 className="font-display text-2xl font-bold text-white mb-2">
              STREET DASH <span className="text-amber-400">3D</span>
            </h1>
            <p className="text-sm text-slate-300 mb-3">
              WebGL 3D rendering could not initialize on this device.
            </p>
            <p className="text-xs text-slate-400 mb-5 break-words">{initError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-xl bg-amber-400 text-slate-950 font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* START MENU OVERLAY */}
      {!initError && gameState === 'menu' && (
        <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none flex justify-center p-4 pb-5 sm:p-6">
          <div className="pointer-events-auto w-full max-w-md max-h-[calc(100dvh-76px)] overflow-y-auto bg-slate-950/88 border border-white/15 rounded-2xl p-4 sm:p-6 shadow-2xl">
            <div className="text-center mb-3.5 sm:mb-4">
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                STREET DASH <span className="text-amber-400">3D</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                Dodge express trains, leap barriers, and collect city gold.
              </p>
            </div>

            {/* Original Character Selector */}
            <div className="mb-4">
              <div className="text-xs font-semibold text-slate-400 mb-2">
                Choose Runner
              </div>
              <div className="grid grid-cols-3 gap-2">
                {CHARACTERS.map((char) => {
                  const active = selectedChar === char.id;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => handleSelectCharacter(char.id)}
                      className={`px-2.5 sm:px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-slate-800 border-amber-400 text-white shadow-sm'
                          : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ backgroundColor: char.uiAccent }}
                        />
                        <span className="text-xs sm:text-sm font-bold truncate">
                          {char.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {char.title}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inline Volume Control */}
            <div className="mb-4 bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center gap-3">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
                className="text-amber-400 hover:text-amber-300 shrink-0 cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={effectiveVolumePct}
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                aria-label="Sound volume"
                className="flex-1 h-2 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono-num text-xs font-bold text-slate-300 w-9 text-right">
                {effectiveVolumePct}%
              </span>
            </div>

            {/* Primary Play CTA */}
            <button
              type="button"
              onClick={handleStart}
              className="w-full min-h-[52px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-display text-xl font-bold tracking-wide flex items-center justify-center gap-2.5 transition-all shadow-lg cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              PLAY NOW
            </button>

            <button
              type="button"
              onClick={handleExportProjectZip}
              disabled={exportingZip}
              className="mt-2.5 w-full min-h-[42px] rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-slate-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {exportingZip ? 'Preparing ZIP...' : 'Download Project ZIP'}
              </span>
            </button>
            {exportNotice && (
              <div className="mt-1.5 text-center text-[11px] font-medium text-emerald-400">
                {exportNotice}
              </div>
            )}

            {/* Concise Controls Reference */}
            <div className="mt-3 text-center text-xs text-slate-400">
              <span>Swipe on mobile</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Arrow Keys / WASD</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Space to Jump</span>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {gameState === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm max-h-[calc(100dvh-32px)] overflow-y-auto bg-slate-900 border border-white/15 rounded-2xl p-6 shadow-2xl text-center">
            <h2 className="font-display text-2xl font-bold text-white mb-1">
              Run Paused
            </h2>
            <p className="text-sm text-slate-400 mb-4">
              Score {hud.score.toLocaleString()} · {hud.coins} coins
            </p>

            <div className="mb-4 bg-slate-950/70 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center gap-3 text-left">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
                className="text-amber-400 hover:text-amber-300 shrink-0 cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={effectiveVolumePct}
                onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                aria-label="Pause menu volume"
                className="flex-1 h-2 accent-amber-400 cursor-pointer"
              />
              <span className="font-mono-num text-xs font-bold text-slate-300 w-9 text-right">
                {effectiveVolumePct}%
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>

              <button
                type="button"
                onClick={handleStart}
                className="w-full min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Run
              </button>

              <button
                type="button"
                onClick={handleMenu}
                className="w-full min-h-[44px] rounded-xl bg-transparent hover:bg-slate-800/70 text-slate-300 font-medium transition-colors cursor-pointer"
              >
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {gameState === 'gameover' && (
        <div className="absolute inset-0 z-30 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="w-full max-w-sm max-h-[calc(100dvh-32px)] overflow-y-auto bg-slate-900/95 border border-white/15 rounded-2xl p-6 shadow-2xl">
            <div className="text-center mb-5">
              {hud.isNewBest && (
                <div className="text-xs font-bold tracking-wider text-amber-400 mb-1">
                  NEW HIGH SCORE
                </div>
              )}
              <h2 className="font-display text-3xl font-bold text-white">
                Wipeout
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {hud.distance.toLocaleString()} m dashed at {hud.speedMultiplier.toFixed(1)}x pace
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-5">
              <div className="bg-slate-950/75 border border-white/10 rounded-xl p-3 text-center">
                <div className="text-xs text-slate-400">Final Score</div>
                <div className="font-mono-num text-2xl font-bold text-white mt-0.5">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="bg-slate-950/75 border border-white/10 rounded-xl p-3 text-center">
                <div className="text-xs text-slate-400">Coins Collected</div>
                <div className="font-mono-num text-2xl font-bold text-amber-400 mt-0.5">
                  +{hud.coins}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleStart}
                className="w-full min-h-[50px] rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-display text-lg font-bold tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                PLAY AGAIN
              </button>

              <button
                type="button"
                onClick={handleMenu}
                className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Optional On-Screen Mobile Touch Controls (auto-enabled on touch devices or toggled via HUD) */}
      {gameState === 'playing' && showTouchPad && (
        <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none px-4 pb-5 flex items-end justify-between">
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.steerLeft();
              }}
              aria-label="Move Left"
              className="w-14 h-14 rounded-2xl bg-slate-950/80 border border-white/20 text-white active:bg-amber-400 active:text-slate-950 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.steerRight();
              }}
              aria-label="Move Right"
              className="w-14 h-14 rounded-2xl bg-slate-950/80 border border-white/20 text-white active:bg-amber-400 active:text-slate-950 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>

          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.slide();
              }}
              aria-label="Slide"
              className="w-14 h-14 rounded-2xl bg-slate-950/80 border border-white/20 text-white active:bg-amber-400 active:text-slate-950 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <ArrowDown className="w-6 h-6" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.jump();
              }}
              aria-label="Jump"
              className="w-14 h-14 rounded-2xl bg-amber-400/95 border border-amber-300 text-slate-950 active:bg-amber-300 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <ArrowUp className="w-6 h-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
