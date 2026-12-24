import { useEffect, useState } from "react";
import { Check, RefreshCw, Shield, X } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import { NODE_META, STATUS_COLOR, normalizeNode } from "../shared/constants";
import { AI_TIMINGS, prefersReducedMotion, scaleMs } from "../shared/timings";
import { EmptyWell } from "../shared/StateViews";

export default function AuditChainView({ audit, speed = 1, onRefresh }) {
  const entries = audit?.entries || [];
  const anchor = audit?.anchor || {};
  const [pick, setPick] = useState(0);
  const [verifying, setVerifying] = useState(false);
  const [verifySummary, setVerifySummary] = useState(null);
  const [checkedCount, setCheckedCount] = useState(0);
  const [anchoring, setAnchoring] = useState(false);

  useEffect(() => {
    if (!verifySummary || checkedCount >= entries.length) return undefined;
    const delay = prefersReducedMotion() ? 0 : scaleMs(AI_TIMINGS.AUDIT_VERIFY_STEP_MS, speed);
    const t = setTimeout(() => setCheckedCount((c) => c + 1), delay);
    return () => clearTimeout(t);
  }, [verifySummary, checkedCount, entries.length, speed]);

  const verifyChain = async () => {
    setVerifying(true);
    setCheckedCount(0);
    try {
      const res = await api.get("/admin/audit-chain-verify");
      setVerifySummary(res.data);
      const st = res.data?.summary?.chain_status;
      if (st === "INTACT") toast.success("Audit chain & anchor verified intact.");
      else toast.error(`Audit chain status: ${st}`);
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Verification failed");
    } finally {
      setVerifying(false);
    }
  };

  const saveAnchor = async () => {
    setAnchoring(true);
    try {
      await api.post("/admin/ai/audit/anchor");
      toast.success("External anchor file updated outside DB.");
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Anchor update failed");
    } finally {
      setAnchoring(false);
    }
  };

  if (entries.length === 0) {
    return (
      <EmptyWell
        title="No AI audit blocks recorded yet"
        description="Start an investigation run in the Live tab and every step will be sealed into the append-only SHA-256 chain."
      />
    );
  }

  const idx = Math.min(pick, entries.length - 1);
  const active = entries[idx];
  const anchorBad = anchor.status === "DRIFT" || verifySummary?.summary?.chain_status === "COMPROMISED";
  const anchorOk = anchor.status === "MATCH" || anchor.status === "MATCH_BEHIND";
  const accentCol = anchorBad ? "rgb(225, 29, 72)" : anchorOk ? "var(--brand-primary)" : "var(--border-default)";

  return (
    <div className="space-y-6">
      <div
        className="p-6 rounded-3xl border glass flex flex-wrap items-center gap-4"
        style={{ borderColor: "var(--border-default)", borderLeftWidth: "4px", borderLeftColor: accentCol }}
      >
        <Shield size={26} style={{ color: anchorBad ? "rgb(225, 29, 72)" : "var(--brand-primary)" }} />
        <div className="flex-1 min-w-[200px]">
          <p className="font-bold text-sm" style={{ color: "var(--text-primary)" }} aria-live="polite">
            External Anchor: {anchor.status || "MISSING"}
            {verifySummary?.summary
              ? ` · Chain: ${verifySummary.summary.chain_status} (${verifySummary.summary.valid}/${verifySummary.summary.total_checked})`
              : ""}
          </p>
          <p className="font-mono text-xs break-all mt-0.5" style={{ color: "var(--text-secondary)" }}>
            DB tip: {anchor.db_hash ? `${anchor.db_hash.slice(0, 16)}…` : "none"} · File:{" "}
            {anchor.file_hash ? `${anchor.file_hash.slice(0, 16)}…` : "missing"}
          </p>
        </div>
        <button
          type="button"
          onClick={verifyChain}
          disabled={verifying}
          className="px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-lg flex items-center gap-1.5 hover:opacity-90 ai-btn-press disabled:opacity-50"
          style={{ background: "var(--brand-primary)" }}
        >
          <RefreshCw size={14} className={verifying ? "animate-spin" : ""} /> Verify Chain
        </button>
        <button
          type="button"
          onClick={saveAnchor}
          disabled={anchoring}
          className="px-4 py-2.5 rounded-xl border text-xs font-bold ai-btn-press disabled:opacity-50"
          style={{
            background: "var(--bg-card)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        >
          {anchoring ? "Saving…" : "Save Anchor Tip"}
        </button>
      </div>

      <div className="grid lg:grid-cols-5 gap-6">
        <div
          className="p-6 rounded-3xl border glass lg:col-span-3 overflow-y-auto"
          style={{ borderColor: "var(--border-default)", maxHeight: 540 }}
        >
          {entries.map((x, k) => {
            const who = NODE_META[normalizeNode(x.node)]?.label || x.node;
            const failed = x.status === "failed";
            const isSel = idx === k;
            const blockState = failed
              ? "failed"
              : verifySummary
                ? k < checkedCount
                  ? "done"
                  : k === checkedCount
                    ? "working"
                    : "waiting"
                : "waiting";
            const blockColor = STATUS_COLOR[blockState];
            return (
              <div key={x.id}>
                {k > 0 && (
                  <svg width="40" height="24" className="ml-5" aria-hidden="true">
                    <g fill="none" strokeWidth="2.5" stroke={blockColor} className="ai-smooth">
                      <rect x="14" y="-6" width="12" height="18" rx="6" />
                      <rect x="14" y="10" width="12" height="18" rx="6" />
                    </g>
                  </svg>
                )}
                <button
                  type="button"
                  onClick={() => setPick(k)}
                  className="w-full p-3.5 rounded-2xl border flex items-center gap-3 text-left text-sm ai-btn-press ai-smooth"
                  style={{
                    background: isSel ? "var(--bg-base)" : "var(--bg-card)",
                    borderColor: failed ? STATUS_COLOR.failed : blockState === "working" ? STATUS_COLOR.working : isSel ? "var(--brand-primary)" : "var(--border-default)",
                  }}
                >
                  <span
                    className="rounded-xl w-9 h-9 flex items-center justify-center font-bold font-mono text-xs text-white shrink-0 ai-smooth"
                    style={{ background: blockState === "waiting" ? "var(--text-secondary)" : blockColor }}
                  >
                    #{x.id}
                  </span>
                  <span className="flex-1 min-w-0">
                    <b style={{ color: "var(--text-primary)" }}>{who}</b>
                    <br />
                    <span className="truncate block text-xs" style={{ color: "var(--text-secondary)" }}>
                      {x.action}
                    </span>
                  </span>
                  {failed ? <X size={16} className="text-rose-600" /> : blockState === "done" ? <Check size={16} style={{ color: "var(--brand-primary)" }} /> : null}
                </button>
              </div>
            );
          })}
        </div>

        <div
          className="p-6 rounded-3xl border glass lg:col-span-2 self-start text-sm space-y-3"
          style={{ borderColor: "var(--border-default)" }}
        >
          <h2 className="font-bold text-lg" style={{ color: "var(--text-primary)" }}>
            Block <span className="font-mono">#{active.id}</span>
          </h2>
          {[
            ["Who", NODE_META[normalizeNode(active.node)]?.label || active.node],
            ["Action", active.action],
            ["Tool", active.tool ? `${active.tool} (${active.duration_ms}ms)` : "None"],
            ["Data Ref", active.data_ref || "—"],
            ["Stated Reason", active.reason || "—"],
            ["Model & Prompt", `${active.model_version}, ${active.prompt_version}`],
            ["Timestamp", active.created_at ? new Date(active.created_at).toLocaleString() : "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                {k}
              </p>
              <p className="font-medium text-xs sm:text-sm break-words" style={{ color: "var(--text-primary)" }}>
                {v}
              </p>
            </div>
          ))}
          <div
            className="p-3 rounded-xl border font-mono text-[11px] break-all"
            style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <div>prev: {active.prev_hash || "GENESIS"}</div>
            <div>hash: {active.chain_hash || "—"}</div>
          </div>
          <div
            className="p-3 rounded-xl border text-[11px] break-all"
            style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
          >
            External copy ({anchor.anchor_file || "audit_tip.json"}):{" "}
            <span className="font-mono">{anchor.file_hash ? `${anchor.file_hash.slice(0, 20)}…` : "missing"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
