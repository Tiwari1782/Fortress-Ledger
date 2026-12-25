import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TYPOLOGY_LABELS } from "../shared/constants";

export default function EvalConfusionAndBreakdown({ metrics, results = [] }) {
  const tp = metrics?.tp ?? 0;
  const fp = metrics?.fp ?? 0;
  const tn = metrics?.tn ?? 0;
  const fn = metrics?.fn ?? 0;

  const byType = Object.entries(
    results.reduce((acc, r) => {
      const k = r.typology || "OTHER";
      if (!acc[k]) acc[k] = { key: k, name: TYPOLOGY_LABELS[k] || k.replace(/_/g, " "), passed: 0, total: 0 };
      acc[k].total += 1;
      if (r.passed) acc[k].passed += 1;
      return acc;
    }, {})
  )
    .map(([, v]) => ({ ...v, pct: v.total > 0 ? Math.round((v.passed / v.total) * 100) : 0 }))
    .sort((a, b) => a.pct - b.pct);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Confusion Matrix */}
      <div
        className="p-5 rounded-3xl border glass space-y-3"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
          Confusion Matrix
        </h3>
        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              True Positive (Caught Fraud)
            </p>
            <p className="text-2xl font-extrabold font-mono text-emerald-700 dark:text-emerald-300 mt-1">{tp}</p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              False Positive (False Alarm)
            </p>
            <p className="text-2xl font-extrabold font-mono text-rose-700 dark:text-rose-300 mt-1">{fp}</p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              False Negative (Missed Fraud)
            </p>
            <p className="text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-300 mt-1">{fn}</p>
          </div>
          <div className="rounded-xl border p-3.5" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              True Negative (Clear Normal)
            </p>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--text-primary)" }}>{tn}</p>
          </div>
        </div>
      </div>

      {/* Score by Fraud Type */}
      <div
        className="p-5 rounded-3xl border glass flex flex-col"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h3 className="font-bold text-sm mb-3" style={{ color: "var(--text-primary)" }}>
          Pass Rate by Fraud Type
        </h3>
        <div className="flex-1 min-h-[190px]">
          {byType.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>No case breakdown available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={byType} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: "var(--text-secondary)" }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={118} tick={{ fontSize: 11, fill: "var(--text-primary)" }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v, _n, p) => [`${v}% (${p.payload.passed}/${p.payload.total})`, "Pass rate"]} />
                <Bar dataKey="pct" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                  {byType.map((row) => (
                    <Cell
                      key={row.key}
                      fill={row.pct >= 80 ? "var(--brand-primary)" : row.pct >= 50 ? "rgb(217, 119, 6)" : "rgb(225, 29, 72)"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}
