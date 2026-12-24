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

const ScoreTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      className="glass p-3 rounded-xl border shadow-xl"
      style={{ borderColor: "var(--border-default)" }}
    >
      <p
        className="text-[10px] font-bold uppercase tracking-wider mb-1.5"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </p>
      {payload.map((entry) => (
        <p
          key={entry.dataKey}
          className="text-xs font-mono font-bold"
          style={{ color: entry.color }}
        >
          {entry.name}: {entry.value}%
        </p>
      ))}
    </div>
  );
};

export default function EvalTrendChart({ runs }) {
  const data = [...runs].reverse().map((r) => ({
    v: r.version,
    accuracy: Math.round(r.accuracy * 100),
    relevance: Math.round(r.relevance * 100),
    consistency: Math.round(r.consistency * 100),
  }));

  return (
    <div
      className="p-6 rounded-3xl border glass flex flex-col"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div className="flex items-center justify-between mb-6">
        <h3
          className="font-bold flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          <Activity size={18} style={{ color: "var(--brand-primary)" }} />
          Scores by Version
        </h3>
        <span
          className="text-[10px] uppercase font-bold border px-2 py-1 rounded-md"
          style={{
            borderColor: "var(--border-default)",
            color: "var(--brand-primary)",
            background: "rgba(5, 150, 105, 0.1)",
          }}
        >
          {data.length} Run(s)
        </span>
      </div>
      <div className="w-full h-[220px]">
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="evalAccuracyFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--brand-primary)" stopOpacity={0.35} />
                <stop offset="95%" stopColor="var(--brand-primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-default)" opacity={0.5} />
            <XAxis dataKey="v" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--text-secondary)" }} dy={10} />
            <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "var(--text-secondary)" }} tickFormatter={(v) => `${v}%`} />
            <RechartsTooltip content={<ScoreTooltip />} />
            <Area type="monotone" dataKey="accuracy" name="Accuracy" stroke="var(--brand-primary)" strokeWidth={3} fill="url(#evalAccuracyFill)" />
            <Area type="monotone" dataKey="relevance" name="Relevance" stroke="rgb(59, 130, 246)" strokeWidth={2} fillOpacity={0} />
            <Area type="monotone" dataKey="consistency" name="Consistency" stroke="rgb(217, 119, 6)" strokeWidth={2} fillOpacity={0} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
