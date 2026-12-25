import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  MapPin,
  Repeat,
  ShieldCheck,
  UserX,
  XCircle,
  Zap,
} from "lucide-react";
import { TYPOLOGY_LABELS } from "../shared/constants";

const TYPE_ICONS = {
  LAUNDERING_RING: Repeat,
  STRUCTURING: Banknote,
  RAPID_TRANSFERS: Zap,
  IMPOSSIBLE_TRAVEL: MapPin,
  MULE_ACCOUNT: UserX,
  NORMAL_CONTROL: ShieldCheck,
};

function caseTier(c) {
  const act = String(c.actual_risk || "").toUpperCase();
  const exp = String(c.expected_risk || "").toUpperCase();
  const reason = String(c.reason || "").toLowerCase();
  if (act === "INCOMPLETE" || act === "ERROR" || reason.includes("cause=timeout") || reason.includes("cause=rate_limit")) {
    return "incomplete";
  }
  if (act === exp) return "exact";
  if (exp === "HIGH" && act === "MEDIUM") return "partial";
  return "wrong";
}

function MiniRing({ pct, color }) {
  const r = 13;
  const circ = 2 * Math.PI * r;
  const len = (Math.max(0, Math.min(100, pct)) / 100) * circ;
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" className="-rotate-90 shrink-0" aria-hidden="true">
      <circle cx="17" cy="17" r={r} fill="none" stroke="var(--border-default)" strokeWidth="3.5" opacity="0.4" />
      <circle
        cx="17"
        cy="17"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="3.5"
        strokeDasharray={`${len} ${circ - len}`}
        strokeLinecap="round"
        className="transition-all duration-500"
      />
    </svg>
  );
}

