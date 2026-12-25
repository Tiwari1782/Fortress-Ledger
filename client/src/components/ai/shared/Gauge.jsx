export default function Gauge({ label, value, suffix = "%", warn = false, sub }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const stroke = warn ? "rgb(217, 119, 6)" : "var(--brand-primary)";

  return (
    <div
      className="p-4 rounded-3xl border glass text-center"
      style={{ borderColor: "var(--border-default)" }}
    >
      <svg
        viewBox="0 0 120 72"
        className="w-full max-w-[132px] mx-auto"
        role="img"
        aria-label={`${label} ${pct}${suffix}`}
      >
        <path
          d="M12 62A48 48 0 0 1 108 62"
          fill="none"
          stroke="var(--border-default)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M12 62A48 48 0 0 1 108 62"
          fill="none"
          stroke={stroke}
          strokeWidth="7"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray={`${pct} 100`}
        />
        <text
          x="60"
          y="60"
          textAnchor="middle"
          fontSize="19"
          fontWeight="800"
          fill="var(--text-primary)"
        >
          {pct}{suffix}
        </text>
      </svg>
      <p
        className="text-[10px] font-bold uppercase tracking-wider mt-2"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </p>
      {sub && (
        <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
          {sub}
        </p>
      )}
    </div>
  );
}
