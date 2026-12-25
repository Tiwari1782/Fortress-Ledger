import { useState } from "react";
import { Check, X } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import { EmptyWell } from "../shared/StateViews";

export default function ApprovalsView({ approvals, onRefresh }) {
  const [busyId, setBusyId] = useState(null);

  const decide = async (id, decision) => {
    setBusyId(id);
    try {
      await api.post(`/admin/ai/approvals/${id}/decision`, {
        decision,
        note: `Reviewed in AI Command Center (${decision})`,
      });
      toast.success(`Action ${decision.toLowerCase()} by admin.`);
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Decision failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div
        className="p-6 rounded-3xl border glass flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: "var(--border-default)" }}
      >
        <span className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
          Proposed Actions (Human-Only Execution)
        </span>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          Agents never move money or freeze accounts
        </span>
      </div>

      {approvals.length === 0 ? (
        <EmptyWell
          title="No proposed actions queued"
          description="Run an investigation in the Live tab on a flagged account to generate a human-review proposal."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {approvals.map((p) => {
            const statusCls =
              p.status === "APPROVED"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : p.status === "REJECTED"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400";
            return (
              <div
                key={p.id}
                className="p-6 rounded-3xl border glass flex flex-col gap-3"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                    {p.target_masked} · <span className="font-sans">{p.demo ? "Demo data" : "Live"}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {p.outdated && (
                      <span
                        title={p.outdated_reason || "Outdated proposal"}
                        className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300"
                      >
                        Outdated
                      </span>
                    )}
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${statusCls}`}>
                      {p.status}
                    </span>
                  </div>
                </div>
                <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                  {p.action_type}
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {p.stated_reason}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(p.evidence || []).map((ev, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md border text-[10px] font-mono"
                      style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
                    >
                      {ev}
                    </span>
                  ))}
                </div>
                {p.status === "PENDING" ? (
                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => decide(p.id, "APPROVED")}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-lg flex items-center gap-1.5 hover:opacity-90 ai-btn-press disabled:opacity-50"
                      style={{ background: "var(--brand-primary)" }}
                    >
                      <Check size={14} /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => decide(p.id, "REJECTED")}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 shadow-lg flex items-center gap-1.5 ai-btn-press disabled:opacity-50"
                    >
                      <X size={14} /> Reject
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                    Decided {p.decided_at ? new Date(p.decided_at).toLocaleString() : ""}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