export default function EvalConfusionAndBreakdown({ metrics, results = [] }) {
  const tp = metrics?.tp ?? 0;
  const fp = metrics?.fp ?? 0;
  const tn = metrics?.tn ?? 0;
  const fn = metrics?.fn ?? 0;
  const fraudTotal = Math.max(1, tp + fn);
  const normalTotal = Math.max(1, tn + fp);

  const tiles = Object.entries(
    results.reduce((acc, r) => {
      const k = r.typology || "OTHER";
      if (!acc[k]) {
        acc[k] = {
          key: k,
          name: TYPOLOGY_LABELS[k] || k.replace(/_/g, " "),
          exact: 0,
          partial: 0,
          wrong: 0,
          passed: 0,
          total: 0,
          latencySum: 0,
        };
      }
      const tier = caseTier(r);
      acc[k].total += 1;
      acc[k].latencySum += Number(r.latency_ms) || 0;
      if (tier === "exact") acc[k].exact += 1;
      else if (tier === "partial") acc[k].partial += 1;
      else acc[k].wrong += 1;
      if (r.passed) acc[k].passed += 1;
      return acc;
    }, {})
  ).map(([, v]) => ({
    ...v,
    avgSec: v.total > 0 ? (v.latencySum / v.total / 1000).toFixed(1) : "0.0",
    pct: v.total > 0 ? Math.round((v.passed / v.total) * 100) : 0,
    tier: v.wrong > 0 ? "wrong" : v.partial > 0 ? "partial" : "exact",
  }));

  const fpCalm = fp === 0;
  const fnCalm = fn === 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Proper 2x2 Confusion Matrix with Actual / Predicted axes */}
      <div
        className="p-5 rounded-3xl border glass space-y-3"
        style={{
          borderColor: "var(--border-default)",
          boxShadow: "0 10px 24px -18px rgba(15, 23, 42, 0.25), inset 0 1px 0 rgba(255,255,255,0.22)",
        }}
      >
        <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
          Confusion Matrix
        </h3>
        <div className="space-y-2">
          <div className="grid grid-cols-[72px_1fr_1fr] gap-2 items-center text-[10px] font-bold uppercase tracking-wider text-center" style={{ color: "var(--text-secondary)" }}>
            <span />
            <span>Predicted Fraud</span>
            <span>Predicted Normal</span>
          </div>

          {/* Row 1: Actual Fraud */}
          <div className="grid grid-cols-[72px_1fr_1fr] gap-2 items-stretch">
            <div className="flex items-center justify-end pr-1 text-[10px] font-bold uppercase tracking-wider text-right" style={{ color: "var(--text-secondary)" }}>
              Actual Fraud
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex flex-col items-center justify-center gap-1" style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2)" }}>
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
              <p className="text-xl font-extrabold font-mono text-emerald-700 dark:text-emerald-300 leading-none">{tp}</p>
              <p className="text-[10px] font-mono text-emerald-700/80 dark:text-emerald-300/80">
                {Math.round((tp / fraudTotal) * 100)}% ({tp}/{fraudTotal})
              </p>
            </div>
            <div
              className={`rounded-xl border p-3 flex flex-col items-center justify-center gap-1 ${
                fnCalm ? "" : "border-amber-500/40 bg-amber-500/10"
              }`}
              style={fnCalm ? { background: "var(--bg-base)", borderColor: "var(--border-default)" } : undefined}
            >
              <AlertTriangle size={14} className={fnCalm ? "opacity-45" : "text-amber-600 dark:text-amber-400"} style={fnCalm ? { color: "var(--text-secondary)" } : undefined} />
              <p className={`text-xl font-extrabold font-mono leading-none ${fnCalm ? "" : "text-amber-700 dark:text-amber-300"}`} style={fnCalm ? { color: "var(--text-secondary)" } : undefined}>{fn}</p>
              <p className="text-[10px] font-mono" style={{ color: "var(--text-secondary)" }}>
                {Math.round((fn / fraudTotal) * 100)}% ({fn}/{fraudTotal})
              </p>
            </div>
          </div>

          {/* Row 2: Actual Normal */}
          <div className="grid grid-cols-[72px_1fr_1fr] gap-2 items-stretch">
            <div className="flex items-center justify-end pr-1 text-[10px] font-bold uppercase tracking-wider text-right" style={{ color: "var(--text-secondary)" }}>
              Actual Normal
            </div>
            <div
              className={`rounded-xl border p-3 flex flex-col items-center justify-center gap-1 ${
                fpCalm ? "" : "border-rose-500/40 bg-rose-500/10"
              }`}
              style={fpCalm ? { background: "var(--bg-base)", borderColor: "var(--border-default)" } : undefined}
            >
              <XCircle size={14} className={fpCalm ? "opacity-45" : "text-rose-600 dark:text-rose-400"} style={fpCalm ? { color: "var(--text-secondary)" } : undefined} />
              <p className={`text-xl font-extrabold font-mono leading-none ${fpCalm ? "" : "text-rose-700 dark:text-rose-300"}`} style={fpCalm ? { color: "var(--text-secondary)" } : undefined}>{fp}</p>
              <p className="text-[10px] font-mono" style={{ color: "var(--text-secondary)" }}>
                {Math.round((fp / normalTotal) * 100)}% ({fp}/{normalTotal})
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3 flex flex-col items-center justify-center gap-1" style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2)" }}>
              <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
              <p className="text-xl font-extrabold font-mono text-emerald-700 dark:text-emerald-300 leading-none">{tn}</p>
              <p className="text-[10px] font-mono text-emerald-700/80 dark:text-emerald-300/80">
                {Math.round((tn / normalTotal) * 100)}% ({tn}/{normalTotal})
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Results by Type tiles with icon badges + progress ring */}
      <div
        className="p-5 rounded-3xl border glass flex flex-col gap-3"
        style={{
          borderColor: "var(--border-default)",
          boxShadow: "0 10px 24px -18px rgba(15, 23, 42, 0.25), inset 0 1px 0 rgba(255,255,255,0.22)",
        }}
      >
        <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
          Results by Type
        </h3>
        {tiles.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>No breakdown available.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 flex-1">
            {tiles.map((t) => {
              const Icon = TYPE_ICONS[t.key] || ShieldCheck;
              const ringColor =
                t.tier === "wrong"
                  ? "rgb(225, 29, 72)"
                  : t.tier === "partial"
                    ? "rgb(217, 119, 6)"
                    : "var(--brand-primary)";
              const borderCls =
                t.tier === "wrong"
                  ? "border-rose-500/35 bg-rose-500/10"
                  : t.tier === "partial"
                    ? "border-amber-500/40 bg-amber-500/10"
                    : "border-emerald-500/30 bg-emerald-500/8";
              const badgeCls =
                t.tier === "wrong"
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : t.tier === "partial"
                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
              return (
                <div
                  key={t.key}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition-transform duration-200 hover:-translate-y-0.5 ${borderCls}`}
                  style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.22)" }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${badgeCls}`}>
                      <Icon size={14} />
                    </span>
                    <MiniRing pct={t.pct} color={ringColor} />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold leading-tight truncate" style={{ color: "var(--text-primary)" }}>
                      {t.name}
                    </p>
                    <div className="flex items-center justify-between gap-1 mt-1 text-[10px] font-mono">
                      <span className="font-bold" style={{ color: ringColor }}>
                        {t.passed} of {t.total}
                      </span>
                      <span className="inline-flex items-center gap-0.5" style={{ color: "var(--text-secondary)" }}>
                        <Clock size={10} /> {t.avgSec}s
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
