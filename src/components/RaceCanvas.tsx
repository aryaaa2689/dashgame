"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RaceEngine, RacerConfig, HudState, RaceResult } from "@/game/engine";
import { audio } from "@/game/audio";

const ORD = ["1", "2", "3", "4", "5", "6", "7", "8"];
const SUF = ["ST", "ND", "RD", "TH", "TH", "TH", "TH", "TH"];

function Tachometer({ speed, boost }: { speed: number; boost: number }) {
  const maxSpeed = 120;
  const pct = Math.max(0, Math.min(1, speed / maxSpeed));
  const R = 44;
  const C = 2 * Math.PI * R;
  const SWEEP = 0.72;
  const arc = C * SWEEP;
  const ready = boost >= 0.95;

  return (
    <div className="relative h-[74px] w-[74px] drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] sm:h-24 sm:w-24">
      <svg viewBox="0 0 110 110" className="h-full w-full">
        <g transform="rotate(140 55 55)">
          <circle cx="55" cy="55" r="51" fill="rgba(6,11,16,0.8)" />
          <circle cx="55" cy="55" r="51" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
          <circle
            cx="55"
            cy="55"
            r={R}
            fill="none"
            stroke="rgba(255,255,255,0.1)"
            strokeWidth="7"
            strokeDasharray={`${arc} ${C}`}
          />
          <circle
            cx="55"
            cy="55"
            r={R}
            fill="none"
            stroke={pct > 0.82 ? "#ff2a5f" : "#00f0ff"}
            strokeWidth="7"
            strokeDasharray={`${arc * pct} ${C}`}
            style={{ transition: "stroke-dasharray 90ms linear" }}
          />
          <circle
            cx="55"
            cy="55"
            r={R - 9}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="3"
            strokeDasharray={`${2 * Math.PI * (R - 9) * SWEEP} ${2 * Math.PI * (R - 9)}`}
          />
          <circle
            cx="55"
            cy="55"
            r={R - 9}
            fill="none"
            stroke="#ffd700"
            strokeWidth="3"
            strokeDasharray={`${2 * Math.PI * (R - 9) * SWEEP * boost} ${2 * Math.PI * (R - 9)}`}
          />
        </g>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pb-1">
        <span className="tabnum font-mono text-xl font-black leading-none text-white tracking-tight sm:text-2xl">
          {Math.round(speed)}
        </span>
        <span className="mt-0.5 text-[7px] font-bold uppercase tracking-[0.2em] text-cyan-400/80 sm:text-[8px]">
          KM/H
        </span>
      </div>
      <div
        className="absolute inset-x-2 -bottom-1 h-1.5 overflow-hidden rounded-full bg-black/60 ring-1 ring-white/10"
        aria-hidden
      >
        <div
          className={`h-full rounded-full transition-all duration-100 ${
            ready ? "bg-gradient-to-r from-yellow-300 to-orange-500" : "bg-cyan-400"
          }`}
          style={{ width: `${Math.round(boost * 100)}%` }}
        />
      </div>
    </div>
  );
}

