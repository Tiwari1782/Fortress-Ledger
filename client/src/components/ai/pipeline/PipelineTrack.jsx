import Led from "../shared/Led";
import { PIPELINE_STAGES, STATUS_COLOR } from "../shared/constants";

export default function PipelineTrack({ nodeStates, hasEvents, finished }) {
  const stageState = (stage) => {
    if (!hasEvents) return "waiting";
    const states = stage.nodes.map((n) => nodeStates[n] || "waiting");
    if (states.includes("failed")) return "failed";
    if (states.includes("working") || states.includes("thinking")) return "working";
    if (finished || states.every((s) => s === "done")) return "done";
    if (states.some((s) => s === "done")) return "working";
    return "waiting";
  };

  const activeIdx = finished
    ? PIPELINE_STAGES.length - 1
    : Math.max(0, PIPELINE_STAGES.findIndex((s) => stageState(s) === "working"));
  const carriageX = 100 + activeIdx * 200;

  return (
    <div
      className="p-6 rounded-3xl border glass space-y-5"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold" style={{ color: "var(--text-primary)" }}>
          Investigation Line
        </h2>
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border"
          style={{
            background: "var(--bg-base)",
            borderColor: "var(--border-default)",
            color: "var(--text-secondary)",
          }}
        >
          {hasEvents ? `Stage: ${PIPELINE_STAGES[activeIdx].label}` : "Waiting for backend run"}
        </span>
      </div>

      {/* Compact gantry gates + smooth sliding case file */}
      <div className="hidden md:block">
        <svg viewBox="0 0 1000 132" className="w-full h-auto" role="img" aria-label={`Current stage: ${PIPELINE_STAGES[activeIdx].label}`}>
          <rect x="24" y="84" width="952" height="22" rx="11" fill="var(--bg-base)" stroke="var(--border-default)" />
          <path
            className={hasEvents && !finished ? "ai-flow" : ""}
            d="M42 95H958"
            stroke="var(--text-secondary)"
            strokeWidth="2"
            strokeDasharray="3 9"
            opacity="0.6"
          />
          {PIPELINE_STAGES.map((st, i) => {
            const s = stageState(st);
            const c = STATUS_COLOR[s];
            const cx = 100 + i * 200;
            return (
              <g key={st.id} transform={`translate(${cx} 0)`}>
                <path className="ai-smooth" d="M-46 84V34Q-46 16 0 16T46 34V84" fill="none" stroke={c} strokeWidth="5" opacity={s === "waiting" ? 0.3 : 1} />
                <circle cy="16" r="7" fill={c} className={`ai-smooth ${s === "working" ? "ai-on" : ""}`} />
                <text y="124" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text-primary)">
                  {st.label}
                </text>
              </g>
            );
          })}
          {hasEvents && (
            <g style={{ transform: `translate(${carriageX}px, 60px)`, transition: "transform 0.6s ease-in-out" }}>
              <rect
                className="ai-smooth"
                x="-24"
                y="-20"
                width="48"
                height="40"
                rx="8"
                fill="var(--bg-card)"
                stroke={STATUS_COLOR[stageState(PIPELINE_STAGES[activeIdx])]}
                strokeWidth="2.5"
              />
              <path
                className="ai-smooth"
                d="M-13 -7H13M-13 2H13M-13 11H3"
                stroke={STATUS_COLOR[stageState(PIPELINE_STAGES[activeIdx])]}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          )}
        </svg>
      </div>

      {/* Equal-height stage cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
        {PIPELINE_STAGES.map((st) => {
          const s = stageState(st);
          return (
            <div
              key={st.id}
              className="p-4 rounded-2xl border text-sm h-full flex flex-col ai-smooth"
              style={{
                background: "var(--bg-base)",
                borderColor:
                  s === "working"
                    ? "rgb(217, 119, 6)"
                    : s === "failed"
                      ? "rgb(225, 29, 72)"
                      : s === "done"
                        ? "var(--brand-primary)"
                        : "var(--border-default)",
              }}
            >
              <div className="flex items-center justify-between gap-1 mb-2.5">
                <p className="font-bold text-xs" style={{ color: "var(--text-primary)" }}>{st.label}</p>
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                  {st.phase}
                </span>
              </div>
              <div className="space-y-1.5 flex-1">
                {st.checks.map((c) => (
                  <p
                    key={c}
                    className="flex gap-2 text-xs ai-smooth"
                    style={{ color: s === "waiting" ? "var(--text-secondary)" : "var(--text-primary)" }}
                  >
                    <span className="mt-1"><Led status={s} /></span>
                    <span className="flex-1">{c}</span>
                  </p>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
