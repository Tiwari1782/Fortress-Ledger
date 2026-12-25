import { Clock, Wrench, X } from "lucide-react";
import { motion } from "framer-motion";
import { STATUS_COLOR } from "../shared/constants";

export default function GateDetailDrawer({ stage, state, events, onClose }) {
  if (!stage) return null;
  const totalMs = events.reduce((acc, e) => acc + (Number(e.duration_ms) || 0), 0);
  const isPhase5Only = stage.id === "guardrails";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.2 }}
      className="rounded-2xl border p-4 sm:p-5 space-y-3"
      style={{
        background: "var(--bg-base)",
        borderColor: "var(--border-default)",
        boxShadow: "inset 0 2px 6px rgba(15, 23, 42, 0.06)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="flex items-center gap-2.5">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ background: isPhase5Only ? "var(--text-secondary)" : STATUS_COLOR[state] }}
          />
          <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
            {stage.label}
          </h3>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border"
            style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
            {stage.phase}
          </span>
          {totalMs > 0 && (
            <span className="inline-flex items-center gap-1 font-mono text-[11px]" style={{ color: "var(--text-secondary)" }}>
              <Clock size={11} /> {totalMs}ms
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close gate details"
          className="p-1 rounded-lg hover:bg-slate-500/10"
          style={{ color: "var(--text-secondary)" }}
        >
          <X size={15} />
        </button>
      </div>

      {isPhase5Only ? (
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Citation checks and SQL figure verification are scheduled for <span className="font-bold">Phase 5 (RAG + Guardrails)</span>. No live guardrail events run here yet.
        </p>
      ) : events.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          No backend events recorded for this gate yet. Run an investigation to inspect real steps, tools, and timings.
        </p>
      ) : (
        <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
          {events.map((ev, idx) => (
            <div
              key={`${ev.seq}-${idx}`}
              className="rounded-xl border px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              style={{ background: "var(--bg-card)", borderColor: "var(--border-default)" }}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-500/10" style={{ color: "var(--text-secondary)" }}>
                    #{ev.seq}
                  </span>
                  <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                    {ev.action}
                  </span>
                  {ev.tool && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border"
                      style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                      <Wrench size={10} /> {ev.tool}
                    </span>
                  )}
                </div>
                {ev.reason && (
                  <p className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                    {ev.reason}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-[10px]" style={{ color: "var(--text-secondary)" }}>
                  {ev.duration_ms || 0}ms
                </span>
                <span
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                  style={{
                    background:
                      ev.status === "failed"
                        ? "rgba(225,29,72,0.12)"
                        : ev.status === "done"
                          ? "rgba(5,150,105,0.12)"
                          : "rgba(217,119,6,0.12)",
                    color: STATUS_COLOR[ev.status] || "var(--text-secondary)",
                  }}
                >
                  {ev.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
