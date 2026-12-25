import { Bot, Check, Cpu, FileText, Globe, Link2, Shield, Wrench, X } from "lucide-react";
import { STATUS_COLOR } from "../shared/constants";

function toolIcon(tool, node) {
  const t = String(tool || "").toLowerCase();
  const n = String(node || "").toLowerCase();
  if (t.includes("list_tools") || n === "orchestrator") return Cpu;
  if (t.includes("policy") || t.includes("file")) return FileText;
  if (t.includes("web") || t.includes("typology")) return Globe;
  if (t.includes("fallback") || t.includes("llm")) return Bot;
  if (t.includes("approval")) return Shield;
  if (t) return Wrench;
  return Link2;
}

export default function AuditRunChain({ steps = [], selectedId, litCount, verifying, onSelect }) {
  const maxMs = Math.max(1, ...steps.map((s) => Number(s.duration_ms) || 0));

  return (
    <div className="space-y-4">
      {/* Horizontal chain of blocks */}
      <div className="overflow-x-auto pb-2">
        <div className="flex items-center gap-1 min-w-max">
          {steps.map((st, idx) => {
            const Icon = toolIcon(st.tool, st.node);
            const isSel = st.id === selectedId;
            const failed = st.status === "failed";
            const isLit = !verifying || idx < litCount;
            const col = failed
              ? STATUS_COLOR.failed
              : isLit
                ? "var(--brand-primary)"
                : "var(--text-secondary)";
            return (
              <div key={st.id} className="flex items-center gap-1">
                {idx > 0 && (
                  <div
                    className="w-5 h-0.5 rounded-full transition-colors duration-200"
                    style={{ background: isLit ? col : "var(--border-default)" }}
                  />
                )}
                <button
                  type="button"
                  onClick={() => onSelect(st)}
                  className={`flex flex-col items-center gap-1 px-2.5 py-2 rounded-xl border transition-all ai-btn-press ${
                    isSel ? "ring-2 ring-emerald-500/40" : ""
                  }`}
                  style={{
                    background: isSel ? "var(--bg-card)" : "var(--bg-base)",
                    borderColor: isSel ? col : "var(--border-default)",
                  }}
                  title={`Block #${st.id}: ${st.action}`}
                >
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white transition-colors"
                    style={{ background: col }}
                  >
                    <Icon size={14} />
                  </span>
                  <span className="font-mono text-[10px] font-bold" style={{ color: "var(--text-primary)" }}>
                    #{st.id}
                  </span>
                  <span className="text-[9px] font-mono" style={{ color: "var(--text-secondary)" }}>
                    {st.duration_ms || 0}ms
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step duration timeline bars */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          Step duration timeline
        </p>
        {steps.map((st) => {
          const ms = Number(st.duration_ms) || 0;
          const pct = ms > 0 ? Math.max(4, Math.round((ms / maxMs) * 100)) : 2;
          const failed = st.status === "failed";
          const isSel = st.id === selectedId;
          const barCol = failed
            ? "rgb(225, 29, 72)"
            : ms >= 8000
              ? "rgb(217, 119, 6)"
              : "var(--brand-primary)";
          return (
            <button
              key={`bar-${st.id}`}
              type="button"
              onClick={() => onSelect(st)}
              className={`w-full flex items-center gap-2 text-left rounded-lg px-2 py-1 transition-colors ${
                isSel ? "bg-emerald-500/10" : "hover:bg-slate-500/5"
              }`}
            >
              <span className="w-12 font-mono text-[10px] font-bold shrink-0" style={{ color: "var(--text-secondary)" }}>
                #{st.id}
              </span>
              <span className="w-36 sm:w-44 truncate text-[11px] shrink-0" style={{ color: "var(--text-primary)" }}>
                {st.tool || st.action}
              </span>
              <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--bg-base)" }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, background: barCol }}
                />
              </div>
              <span className="w-14 text-right font-mono text-[10px] shrink-0" style={{ color: "var(--text-secondary)" }}>
                {ms}ms
              </span>
              {failed ? (
                <X size={12} className="text-rose-500 shrink-0" />
              ) : (
                <Check size={12} style={{ color: "var(--brand-primary)" }} className="shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
