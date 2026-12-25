import { useState } from "react";
import { motion } from "framer-motion";
import { Check, X } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import MoneyRing from "./MoneyRing";

export default function CaseFile({ runResult, onDecided }) {
  const [busy, setBusy] = useState(false);
  const [localDecision, setLocalDecision] = useState(null);

  if (!runResult) return null;

  const proposalId = runResult.proposed_action_id;
  const decide = async (decision) => {
    if (!proposalId) return;
    setBusy(true);
    try {
      await api.post(`/admin/ai/approvals/${proposalId}/decision`, {
        decision,
        note: `Decided from Case File (${decision})`,
      });
      setLocalDecision(decision);
      toast.success(`Proposed action ${decision.toLowerCase()} by admin.`);
      onDecided?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Decision failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="p-6 rounded-3xl border glass grid md:grid-cols-2 gap-6"
      style={{ borderColor: "var(--border-default)", borderTopWidth: "4px", borderTopColor: "rgb(217, 119, 6)" }}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="font-bold text-lg" style={{ color: "var(--text-primary)" }}>
            Case File: <span className="font-mono">{runResult.target_account_masked}</span>
          </h3>
          {runResult.demo && (
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              Demo data
            </span>
          )}
        </div>
        <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {runResult.summary}
        </p>

        <div className="flex flex-wrap gap-1.5">
          {(runResult.evidence || []).map((ev, i) => (
            <span
              key={i}
              className="px-2.5 py-1 rounded-md border text-[11px] font-mono"
              style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
            >
              {ev}
            </span>
          ))}
        </div>

        <div className="pt-2">
          {localDecision ? (
            <p
              className="p-3 rounded-xl border text-sm font-bold"
              style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              {localDecision} by admin (recorded in append-only audit log)
            </p>
          ) : proposalId ? (
            <>
              <p className="text-xs mb-3" style={{ color: "var(--text-secondary)" }}>
                Proposed action queued. Agents never freeze accounts or move money — only a human can approve.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("APPROVED")}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg flex items-center gap-2 hover:opacity-90 ai-btn-press disabled:opacity-50"
                  style={{ background: "var(--brand-primary)" }}
                >
                  <Check size={16} /> Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("REJECTED")}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 shadow-lg flex items-center gap-2 ai-btn-press disabled:opacity-50"
                >
                  <X size={16} /> Reject
                </button>
              </div>
            </>
          ) : (
            <p
              className="p-3 rounded-xl border text-xs"
              style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
            >
              No proposed action was queued for this run.
            </p>
          )}
        </div>
      </div>

      <MoneyRing targetMasked={runResult.target_account_masked} chainDetail={runResult.chain_detail} />
    </motion.div>
  );
}