export default function RaceCanvas({
  trackId,
  racers,
  startAt,
  netPush,
  onEngine,
  onFinish,
  onExit,
}: {
  trackId: string;
  racers: RacerConfig[];
  startAt: number;
  netPush?: (s: { dist: number; lane: number; hop: number; speed: number }) => void;
  onEngine?: (e: RaceEngine | null) => void;
  onFinish: (r: RaceResult[]) => void;
  onExit: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [touchUi] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820),
  );
  const [paused, setPaused] = useState(false);
  const [steer, setSteer] = useState(0);
  const padRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new RaceEngine(canvas, trackId, racers, setHud, onFinish);
    engine.setStartAt(startAt);
    if (netPush) engine.netPush = netPush;
    engineRef.current = engine;
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __eng?: RaceEngine }).__eng = engine;
    }
    onEngine?.(engine);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "p" || e.key === "P") {
        setPaused((prev) => {
          const next = !prev;
          if (engineRef.current) engineRef.current.running = !next;
          return next;
        });
      }
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      window.removeEventListener("keydown", handleKey);
      engine.dispose();
      if (process.env.NODE_ENV !== "production") delete (window as unknown as { __eng?: RaceEngine }).__eng;
      engineRef.current = null;
      onEngine?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePause = () => {
    try {
      audio.uiClick();
    } catch {}
    setPaused((prev) => {
      const next = !prev;
      if (engineRef.current) engineRef.current.running = !next;
      return next;
    });
  };

  const eng = () => engineRef.current;
  const cd = hud?.countdown ?? null;
  const place = hud?.place ?? 1;
  const boost = hud?.boostCharge ?? 0;
  const ready = boost >= 0.95;
  const showGo = cd === 0 && (hud?.time ?? 0) < 0.9;

  /** Analog steering pad: drag anywhere on it, it springs back on release. */
  const padHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      const el = padRef.current;
      if (!el) return;
      el.setPointerCapture(e.pointerId);
      updateSteer(e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (steer === 0 && e.buttons === 0) return;
      updateSteer(e.clientX);
    },
    onPointerUp: () => {
      setSteer(0);
      eng()?.setSteer(0);
    },
    onPointerCancel: () => {
      setSteer(0);
      eng()?.setSteer(0);
    },
  };

  const updateSteer = useCallback((clientX: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const v = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    setSteer(v);
    eng()?.setSteer(v);
  }, []);

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-slate-950 font-display touch-none">
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full touch-none" />

      {/* Cinematic vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 42%, rgba(255,255,255,0.04) 0%, transparent 58%, rgba(0,0,0,0.42) 100%)",
        }}
      />

      {/* Top-left: pause + circuit */}
      <div className="absolute z-20 flex items-center gap-2" style={{ left: "calc(0.5rem + var(--safe-left))", top: "calc(0.5rem + var(--safe-top))" }}>
        <button
          onClick={togglePause}
          className="pointer-events-auto rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-white/90 backdrop-blur-md transition hover:bg-black/75 hover:text-cyan-300 touch-manipulation sm:px-4 sm:text-xs"
        >
          ❚❚ <span className="hidden sm:inline">Pause</span>
        </button>
      </div>

      {/* Top-centre: position badge */}
      <div
        className="pointer-events-none absolute inset-x-0 z-10 flex justify-center"
        style={{ top: "calc(0.25rem + var(--safe-top))" }}
      >
        <div
          className="relative -rotate-2 text-[2.9rem] font-black italic leading-none tracking-[-0.06em] sm:text-[3.6rem]"
          style={{
            color: "#ffd700",
            WebkitTextStroke: "4px #0a0d14",
            textShadow: "0 5px 0 #b35900, 0 10px 20px rgba(0,0,0,.55), 0 0 18px rgba(255,215,0,.35)",
          }}
        >
          <span
            className="absolute inset-0 bg-gradient-to-b from-white via-[#ffe600] to-[#ff6600] bg-clip-text text-transparent"
            style={{ WebkitTextStroke: "0 transparent" }}
          >
            {ORD[place - 1] ?? "1"}
            <span className="text-[0.45em] tracking-[-0.1em]">{(SUF[place - 1] ?? "TH").toLowerCase()}</span>
          </span>
          <span aria-hidden="true">
            {ORD[place - 1] ?? "1"}
            <span className="text-[0.45em] tracking-[-0.1em]">{(SUF[place - 1] ?? "TH").toLowerCase()}</span>
          </span>
        </div>
      </div>

      {/* Top-right: tachometer */}
      <div
        className="pointer-events-none absolute z-10 flex flex-col items-end"
        style={{ right: "calc(0.5rem + var(--safe-right))", top: "calc(0.5rem + var(--safe-top))" }}
      >
        <Tachometer speed={hud?.speed ?? 0} boost={boost} />
        <div
          className={`mt-2 rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.18em] backdrop-blur-md sm:px-2.5 sm:text-[9px] ${
            ready
              ? "border-yellow-400 bg-yellow-500/25 text-yellow-300 animate-pulse"
              : "border-white/15 bg-black/55 text-white/45"
          }`}
        >
          {ready ? "⚡ Nitro ready" : "Nitro charging"}
        </div>
      </div>

      {/* Left: compact race order ladder */}
      <div className={`pointer-events-none absolute left-2 z-10 hidden -translate-y-1/2 flex-col gap-[3px] sm:flex sm:left-4 ${touchUi ? "top-[46%]" : "top-1/2"} max-[520px]:hidden`}>
        <div className="mb-1 font-mono text-[8px] font-bold uppercase tracking-[0.28em] text-white/35">
          Race order
        </div>
        {hud?.racers.slice(0, 8).map((r, i) => (
          <div
            key={r.id}
            className="flex items-center gap-2 border-l-2 py-[3px] pl-1.5 pr-2.5 backdrop-blur-[2px]"
            style={{
              borderColor: r.isPlayer ? "#00f0ff" : r.color,
              background: r.isPlayer ? "rgba(0,240,255,.18)" : "rgba(0,0,0,.35)",
            }}
          >
            <span className="tabnum w-2.5 font-mono text-[10px] font-bold text-white/50">{i + 1}</span>
            <span
              className={`w-16 truncate text-[10px] font-black uppercase tracking-wider ${
                r.isPlayer ? "text-cyan-300" : "text-white/65"
              }`}
            >
              {r.name}
            </span>
            <span className="tabnum font-mono text-[9px] text-white/35">
              {(r.progress * 100).toFixed(0)}%
            </span>
          </div>
        ))}
      </div>

      {/* Bottom: circuit progress strip */}
      <div className={`pointer-events-none absolute inset-x-0 z-10 px-3 sm:bottom-3 sm:px-8 ${touchUi ? "bottom-32" : "bottom-2"}`}>
        <div className="mx-auto max-w-lg">
          <div className="mb-1 flex items-center justify-between font-mono text-[9px] font-bold uppercase tracking-[0.22em] text-white/45">
            <span>Circuit</span>
            <span className="text-cyan-400">{((hud?.progress ?? 0) * 100).toFixed(0)}%</span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full border border-white/15 bg-black/60 backdrop-blur-md">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-yellow-300 shadow-[0_0_10px_rgba(0,240,255,0.5)]"
              style={{ width: `${((hud?.progress ?? 0) * 100).toFixed(1)}%` }}
            />
            {hud?.racers
              .filter((r) => !r.isPlayer)
              .map((r) => (
                <div
                  key={r.id}
                  className="absolute top-0 h-full w-[3px] rounded-full opacity-80"
                  style={{ left: `${(r.progress * 100).toFixed(1)}%`, background: r.color }}
                />
              ))}
          </div>
        </div>
      </div>

      {/* Touch controls */}
      {touchUi ? (
        <div
          className="absolute inset-x-0 z-20 flex items-end justify-between gap-3 px-3 pb-2"
          style={{ bottom: "calc(2.25rem + var(--safe-bottom))" }}
        >
          {/* Analog steering pad */}
          <div
            ref={padRef}
            {...padHandlers}
            className="relative flex h-20 w-[46vw] max-w-[190px] items-center justify-center rounded-2xl border border-white/20 bg-black/45 backdrop-blur-md touch-none"
          >
            <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/15" />
            <span className="pointer-events-none absolute left-2 text-lg text-white/35">◀</span>
            <span className="pointer-events-none absolute right-2 text-lg text-white/35">▶</span>
            <span
              className="pointer-events-none h-10 w-10 rounded-full border border-cyan-300/70 bg-cyan-400/25 shadow-[0_0_18px_rgba(0,240,255,.45)] transition-transform duration-75"
              style={{ transform: `translateX(${steer * 38}px)` }}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onPointerDown={() => eng()?.doBoost()}
              className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl border backdrop-blur-md transition active:scale-95 touch-manipulation ${
                ready
                  ? "border-yellow-400 bg-yellow-500/25 text-yellow-300 shadow-[0_0_24px_rgba(255,215,0,0.5)] animate-pulse"
                  : "border-white/15 bg-black/45 text-white/40"
              }`}
            >
              <span className="text-lg leading-none">⚡</span>
              <span className="mt-0.5 text-[8px] font-black uppercase tracking-widest">Nitro</span>
            </button>
            <button
              onPointerDown={() => eng()?.doJump()}
              className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/20 text-emerald-300 backdrop-blur-md active:scale-95 active:bg-emerald-400/40 touch-manipulation"
            >
              <span className="text-lg leading-none">▲</span>
              <span className="mt-0.5 text-[8px] font-black uppercase tracking-widest">Jump</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute bottom-11 left-1/2 z-10 hidden -translate-x-1/2 items-center gap-2 sm:flex">
          {[
            ["A / D", "Steer"],
            ["SPACE", "Jump"],
            ["SHIFT", ready ? "Nitro ready" : "Nitro"],
          ].map(([k, label], i) => (
            <div
              key={k}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 backdrop-blur-md ${
                i === 2 && ready
                  ? "border-yellow-400 bg-yellow-500/20 text-yellow-300"
                  : "border-white/10 bg-black/45 text-white/50"
              }`}
            >
              <kbd className="font-mono text-[10px] font-bold text-cyan-400">{k}</kbd>
              <span className="text-[9px] font-bold uppercase tracking-[0.18em]">{label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Countdown */}
      {cd !== null && cd > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/35 backdrop-blur-[2px]">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.55em] text-cyan-400">
            Get ready
          </div>
          <div className="relative flex h-32 w-32 items-center justify-center">
            <div className="absolute inset-0 rounded-full border-2 border-cyan-400/40" />
            <div className="absolute inset-0 animate-ping rounded-full border-2 border-yellow-400/60" />
            <span
              key={cd}
              className="tabnum font-mono text-[5.5rem] font-black leading-none text-white drop-shadow-[0_0_40px_rgba(0,240,255,0.8)]"
            >
              {cd}
            </span>
          </div>
        </div>
      )}

      {showGo && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <div
            className="animate-[go_.85s_ease-out_forwards] text-7xl font-black italic uppercase tracking-tight text-emerald-400"
            style={{ textShadow: "0 0 60px rgba(0,255,136,.9)" }}
          >
            GO!
          </div>
        </div>
      )}

      {/* Pause menu */}
      {paused && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm animate-[fadeUp_.25s_ease-out] rounded-2xl border border-cyan-400/40 bg-slate-900/90 p-6 text-center shadow-[0_0_50px_rgba(0,240,255,0.25)]">
            <h2 className="mb-1 text-2xl font-black uppercase tracking-widest text-cyan-400">
              Game paused
            </h2>
            <p className="mb-6 font-mono text-xs uppercase tracking-wider text-white/50">Race on pause</p>
            <div className="flex flex-col gap-3">
              <button
                onClick={togglePause}
                className="w-full rounded-xl border border-cyan-400/60 bg-cyan-500/20 py-3 text-sm font-black uppercase tracking-wider text-cyan-300 transition hover:bg-cyan-500/30 touch-manipulation"
              >
                Resume race
              </button>
              <button
                onClick={() => {
                  try {
                    audio.uiBack();
                  } catch {}
                  onExit();
                }}
                className="w-full rounded-xl border border-white/20 bg-white/5 py-3 text-sm font-black uppercase tracking-wider text-white/70 transition hover:bg-white/10 hover:text-white touch-manipulation"
              >
                Exit to main menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Finish banner */}
      {hud?.finished && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-30 flex -translate-y-1/2 justify-center px-4">
          <div className="animate-[fadeUp_.4s_ease-out] rounded-2xl border border-cyan-400/40 bg-black/80 px-8 py-5 text-center shadow-[0_0_50px_rgba(0,240,255,0.3)] backdrop-blur-xl">
            <div className="text-[10px] font-bold uppercase tracking-[0.45em] text-white/50">
              Race finished
            </div>
            <div className="mt-1 text-3xl font-black uppercase tracking-tight text-cyan-300">
              P{place} · {(hud.time ?? 0).toFixed(2)}s
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        @keyframes go {
          0% {
            transform: scale(0.4) skewX(-10deg);
            opacity: 0;
          }
          30% {
            transform: scale(1.15) skewX(-10deg);
            opacity: 1;
          }
          100% {
            transform: scale(1.8) skewX(-10deg);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}
