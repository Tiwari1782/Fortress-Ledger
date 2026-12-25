import { useState } from "react";
import { Activity } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { prefersReducedMotion } from "../shared/timings";

const SERIES = [
  { key: "passRate", label: "Pass rate", color: "var(--brand-primary)", dash: undefined, shape: "circle" },
  { key: "fraudCaught", label: "Fraud caught", color: "rgb(59, 130, 246)", dash: "6 4", shape: "square" },
  { key: "normalCleared", label: "Normal cleared", color: "rgb(217, 119, 6)", dash: "2 4", shape: "diamond" },
];

const ScoreTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const items = [
    {
      label: "Pass rate",
      color: "var(--brand-primary)",
      val: row.passRate,
      count: `${row.passed} of ${row.total}`,
    },
    {
      label: "Fraud caught",
      color: "rgb(59, 130, 246)",
      val: row.fraudCaught,
      count: row.fraudTotal > 0 ? `${row.fraudCount} of ${row.fraudTotal}` : null,
    },
    {
      label: "Normal cleared",
      color: "rgb(217, 119, 6)",
      val: row.normalCleared,
      count: row.normalTotal > 0 ? `${row.normalCount} of ${row.normalTotal}` : null,
    },
  ];
  return (
    <div
      className="glass p-3 rounded-xl border shadow-xl text-xs space-y-1"
      style={{ borderColor: "var(--border-default)" }}
    >
      <p className="text-[10px] font-bold uppercase tracking-wider pb-1 border-b" style={{ color: "var(--text-secondary)", borderColor: "var(--border-default)" }}>
        {label}
      </p>
      {items.map((it) => (
        <p key={it.label} className="font-mono font-bold flex items-center justify-between gap-4" style={{ color: it.val === null ? "var(--text-secondary)" : it.color }}>
          <span className="font-sans font-semibold">{it.label}</span>
          <span>{it.val === null || !it.count ? "Not measured" : `${it.val}% (${it.count})`}</span>
        </p>
      ))}
    </div>
  );
};

function renderMarker(shape, cx, cy, color, key, active, onClick) {
  if (cx == null || cy == null) return null;
  const sz = active ? 6 : 4;
  if (shape === "square") {
    return (
      <rect
        key={key}
        x={cx - sz}
        y={cy - sz}
        width={sz * 2}
        height={sz * 2}
        rx={1}
        fill={active ? "#ffffff" : color}
        stroke={color}
        strokeWidth={2}
        style={{ cursor: onClick ? "pointer" : "default" }}
        onClick={onClick}
      />
    );
  }
  if (shape === "diamond") {
    return (
      <polygon
        key={key}
        points={`${cx},${cy - sz - 1} ${cx + sz + 1},${cy} ${cx},${cy + sz + 1} ${cx - sz - 1},${cy}`}
        fill={active ? "#ffffff" : color}
        stroke={color}
        strokeWidth={2}
        style={{ cursor: onClick ? "pointer" : "default" }}
        onClick={onClick}
      />
    );
  }
  return (
    <circle
      key={key}
      cx={cx}
      cy={cy}
      r={sz}
      fill={active ? "#ffffff" : color}
      stroke={color}
      strokeWidth={active ? 3 : 2}
      style={{ cursor: onClick ? "pointer" : "default" }}
      onClick={onClick}
    />
  );
}

/**
 * Three real smooth lines calculated strictly from stored EvalResult rows:
 * - Green solid (+ soft fill): pass rate
 * - Blue dashed: fraud caught
 * - Orange dotted: normal accounts correctly cleared
 * Leaves gaps (`connectNulls={false}`) when a run cannot support a measure.
 */
export default function EvalTrendChart({ runs = [], selectedRunId = null, onSelectRun }) {
  const reduced = prefersReducedMotion();
  const [hidden, setHidden] = useState({});

  const toggle = (key) => setHidden((prev) => ({ ...prev, [key]: !prev[key] }));

  const data = [...runs]
    .reverse()
    .filter((r) => typeof r.accuracy === "number" && r.case_count > 0)
    .map((r) => ({
      id: r.id,
      v: r.version,
      passRate: Math.round(r.accuracy * 100),
      passed: r.passed_count,
      total: r.case_count,
      fraudCaught:
        typeof r.fraud_caught_rate === "number" ? Math.round(r.fraud_caught_rate * 100) : null,
      fraudCount: r.fraud_caught_count ?? 0,
      fraudTotal: r.fraud_total ?? 0,
      normalCleared:
        typeof r.normal_cleared_rate === "number" ? Math.round(r.normal_cleared_rate * 100) : null,
      normalCount: r.normal_cleared_count ?? 0,
      normalTotal: r.normal_total ?? 0,
    }));

  return (
    <div
      className="p-5 sm:p-6 rounded-3xl border glass flex flex-col gap-3"
      style={{
        borderColor: "var(--border-default)",
        boxShadow: "0 10px 24px -18px rgba(15, 23, 42, 0.25), inset 0 1px 0 rgba(255,255,255,0.2)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <Activity size={16} style={{ color: "var(--brand-primary)" }} />
          Scores by Version
        </h3>
        {/* Clickable legend to toggle each line */}
        <div className="flex flex-wrap items-center gap-2">
          {SERIES.map((s) => {
            const isHidden = Boolean(hidden[s.key]);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggle(s.key)}
                className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border transition-opacity ai-btn-press ${
                  isHidden ? "opacity-40 line-through" : "opacity-100"
                }`}
                style={{
                  background: "var(--bg-base)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="w-3 h-0.5 rounded-full" style={{ background: s.color }} />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {data.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          No comparable measured runs available yet.
        </p>
      ) : (
        <div className="w-full h-[230px]">
          <ResponsiveContainer width="100%" height={230}>
            <AreaChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="evalPassFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--brand-primary)" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="var(--brand-primary)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-default)" opacity={0.5} />
              <XAxis dataKey="v" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--text-secondary)" }} dy={8} />
              <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--text-secondary)" }} tickFormatter={(v) => `${v}%`} />
              <RechartsTooltip content={<ScoreTooltip />} />
              {SERIES.map((s) =>
                hidden[s.key] ? null : (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={s.color}
                    strokeWidth={s.key === "passRate" ? 3 : 2.25}
                    strokeDasharray={s.dash}
                    fill={s.key === "passRate" ? "url(#evalPassFill)" : "none"}
                    fillOpacity={s.key === "passRate" ? 1 : 0}
                    connectNulls={false}
                    isAnimationActive={!reduced}
                    dot={(props) =>
                      renderMarker(
                        s.shape,
                        props.cx,
                        props.cy,
                        s.color,
                        `${s.key}-${props.payload.id}`,
                        props.payload.id === selectedRunId,
                        onSelectRun ? () => onSelectRun(props.payload.id) : undefined
                      )
                    }
                  />
                )
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
