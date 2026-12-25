import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Clock, Pause, Play, RotateCcw, Stamp, Wrench } from "lucide-react";
import GateIcon from "./GateIcon";
import GateDetailDrawer from "./GateDetailDrawer";
import { PIPELINE_STAGES, STATUS_COLOR, normalizeNode } from "../shared/constants";
import { prefersReducedMotion } from "../shared/timings";

const SPEEDS = [0.5, 1, 2];

export default function PipelineTrack({
  events = [],
  nodeStates = {},
  hasEvents = false,
  finished = false,
  paused = false,
  speed = 1,
  onTogglePause,
  onReplay,
  onSpeedChange,
}) {
  const [selectedStageId, setSelectedStageId] = useState(null);
  const reduced = prefersReducedMotion();

  // Map real backend events strictly to their owning pipeline gate.
  const eventsByStage = useMemo(() => {
    const map = Object.fromEntries(PIPELINE_STAGES.map((st) => [st.id, []]));
    for (const ev of events) {
      const n = normalizeNode(ev.node);
      if (n === "gate" || ev.tool === "list_tools") map.input.push(ev);
      else if (n === "orch" || n === "txn" || n === "net") map.agents.push(ev);
      else if (["pol", "ledger", "files", "web", "api", "db"].includes(n)) map.tools.push(ev);
      else if (n === "guard") map.guardrails.push(ev);
      else map.report.push(ev);
    }
    return map;
  }, [events]);

  const stageState = (stage) => {
    if (stage.id === "guardrails") return "waiting"; // Unbuilt Phase 5 stays grey
    if (!hasEvents) return "waiting";
    const stageEvs = eventsByStage[stage.id] || [];
    const states = stage.nodes.map((n) => nodeStates[n] || "waiting");
    if (stageEvs.some((e) => e.status === "failed") || states.includes("failed")) return "failed";
    if (states.includes("working") || states.includes("thinking")) return "working";
    if (finished || (stageEvs.length > 0 && stageEvs.every((e) => e.status !== "working"))) return "done";
    if (stageEvs.length > 0) return "working";
    return "waiting";
  };

  const hasFailure = PIPELINE_STAGES.some((st) => stageState(st) === "failed");
  const activeIdx = !hasEvents
    ? -1
    : finished
      ? PIPELINE_STAGES.length - 1
      : Math.max(0, PIPELINE_STAGES.findIndex((s) => stageState(s) === "working"));
  const railFillPct =
    activeIdx < 0 ? 0 : Math.min(100, ((activeIdx + (finished ? 0.5 : 0.15)) / PIPELINE_STAGES.length) * 100);
  const carriageX = activeIdx < 0 ? 95 : 100 + activeIdx * 200;
  const selectedStage = PIPELINE_STAGES.find((s) => s.id === selectedStageId) || null;

  return (
    <div
      className="p-5 sm:p-6 rounded-3xl border glass space-y-5"
      style={{ borderColor: "var(--border-default)" }}
    >
      {/* Header + inline playback controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="font-bold text-sm sm:text-base" style={{ color: "var(--text-primary)" }}>
            Investigation Line
          </h2>
          <span
            className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md border"
            style={{
              background: "var(--bg-base)",
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            {!hasEvents
              ? "Idle"
              : finished
                ? hasFailure
                  ? "Stopped with error"
                  : "Complete"
                : `Gate: ${PIPELINE_STAGES[activeIdx].label}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!hasEvents}
            onClick={onTogglePause}
            className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ai-btn-press disabled:opacity-40"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            {paused ? <Play size={12} /> : <Pause size={12} />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            type="button"
            disabled={!hasEvents}
            onClick={onReplay}
            className="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ai-btn-press disabled:opacity-40"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <RotateCcw size={12} /> Replay
          </button>
          <div
            className="inline-flex rounded-lg border p-0.5"
            style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
          >
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onSpeedChange?.(sp)}
                className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold transition-colors"
                style={
                  speed === sp
                    ? { background: "var(--brand-primary)", color: "#fff" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop conveyor rail with solid short gates + gliding case folder */}
      <div className="hidden md:block">
        <svg
          viewBox="0 0 1000 112"
          className="w-full h-auto"
          role="img"
          aria-label={hasEvents ? `Stage ${PIPELINE_STAGES[activeIdx].label}` : "Pipeline idle"}
        >
          {/* Recessed conveyor rail */}
          <rect x="28" y="68" width="944" height="16" rx="8" fill="var(--bg-base)" stroke="var(--border-default)" />
          {/* Progressive fill bar behind folder */}
          <rect
            x="30"
            y="70"
            width={Math.max(0, (940 * railFillPct) / 100)}
            height="12"
            rx="6"
            fill={hasFailure ? "rgb(225, 29, 72)" : "var(--brand-primary)"}
            opacity="0.35"
            style={{ transition: reduced ? "none" : "width 0.55s ease-in-out" }}
          />
          <path
            className={hasEvents && !finished && !reduced ? "ai-flow" : ""}
            d="M44 76H956"
            stroke="var(--text-secondary)"
            strokeWidth="1.5"
            strokeDasharray="3 10"
            opacity="0.55"
          />

          {/* 5 shorter solid gates with opening doors */}
          {PIPELINE_STAGES.map((st, i) => {
            const s = stageState(st);
            const c = st.id === "guardrails" ? "var(--text-secondary)" : STATUS_COLOR[s];
            const cx = 100 + i * 200;
            const doorOpen = s === "working" || s === "done";
            return (
              <g
                key={st.id}
                transform={`translate(${cx} 0)`}
                className="cursor-pointer"
                onClick={() => setSelectedStageId(st.id === selectedStageId ? null : st.id)}
              >
                <rect
                  x="-42"
                  y="20"
                  width="84"
                  height="48"
                  rx="10"
                  fill="var(--bg-card)"
                  stroke={c}
                  strokeWidth={selectedStageId === st.id ? 3 : 2}
                  opacity={s === "waiting" ? 0.55 : 1}
                />
                {/* Sliding left/right gate doors */}
                <rect
                  x={doorOpen ? -38 : -20}
                  y="32"
                  width="18"
                  height="34"
                  rx="3"
                  fill="var(--bg-base)"
                  stroke={c}
                  strokeWidth="1"
                  opacity={s === "waiting" ? 0.45 : 0.75}
                  style={{ transition: reduced ? "none" : "x 0.45s ease-in-out" }}
                />
                <rect
                  x={doorOpen ? 20 : 2}
                  y="32"
                  width="18"
                  height="34"
                  rx="3"
                  fill="var(--bg-base)"
                  stroke={c}
                  strokeWidth="1"
                  opacity={s === "waiting" ? 0.45 : 0.75}
                  style={{ transition: reduced ? "none" : "x 0.45s ease-in-out" }}
                />
                {/* Status lamp */}
                <circle
                  cy="20"
                  r="6"
                  fill={c}
                  className={
                    s === "working" && !reduced
                      ? "ai-on"
                      : !hasEvents && !reduced && st.id !== "guardrails"
                        ? "animate-pulse"
                        : ""
                  }
                />
                {/* Stamp check when gate passes */}
                {s === "done" && (
                  <g transform="translate(30 28)">
                    <circle r="8" fill="var(--brand-primary)" />
                    <path d="M-3.5 0L-1 2.5L3.5 -2.5" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                  </g>
                )}
                <text y="102" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--text-primary)">
                  {st.label}
                </text>
              </g>
            );
          })}

          {/* Gliding case folder */}
          {hasEvents && (
            <g
              style={{
                transform: `translate(${carriageX}px, 56px)`,
                transition: reduced ? "none" : "transform 0.55s ease-in-out",
              }}
            >
              <path
                d="M-20 -12H-6L-2 -7H20V16H-20Z"
                fill="var(--bg-card)"
                stroke={hasFailure ? "rgb(225, 29, 72)" : STATUS_COLOR[stageState(PIPELINE_STAGES[activeIdx])]}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M-11 2H11M-11 8H5"
                stroke={hasFailure ? "rgb(225, 29, 72)" : STATUS_COLOR[stageState(PIPELINE_STAGES[activeIdx])]}
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}
        </svg>
      </div>

      {/* 5 Clickable Gate Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-stretch">
        {PIPELINE_STAGES.map((st) => {
          const s = stageState(st);
          const stageEvs = eventsByStage[st.id] || [];
          const totalMs = stageEvs.reduce((sum, e) => sum + (Number(e.duration_ms) || 0), 0);
          const toolCount = stageEvs.filter((e) => e.tool).length;
          const isPhase5 = st.id === "guardrails";
          const color = isPhase5 ? "var(--text-secondary)" : STATUS_COLOR[s];
          const isSelected = selectedStageId === st.id;

          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedStageId(isSelected ? null : st.id)}
              className={`text-left p-3.5 rounded-2xl border h-full flex flex-col gap-2.5 ai-btn-press ai-smooth ${
                isSelected ? "ring-2 ring-emerald-500/40" : ""
              }`}
              style={{
                background: "var(--bg-base)",
                borderColor: isSelected
                  ? "var(--brand-primary)"
                  : s === "working"
                    ? "rgb(217, 119, 6)"
                    : s === "failed"
                      ? "rgb(225, 29, 72)"
                      : s === "done"
                        ? "var(--brand-primary)"
                        : "var(--border-default)",
                boxShadow: "0 6px 16px -14px rgba(15, 23, 42, 0.35), inset 0 1px 0 rgba(255,255,255,0.2)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <GateIcon stageId={st.id} state={s} color={color} reduced={reduced} />
                <span
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border"
                  style={{ borderColor: "var(--border-default)", color }}
                >
                  {isPhase5 ? "Phase 5" : s}
                </span>
              </div>

              <div>
                <p className="font-bold text-xs" style={{ color: "var(--text-primary)" }}>{st.label}</p>
                <div className="flex items-center gap-2.5 mt-1 text-[10px] font-mono" style={{ color: "var(--text-secondary)" }}>
                  <span className="inline-flex items-center gap-0.5"><Clock size={10} /> {totalMs}ms</span>
                  <span className="inline-flex items-center gap-0.5"><Wrench size={10} /> {toolCount}</span>
                </div>
              </div>

              <div className="space-y-1 flex-1 pt-1 border-t" style={{ borderColor: "var(--border-default)" }}>
                {st.checks.map((c) => {
                  const unbuilt = c.includes("(P5)");
                  const ticked = !unbuilt && s === "done";
                  return (
                    <p
                      key={c}
                      className="flex items-start gap-1.5 text-[11px]"
                      style={{ color: ticked ? "var(--text-primary)" : "var(--text-secondary)" }}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border"
                        style={{
                          borderColor: ticked ? "var(--brand-primary)" : "var(--border-default)",
                          background: ticked ? "var(--brand-primary)" : "transparent",
                          color: "#fff",
                        }}
                      >
                        {ticked && <Check size={9} strokeWidth={3} />}
                      </span>
                      <span className="leading-tight">{c}</span>
                    </p>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {/* Final Ready for review stamp */}
      <AnimatePresence>
        {finished && !hasFailure && (
          <motion.div
            initial={reduced ? { opacity: 1 } : { scale: 1.5, opacity: 0, rotate: -10 }}
            animate={{ scale: 1, opacity: 1, rotate: -2 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border-2 font-black text-xs uppercase tracking-[0.16em]"
            style={{ borderColor: "var(--brand-primary)", color: "var(--brand-primary)" }}
          >
            <Stamp size={14} /> Ready for review
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable real event detail drawer */}
      <AnimatePresence>
        {selectedStage && (
          <GateDetailDrawer
            stage={selectedStage}
            state={stageState(selectedStage)}
            events={eventsByStage[selectedStage.id] || []}
            onClose={() => setSelectedStageId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
