export default function AgentArt({ id, state = "waiting" }) {
  const stroke =
    state === "working" || state === "thinking"
      ? "rgb(217, 119, 6)"
      : state === "done"
        ? "var(--brand-primary)"
        : state === "failed"
          ? "rgb(225, 29, 72)"
          : "var(--text-secondary)";
  const busy = state === "working" || state === "thinking";
  const anim = (cls) => (busy ? cls : "");

  if (id === "txn") {
    return (
      <g stroke={stroke} strokeWidth="2.5" fill="none" strokeLinecap="round" className="ai-smooth">
        <rect x="-30" y="-26" width="42" height="52" rx="5" />
        <path d="M-21 -13H3M-21 -2H3M-21 9H-6" />
        <g className={anim("ai-scan")}>
          <circle cx="8" cy="4" r="13" fill="var(--bg-card)" fillOpacity="0.8" />
          <path d="M18 14l10 10" />
        </g>
      </g>
    );
  }

  if (id === "net") {
    return (
      <g stroke={stroke} strokeWidth="2.5" fill="var(--bg-card)" className="ai-smooth">
        <path className={anim("ai-flow")} d="M-26 -18L24 -22L30 20L-20 22Z" fill="none" />
        {[[-26, -18], [24, -22], [30, 20], [-20, 22]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="7" />
        ))}
      </g>
    );
  }

  if (id === "pol") {
    return (
      <g stroke={stroke} strokeWidth="2.5" fill="none" strokeLinejoin="round" className="ai-smooth">
        <path d="M0 -18Q-16 -28 -32 -20V22Q-16 14 0 24Q16 14 32 22V-20Q16 -28 0 -18V24" />
        <path className={anim("ai-flip")} d="M0 -18Q12 -25 26 -20V14Q12 10 0 24Z" fill="var(--bg-card)" />
      </g>
    );
  }

  return (
    <g stroke={stroke} strokeWidth="2.5" fill="none" strokeLinecap="round" className="ai-smooth">
      <path d="M-22 -27H10L24 -13V27H-22Z" />
      <path className={anim("ai-write")} d="M-13 -10H8M-13 1H15M-13 12H15" />
    </g>
  );
}
