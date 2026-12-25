import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  GitBranch,
  Info,
  MapPin,
  Repeat,
} from "lucide-react";

const ICON_MAP = {
  tx: Activity,
  fraud: AlertTriangle,
  travel: MapPin,
  structuring: Banknote,
  loop: Repeat,
  chains: GitBranch,
  info: Info,
};

export default function ApprovalEvidence({ chips = [], loopPath = [] }) {
  return (
    <div className="space-y-3">
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip, idx) => {
            const Icon = ICON_MAP[chip.kind] || Info;
            return (
              <span
                key={`${chip.kind}-${idx}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                  chip.raised
                    ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold"
                    : "text-slate-600 dark:text-slate-300"
                }`}
                style={
                  chip.raised
                    ? undefined
                    : { background: "var(--bg-base)", borderColor: "var(--border-default)" }
                }
              >
                <Icon size={12} className="shrink-0 opacity-85" />
                {chip.label}
              </span>
            );
          })}
        </div>
      )}

      {loopPath.length >= 3 && (
        <div
          className="rounded-xl border px-3 py-2.5"
          style={{
            background: "var(--bg-base)",
            borderColor: "var(--border-default)",
            boxShadow: "inset 0 1px 2px rgba(15, 23, 42, 0.05)",
          }}
        >
          <p
            className="text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5"
            style={{ color: "var(--text-secondary)" }}
          >
            <Repeat size={11} className="text-rose-500" /> Detected money loop
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {loopPath.map((node, i) => (
              <div key={`${node}-${i}`} className="flex items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold ${
                    i === 0 || i === loopPath.length - 1
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                      : ""
                  }`}
                  style={
                    i === 0 || i === loopPath.length - 1
                      ? undefined
                      : {
                          background: "var(--bg-card)",
                          borderColor: "var(--border-default)",
                          color: "var(--text-primary)",
                        }
                  }
                >
                  {node}
                </span>
                {i < loopPath.length - 1 && (
                  <ArrowRight size={11} style={{ color: "var(--text-secondary)" }} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
