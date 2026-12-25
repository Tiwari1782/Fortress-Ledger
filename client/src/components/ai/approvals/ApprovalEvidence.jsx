import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  GitBranch,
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
};

export default function ApprovalEvidence({ raised = [], checkedZero = [], neutral = [], loopPath = [] }) {
  return (
    <div className="space-y-4">
      {/* Signal tiles — ONLY risk-raising signals shown prominently */}
      {raised.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {raised.map((sig, idx) => {
            const Icon = ICON_MAP[sig.kind] || AlertTriangle;
            return (
              <div
                key={`${sig.kind}-${idx}`}
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 flex items-center gap-2.5"
                style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22)" }}
              >
                <span className="w-8 h-8 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Icon size={16} />
                </span>
                <div className="min-w-0">
                  <p className="text-xl font-extrabold font-mono leading-none text-rose-700 dark:text-rose-300">
                    {sig.value}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider mt-1 truncate text-rose-700/80 dark:text-rose-300/80">
                    {sig.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Real money-loop diagram (shown only when real loop_path exists) */}
      {loopPath.length >= 3 && (
        <div
          className="rounded-xl border px-3.5 py-3"
          style={{
            background: "var(--bg-base)",
            borderColor: "var(--border-default)",
            boxShadow: "inset 0 1px 2px rgba(15, 23, 42, 0.06)",
          }}
        >
          <p
            className="text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5"
            style={{ color: "var(--text-secondary)" }}
          >
            <Repeat size={11} className="text-rose-500" /> Verified money loop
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

      {/* Context (transactions, open chains) */}
      {neutral.length > 0 && (
        <div
          className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5"
          style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
        >
          <span
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            Context
          </span>
          {neutral.map((n, i) => {
            const Icon = ICON_MAP[n.kind] || Activity;
            return (
              <span key={`n-${n.kind}-${i}`} className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                <Icon size={12} className="opacity-70" />
                <span className="font-mono font-bold" style={{ color: "var(--text-primary)" }}>
                  {n.value}
                </span>{" "}
                {n.label.toLowerCase()}
              </span>
            );
          })}
        </div>
      )}

      {/* Checked, nothing found (zero-count risk checks only) */}
      {checkedZero.length > 0 && (
        <div
          className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center gap-1.5"
          style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
        >
          <span
            className="text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 mr-1"
            style={{ color: "var(--text-secondary)" }}
          >
            <CheckCircle2 size={11} style={{ color: "var(--brand-primary)" }} /> Checked, nothing found:
          </span>
          {checkedZero.map((sig, idx) => (
            <span
              key={`z-${sig.kind}-${idx}`}
              className="text-[11px] px-2 py-0.5 rounded-md border"
              style={{
                background: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-secondary)",
              }}
            >
              0 {sig.label.toLowerCase()}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
