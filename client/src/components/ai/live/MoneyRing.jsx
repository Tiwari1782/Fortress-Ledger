export default function MoneyRing({ targetMasked, chainDetail }) {
  const nodes = chainDetail?.nodes || [];
  const hops = chainDetail?.hops || [];
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (nodes.length < 2 || hops.length < 1) {
    return (
      <div
        className="p-6 rounded-2xl border flex flex-col items-center justify-center text-center min-h-[210px]"
        style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
      >
        <p className="text-xs font-mono font-bold mb-1" style={{ color: "var(--text-primary)" }}>
          {targetMasked || "Target account"}
        </p>
        <p className="text-xs max-w-xs" style={{ color: "var(--text-secondary)" }}>
          No closed multi-hop ring attached to this stub run yet. Real Network Agent ring tracing arrives in Phase 4 / 6.
        </p>
      </div>
    );
  }

  const shown = nodes.slice(0, 4);
  const coords = [
    [58, 48],
    [262, 48],
    [262, 182],
    [58, 182],
  ];
  const edges = shown.slice(0, -1).map((n, i) => {
    const [x1, y1] = coords[i];
    const [x2, y2] = coords[(i + 1) % shown.length];
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 + (i % 2 === 0 ? -18 : 18);
    const hop = hops[i];
    return {
      d: `M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}`,
      mx,
      my: my + (i % 2 === 0 ? 0 : 12),
      amt: hop ? `$${Number(hop.amount || 0).toLocaleString()}` : "",
    };
  });

  return (
    <svg
      viewBox="0 0 320 230"
      className="w-full rounded-2xl border"
      style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
      role="img"
      aria-label="Account transfer flow ring"
    >
      <defs>
        <marker id="ai-ring-tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0L10 5L0 10Z" fill="#e11d48" />
        </marker>
      </defs>
      {edges.map((ed, i) => (
        <g key={`${ed.d}-${i}`}>
          <path d={ed.d} fill="none" stroke="#e11d48" strokeWidth="2.5" strokeLinecap="round" markerEnd="url(#ai-ring-tip)" />
          {!reduceMotion && (
            <circle r="5" fill="#d97706" stroke="var(--bg-card)" strokeWidth="2">
              <animateMotion dur="1.6s" begin={`${i * 0.4}s`} repeatCount="indefinite" path={ed.d} />
            </circle>
          )}
          <text x={ed.mx} y={ed.my} textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--text-primary)">
            {ed.amt}
          </text>
        </g>
      ))}
      {shown.map((n, i) => {
        const [x, y] = coords[i];
        return (
          <g key={`${n.account_id}-${i}`} transform={`translate(${x} ${y})`}>
            <rect x="-48" y="-20" width="96" height="40" rx="11" fill="var(--bg-card)" stroke={i === 0 ? "#e11d48" : "var(--border-default)"} strokeWidth="1.5" />
            <text y="-3" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--text-primary)" className="font-mono">
              {n.account_masked || n.account_no}
            </text>
            <text y="12" textAnchor="middle" fontSize="9" fill="var(--text-secondary)">
              {i === 0 ? "Source" : `Hop ${i}`}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
