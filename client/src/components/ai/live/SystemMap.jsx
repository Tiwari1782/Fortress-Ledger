import { useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { NODE_META, STATUS_COLOR, WIRES, normalizeNode } from "../shared/constants";
import { AI_TIMINGS, prefersReducedMotion, scaleMs } from "../shared/timings";
import AgentArt from "./AgentArt";

const STATUS_BADGE = {
  waiting: { label: "Waiting / Not built", Icon: Clock },
  thinking: { label: "Running", Icon: Loader2 },
  working: { label: "Running", Icon: Loader2 },
  done: { label: "Done", Icon: CheckCircle2 },
  failed: { label: "Failed", Icon: AlertCircle },
};

const MOBILE_GROUPS = [
  ["Entry", ["ui", "gate", "guard"]],
  ["Orchestrator", ["orch"]],
  ["Agents", ["txn", "net", "pol", "rep"]],
  ["MCP Tools (Phase 4)", ["ledger", "files", "web", "api"]],
  ["Data & Audit", ["db", "audit", "evals"]],
];

export default function SystemMap({ events, nodeStates, activeEvent, activePhase, speed = 1 }) {
  const [pick, setPick] = useState("orch");
  const reduced = prefersReducedMotion();
  const activeNode = activeEvent ? normalizeNode(activeEvent.node) : null;
  const activeVia = activeEvent?.tool ? normalizeNode(activeEvent.tool) : null;
  const packetSec = (scaleMs(AI_TIMINGS.PACKET_TRAVEL_MS, speed) / 1000).toFixed(2);

  const getStatus = (id) => nodeStates[id] || "waiting";
  const hasActiveStep =
    Boolean(activeEvent) && (activePhase === "packet" || activePhase === "working");
  const isFocusedNode = (id) =>
    id === activeNode ||
    id === activeVia ||
    id === "orch" ||
    (id === "db" && activeVia === "ledger");

  const renderNode = ({ id, x, y, w, h, art }) => {
    const st = getStatus(id);
    const meta = NODE_META[id] || { label: id, sub: "" };
    const isRunning = st === "working" || st === "thinking";
    const dimmed = hasActiveStep && !isFocusedNode(id) && !isRunning;
    const borderCol =
      pick === id
        ? "var(--brand-primary)"
        : st === "failed"
          ? STATUS_COLOR.failed
          : isRunning
            ? STATUS_COLOR.working
            : st === "done"
              ? "var(--brand-primary)"
              : "var(--border-default)";
    return (
      <g
        transform={`translate(${x} ${y})`}
        onClick={() => setPick(id)}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setPick(id))}
        tabIndex={0}
        role="button"
        aria-label={`${meta.label}: ${st}`}
        className="focus:outline-none ai-smooth"
        style={{ cursor: "pointer", opacity: dimmed ? 0.35 : 1 }}
      >
        {isRunning && (
          <rect
            className="ai-on ai-smooth"
            x={-w / 2 - 4}
            y={-h / 2 - 4}
            width={w + 8}
            height={h + 8}
            rx="18"
            fill="none"
            stroke={STATUS_COLOR.working}
            strokeWidth="2.5"
          />
        )}
        <rect x={-w / 2} y={-h / 2 + 2.5} width={w} height={h} rx="15" fill="var(--border-default)" opacity="0.45" />
        <rect
          className="ai-smooth"
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx="15"
          fill="var(--bg-card)"
          stroke={borderCol}
          strokeWidth={pick === id || isRunning || st === "failed" ? "2" : "1"}
        />
        <circle
          className="ai-smooth"
          cx={w / 2 - 14}
          cy={-h / 2 + 14}
          r="4.5"
          fill={STATUS_COLOR[st]}
          opacity={st === "waiting" ? 0.5 : 1}
        />
        {art && (
          <g transform="translate(0 -14) scale(0.8)">
            <AgentArt id={id} state={st} />
          </g>
        )}
        <text y={art ? 24 : -2} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text-primary)">
          {meta.label}
        </text>
        <text y={art ? 39 : 14} textAnchor="middle" fontSize="10.5" fill="var(--text-secondary)">
          {meta.sub}
        </text>
      </g>
    );
  };

  const pickedEvent = [...events]
    .reverse()
    .find((e) => normalizeNode(e.node) === pick || (e.tool && normalizeNode(e.tool) === pick));
  const pickedStatus = getStatus(pick);
  const PickedIcon = STATUS_BADGE[pickedStatus]?.Icon || Clock;

  return (
    <div className="p-6 rounded-3xl border glass" style={{ borderColor: "var(--border-default)" }}>
      <div
        className="px-4 py-3 mb-4 rounded-xl border text-sm font-medium flex flex-wrap items-center justify-between gap-2 ai-smooth"
        style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
        aria-live="polite"
      >
        <span>
          {activeEvent
            ? activeEvent.action
            : "Press Investigate to watch real backend events flow through the system."}
        </span>
        {activeEvent?.demo && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
            Demo data
          </span>
        )}
      </div>

      {/* Desktop centered enlarged system map */}
      <div className="hidden md:flex justify-center">
        <svg
          viewBox="0 0 1000 568"
          className="w-full max-w-[1180px] h-auto"
          role="group"
          aria-label="Agent and MCP system map"
        >
          <rect x="36" y="394" width="928" height="90" rx="20" fill="var(--bg-base)" stroke="var(--border-default)" />
          <text x="500" y="476" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--text-secondary)">
            MCP runtime tool discovery (Coming in Phase 4)
          </text>

          {WIRES.map(([a, b, d]) => {
            const matchesCurrent =
              Boolean(activeEvent) &&
              (activePhase === "packet" || activePhase === "working") &&
              ((a === "orch" && b === activeNode) ||
                (a === activeNode && b === activeVia) ||
                (a === "ui" && activeNode === "gate") ||
                (b === activeNode && (b === "gate" || b === "guard")) ||
                (a === "guard" && activeNode === "orch") ||
                (b === "db" && activeVia === "ledger"));
            const wireDone = getStatus(a) === "done" && getStatus(b) === "done";
            const wireFailed = getStatus(b) === "failed";
            const wireColor = wireFailed
              ? STATUS_COLOR.failed
              : matchesCurrent
                ? STATUS_COLOR.working
                : wireDone
                  ? STATUS_COLOR.done
                  : "var(--border-default)";
            const wireOpacity = matchesCurrent
              ? 1
              : hasActiveStep
                ? 0.16
                : wireDone || wireFailed
                  ? 0.75
                  : 0.3;
            return (
              <g key={`${a}-${b}`} fill="none">
                <path className="ai-smooth" d={d} stroke={wireColor} strokeWidth={matchesCurrent ? "3.5" : "2.5"} strokeLinecap="round" opacity={wireOpacity} />
                {matchesCurrent && activePhase === "packet" && (
                  <>
                    <path className="ai-flow" d={d} stroke={STATUS_COLOR.working} strokeWidth="3.5" strokeLinecap="round" />
                    {!reduced && (
                      <circle r="5.5" fill={STATUS_COLOR.working}>
                        <animateMotion dur={`${packetSec}s`} repeatCount="1" fill="freeze" path={d} />
                      </circle>
                    )}
                  </>
                )}
              </g>
            );
          })}

          {renderNode({ id: "ui", x: 200, y: 48, w: 180, h: 56 })}
          {renderNode({ id: "gate", x: 500, y: 48, w: 190, h: 56 })}
          {renderNode({ id: "guard", x: 800, y: 48, w: 180, h: 56 })}

          <g
            transform="translate(500 180)"
            onClick={() => setPick("orch")}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setPick("orch"))}
            tabIndex={0}
            role="button"
            aria-label={`Orchestrator: ${getStatus("orch")}`}
            className="focus:outline-none"
            style={{ cursor: "pointer" }}
          >
            <circle cy="2.5" r="52" fill="var(--border-default)" opacity="0.45" />
            <circle
              className="ai-smooth"
              r="52"
              fill="var(--bg-card)"
              stroke={getStatus("orch") === "working" ? STATUS_COLOR.working : pick === "orch" || getStatus("orch") === "done" ? "var(--brand-primary)" : "var(--border-default)"}
              strokeWidth="2"
            />
            <g className={getStatus("orch") === "working" ? "ai-turn" : ""}>
              <circle
                className="ai-smooth"
                r="42"
                fill="none"
                stroke={STATUS_COLOR[getStatus("orch")]}
                strokeWidth="4.5"
                strokeDasharray="3 8.5"
                opacity={getStatus("orch") === "waiting" ? 0.45 : 1}
              />
            </g>
            <circle r="31" fill="var(--bg-base)" />
            <text y="4" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--text-primary)">
              Orchestrator
            </text>
          </g>

          {renderNode({ id: "txn", x: 140, y: 297, w: 196, h: 94, art: true })}
          {renderNode({ id: "net", x: 380, y: 297, w: 196, h: 94, art: true })}
          {renderNode({ id: "pol", x: 620, y: 297, w: 196, h: 94, art: true })}
          {renderNode({ id: "rep", x: 860, y: 297, w: 196, h: 94, art: true })}

          {renderNode({ id: "ledger", x: 140, y: 438, w: 180, h: 56 })}
          {renderNode({ id: "files", x: 380, y: 438, w: 180, h: 56 })}
          {renderNode({ id: "web", x: 620, y: 438, w: 180, h: 56 })}
          {renderNode({ id: "api", x: 860, y: 438, w: 180, h: 56 })}

          {renderNode({ id: "db", x: 260, y: 528, w: 204, h: 56 })}
          {renderNode({ id: "audit", x: 500, y: 528, w: 204, h: 56 })}
          {renderNode({ id: "evals", x: 740, y: 528, w: 204, h: 56 })}
        </svg>
      </div>

      {/* Mobile vertical readable map (zero horizontal scroll) */}
      <div className="md:hidden space-y-4">
        {MOBILE_GROUPS.map(([groupTitle, ids]) => (
          <div key={groupTitle} className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
              {groupTitle}
            </p>
            <div className="grid grid-cols-1 gap-2">
              {ids.map((id) => {
                const st = getStatus(id);
                const meta = NODE_META[id];
                const { label, Icon } = STATUS_BADGE[st] || STATUS_BADGE.waiting;
                const dimmed = hasActiveStep && !isFocusedNode(id) && st !== "working" && st !== "thinking";
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPick(id)}
                    className="p-3 rounded-2xl border flex items-center justify-between gap-2 text-left ai-smooth"
                    style={{
                      opacity: dimmed ? 0.35 : 1,
                      background: "var(--bg-base)",
                      borderColor: pick === id ? "var(--brand-primary)" : st === "working" ? STATUS_COLOR.working : st === "failed" ? STATUS_COLOR.failed : "var(--border-default)",
                    }}
                  >
                    <div>
                      <p className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>{meta.label}</p>
                      <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>{meta.sub}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: STATUS_COLOR[st] }}>
                      <Icon size={12} className={st === "working" ? "animate-spin" : ""} /> {label.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Legend + Inspector */}
      <div className="mt-4 flex flex-wrap items-center gap-4 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
        {[
          [STATUS_COLOR.waiting, Clock, "Waiting / Not built"],
          [STATUS_COLOR.working, Loader2, "Running"],
          [STATUS_COLOR.done, CheckCircle2, "Done"],
          [STATUS_COLOR.failed, AlertCircle, "Failed"],
        ].map(([col, Icon, text]) => (
          <span key={text} className="inline-flex items-center gap-1.5">
            <Icon size={12} style={{ color: col }} /> {text}
          </span>
        ))}
      </div>

      <p
        className="px-4 py-3 mt-3 rounded-xl border text-xs sm:text-sm flex flex-wrap items-center gap-2"
        style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
      >
        <PickedIcon size={14} style={{ color: STATUS_COLOR[pickedStatus] }} />
        <span className="font-bold">{NODE_META[pick]?.label || pick}</span>
        <span className="text-xs uppercase font-bold" style={{ color: STATUS_COLOR[pickedStatus] }}>
          ({pickedStatus})
        </span>
        <span style={{ color: "var(--text-secondary)" }}>
          {pickedEvent ? `${pickedEvent.action}${pickedEvent.reason ? ` — ${pickedEvent.reason}` : ""}` : "No activity yet."}
        </span>
      </p>
    </div>
  );
}
