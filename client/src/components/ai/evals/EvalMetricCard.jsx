import { useEffect, useState } from "react";
import { Info } from "lucide-react";

/**
 * Headline KPI card with icon, count-up animation, hover lift, delta, sparkline & tooltip.
 */
export default function EvalMetricCard({
  label,
  value,
  displayText,
  subText,
  delta = null,
  trend = [],
  tooltip = "",
  icon: Icon = null,
  accent = "var(--brand-primary)",
}) {
  const isMissing = value === null || value === undefined;
  const [shown, setShown] = useState(typeof value === "number" ? value : 0);

  useEffect(() => {
    if (typeof value !== "number") return undefined;
    const start = shown;
    const diff = value - start;
    if (Math.abs(diff) < 0.01) {
      setShown(value);
      return undefined;
    }
    const t0 = performance.now();
    const dur = 420;
    let raf = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - (1 - p) ** 3;
      setShown(start + diff * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const sparkPoints = (() => {
    if (!trend || trend.length < 2) return null;
    const min = Math.min(...trend);
    const max = Math.max(...trend);
    const span = max - min || 1;
    return trend
      .map((v, i) => {
        const x = (i / (trend.length - 1)) * 58;
        const y = 20 - ((v - min) / span) * 16;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  })();

  return (
    <div
      className="group relative p-4 rounded-2xl border glass flex flex-col justify-between gap-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-600/45"
      style={{
        borderColor: "var(--border-default)",
        boxShadow: "0 8px 20px -16px rgba(15, 23, 42, 0.28), inset 0 1px 0 rgba(255,255,255,0.22)",
      }}
      title={tooltip}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span
          className="text-[10px] font-bold uppercase tracking-wider truncate inline-flex items-center gap-1.5"
          style={{ color: "var(--text-secondary)" }}
        >
          {Icon && <Icon size={12} style={{ color: accent }} className="shrink-0" />}
          {label}
        </span>
        {tooltip && <Info size={11} className="opacity-50 shrink-0" style={{ color: "var(--text-secondary)" }} />}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p
            className={`font-extrabold font-mono leading-none ${isMissing ? "text-sm" : "text-2xl"}`}
            style={{ color: isMissing ? "var(--text-secondary)" : "var(--text-primary)" }}
          >
            {isMissing ? "Not measured" : displayText || `${Math.round(shown)}`}
          </p>
          {subText && (
            <p className="text-[10px] mt-1 truncate" style={{ color: "var(--text-secondary)" }}>
              {subText}
            </p>
          )}
        </div>

        {sparkPoints && (
          <svg width="58" height="24" className="shrink-0 opacity-85" aria-hidden="true">
            <polyline
              fill="none"
              stroke={accent}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparkPoints}
            />
          </svg>
        )}
      </div>

      {delta !== null && delta !== undefined && (
        <span
          className={`self-start text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
            delta > 0
              ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              : delta < 0
                ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                : "bg-slate-500/10 text-slate-500"
          }`}
        >
          {delta > 0 ? "+" : ""}
          {delta}% vs prev
        </span>
      )}
    </div>
  );
}
