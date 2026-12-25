import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

const MiniTooltip = ({ active, payload, labelFormatter, valueFormatter }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div
      className="px-2.5 py-1.5 rounded-lg border shadow-md text-[11px]"
      style={{
        background: "var(--bg-card)",
        borderColor: "var(--border-default)",
        color: "var(--text-primary)",
      }}
    >
      <p className="text-[10px] font-bold" style={{ color: "var(--text-secondary)" }}>
        {labelFormatter(row)}
      </p>
      <p className="font-mono font-bold">{valueFormatter(payload[0].value)}</p>
    </div>
  );
};

export default function AdminOverviewExtras({
  frozenCount,
  totalAccounts,
  amlSignals,
  pendingLoans,
  aiPendingCount,
  anchorStatus,
  flowData = [],
  onJump,
}) {
  const anchorOk = anchorStatus === "MATCH" || anchorStatus === "MATCH_BEHIND";
  const anchorBad = anchorStatus === "DRIFT";

  const total30dVol = flowData.reduce((sum, d) => sum + Number(d.volume || 0), 0);
  const total30dTx = flowData.reduce((sum, d) => sum + Number(d.tx_count || 0), 0);
  const avgTicket = total30dTx > 0 ? total30dVol / total30dTx : 0;
  const avgTicketSeries = flowData.map((d) => {
    const count = Number(d.tx_count || 0);
    const vol = Number(d.volume || 0);
    return {
      time: d.time,
      avg_ticket: count > 0 ? Math.round(vol / count) : 0,
    };
  });
  const recent14 = flowData.slice(-14).map((d) => ({
    time: d.time,
    tx_count: Number(d.tx_count || 0),
  }));
  const total14dTx = recent14.reduce((sum, d) => sum + d.tx_count, 0);
  const peak14 = recent14.reduce((max, d) => (d.tx_count > max ? d.tx_count : max), 0);
  const activePct = totalAccounts > 0 ? Math.round(((totalAccounts - frozenCount) / totalAccounts) * 100) : 100;

  const cards = [
    {
      label: "Frozen / Total Accounts",
      value: `${frozenCount} / ${totalAccounts}`,
      sub: `${activePct}% active`,
      Icon: Users,
      accent: frozenCount > 0 ? "rgb(225, 29, 72)" : "var(--brand-primary)",
      onClick: () => onJump("users"),
    },
    {
      label: "Open AML Signals",
      value: String(amlSignals),
      Icon: AlertTriangle,
      accent: amlSignals > 0 ? "rgb(217, 119, 6)" : "var(--brand-primary)",
      onClick: () => onJump("fraud"),
    },
    {
      label: "Pending Human Decisions",
      value: `${pendingLoans + aiPendingCount}`,
      sub: `${pendingLoans} loan · ${aiPendingCount} AI`,
      Icon: ClipboardCheck,
      accent: pendingLoans + aiPendingCount > 0 ? "rgb(217, 119, 6)" : "var(--brand-primary)",
      onClick: () => onJump("users"),
    },
    {
      label: "Audit Hash Anchor",
      value: anchorStatus || "CHECK",
      Icon: anchorOk ? CheckCircle2 : ShieldCheck,
      accent: anchorBad ? "rgb(225, 29, 72)" : anchorOk ? "var(--brand-primary)" : "var(--text-secondary)",
      onClick: () => onJump("audit"),
    },
  ];

  return (
    <div className="space-y-5 mb-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map(({ label, value, sub, Icon, accent, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="p-5 rounded-3xl border glass flex items-center gap-4 text-left hover:border-emerald-600/50 transition-all active:scale-[0.99]"
            style={{ borderColor: "var(--border-default)" }}
          >
            <span
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                color: accent,
              }}
            >
              <Icon size={20} />
            </span>
            <span className="min-w-0">
              <span
                className="block text-[10px] font-bold uppercase tracking-wider truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {label}
              </span>
              <span
                className="block text-xl font-extrabold font-mono leading-tight mt-0.5"
                style={{ color: "var(--text-primary)" }}
              >
                {value}
              </span>
              {sub && (
                <span className="block text-[10px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                  {sub}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>

      {/* 2 real-time visual KPI sparkline cards (distinct metrics from main charts) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div
          className="p-5 rounded-3xl border glass flex items-center gap-4"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="min-w-[140px]">
            <p className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
              <TrendingUp size={12} style={{ color: "#3b82f6" }} /> Avg Ticket Size
            </p>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--text-primary)" }}>
              ${avgTicket >= 1000 ? `${(avgTicket / 1000).toFixed(2)}k` : avgTicket.toFixed(0)}
            </p>
            <p className="text-[10px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
              30d mean per tx
            </p>
          </div>
          <div className="flex-1 h-[64px] min-w-0">
            <ResponsiveContainer width="100%" height={64}>
              <LineChart data={avgTicketSeries} margin={{ top: 6, right: 6, left: 6, bottom: 4 }}>
                <Tooltip
                  content={
                    <MiniTooltip
                      labelFormatter={(r) => r.time}
                      valueFormatter={(v) => `$${Number(v).toLocaleString()} avg`}
                    />
                  }
                />
                <Line
                  type="linear"
                  dataKey="avg_ticket"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 3.5, fill: "#3b82f6", strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div
          className="p-5 rounded-3xl border glass flex items-center gap-4"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="min-w-[140px]">
            <p className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
              <BarChart3 size={12} style={{ color: "var(--brand-primary)" }} /> 14d Tx Pulse
            </p>
            <p className="text-2xl font-extrabold font-mono mt-1" style={{ color: "var(--text-primary)" }}>
              {total14dTx.toLocaleString()}
            </p>
            <p className="text-[10px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
              Peak {peak14}/d · {total30dTx.toLocaleString()} in 30d
            </p>
          </div>
          <div className="flex-1 h-[64px] min-w-0">
            <ResponsiveContainer width="100%" height={64}>
              <BarChart data={recent14} margin={{ top: 6, right: 4, left: 4, bottom: 2 }} barCategoryGap="24%">
                <Tooltip
                  cursor={{ fill: "var(--border-default)", opacity: 0.35 }}
                  content={
                    <MiniTooltip
                      labelFormatter={(r) => r.time}
                      valueFormatter={(v) => `${Number(v).toLocaleString()} tx`}
                    />
                  }
                />
                <Bar dataKey="tx_count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {recent14.map((entry, idx) => (
                    <Cell
                      key={`pulse-${idx}`}
                      fill={entry.tx_count === peak14 && peak14 > 0 ? "#d97706" : "var(--brand-primary)"}
                      fillOpacity={entry.tx_count === peak14 ? 0.95 : 0.72}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
