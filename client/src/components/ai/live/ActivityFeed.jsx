import Led from "../shared/Led";
import { NODE_META, normalizeNode } from "../shared/constants";

export default function ActivityFeed({ events, activePhase, finished }) {
  const reversed = [...events].reverse();

  return (
    <div
      className="p-6 rounded-3xl border glass overflow-y-auto"
      style={{ borderColor: "var(--border-default)", maxHeight: 460 }}
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="font-bold" style={{ color: "var(--text-primary)" }}>
          Activity Feed
        </h2>
        <span
          className="text-[10px] font-bold uppercase tracking-wider"
          style={{ color: "var(--text-secondary)" }}
        >
          Actions &amp; Real Backend Durations
        </span>
      </div>

      {reversed.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Start an investigation to stream real backend steps here.
        </p>
      ) : (
        <div className="space-y-2.5">
          {reversed.map((e, i) => {
            const isCurrent = i === 0 && !finished;
            const ledStatus =
              isCurrent && (activePhase === "packet" || activePhase === "working")
                ? "working"
                : e.status === "failed"
                  ? "failed"
                  : "done";
            const nodeLabel = NODE_META[normalizeNode(e.node)]?.label || e.node;
            return (
              <details
                key={`${e.run_id}-${e.seq}`}
                className="p-3.5 rounded-2xl border text-sm ai-smooth"
                style={{
                  background: "var(--bg-base)",
                  borderColor:
                    ledStatus === "working"
                      ? "rgb(217, 119, 6)"
                      : ledStatus === "failed"
                        ? "rgb(225, 29, 72)"
                        : "var(--border-default)",
                }}
              >
                <summary className="cursor-pointer flex items-center gap-2.5 font-medium" style={{ color: "var(--text-primary)" }}>
                  <Led status={ledStatus} />
                  <span className="flex-1">{e.action}</span>
                  {e.duration_ms != null && (
                    <span className="text-xs font-mono font-semibold" style={{ color: "var(--text-secondary)" }}>
                      {e.duration_ms}ms
                    </span>
                  )}
                </summary>
                <div
                  className="mt-2.5 pt-2.5 border-t text-xs space-y-1"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
                >
                  <div>
                    <span className="font-bold">Module:</span> {nodeLabel}
                    {e.tool ? ` · Tool: ${e.tool}` : ""}
                    {e.model_version ? ` · Model: ${e.model_version}` : ""}
                  </div>
                  {e.reason && <div><span className="font-bold">Reason:</span> {e.reason}</div>}
                  {e.evidence?.length > 0 && (
                    <div className="font-mono"><span className="font-sans font-bold">Evidence:</span> {e.evidence.join(", ")}</div>
                  )}
                  {e.data_ref && <div className="font-mono break-all"><span className="font-sans font-bold">Ref:</span> {e.data_ref}</div>}
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
