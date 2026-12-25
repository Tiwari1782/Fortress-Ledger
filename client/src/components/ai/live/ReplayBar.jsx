import { RotateCcw } from "lucide-react";
import { AI_TIMINGS } from "../shared/timings";

const PHASE_LABEL = {
  idle: "Idle",
  packet: "Routing",
  working: "Running",
  settle: "Completing",
  done: "Complete",
};

export default function ReplayBar({
  total,
  cursor,
  paused,
  speed,
  activePhase,
  finished,
  onTogglePause,
  onSeek,
  onReplay,
  onSpeedChange,
}) {
  if (!total) return null;
  return (
    <div
      className="p-4 rounded-3xl border glass flex flex-wrap items-center gap-3 sm:gap-4"
      style={{ borderColor: "var(--border-default)" }}
    >
      <button
        type="button"
        disabled={finished && !paused}
        onClick={onTogglePause}
        className="px-4 py-2 rounded-xl border text-xs font-bold ai-btn-press disabled:opacity-50"
        style={{
          background: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
      >
        {paused ? "Resume" : "Pause"}
      </button>

      <button
        type="button"
        onClick={onReplay}
        className="px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ai-btn-press"
        style={{
          background: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
      >
        <RotateCcw size={13} /> Replay
      </button>

      <input
        type="range"
        className="flex-1 min-w-[140px] accent-emerald-600"
        min="1"
        max={total}
        value={Math.max(1, Math.min(cursor, total))}
        aria-label="Replay backend event step"
        onChange={(e) => onSeek(Number(e.target.value))}
      />

      <div
        className="flex items-center p-0.5 rounded-xl border"
        style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
        role="group"
        aria-label="Playback speed"
      >
        {AI_TIMINGS.SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeedChange(s)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold font-mono ai-btn-press"
            style={
              speed === s
                ? { background: "var(--brand-primary)", color: "#ffffff" }
                : { color: "var(--text-secondary)" }
            }
          >
            {s}x
          </button>
        ))}
      </div>

      <span
        className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border"
        style={{
          background: "var(--bg-base)",
          borderColor: "var(--border-default)",
          color:
            activePhase === "working" || activePhase === "packet"
              ? "rgb(217, 119, 6)"
              : activePhase === "done"
                ? "var(--brand-primary)"
                : "var(--text-secondary)",
        }}
      >
        {PHASE_LABEL[activePhase] || activePhase} · {cursor}/{total}
      </span>
    </div>
  );
}
