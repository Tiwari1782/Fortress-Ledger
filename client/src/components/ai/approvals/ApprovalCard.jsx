import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  X,
} from "lucide-react";
import ApprovalEvidence from "./ApprovalEvidence";
import {
  RISK_STYLES,
  cleanReason,
  extractRiskLevel,
  humanizeActionTitle,
  parseEvidence,
} from "./approvalHelpers";

export default function ApprovalCard({ item, busy, onDecide, onViewRun }) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(null); // "APPROVED" | "REJECTED" | null
  const [note, setNote] = useState("");
  const [stamped, setStamped] = useState(null);

  const risk = extractRiskLevel(item.stated_reason);
  const riskStyle = RISK_STYLES[risk] || RISK_STYLES.UNKNOWN;
  const reasonText = cleanReason(item.stated_reason);
  const { chips, loopPath } = parseEvidence(item.evidence);
  const title = humanizeActionTitle(item.action_type);
  const isLong = reasonText.length > 135;

  const currentStatus = stamped || item.status;
  const statusBadgeCls =
    currentStatus === "APPROVED"
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : currentStatus === "REJECTED"
        ? "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400"
        : "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400";

  const handleConfirm = async () => {
    const decision = confirming;
    if (!decision) return;
    const ok = await onDecide(
      item.id,
      decision,
      note.trim() || `Reviewed in AI Command Center (${decision})`
    );
    if (ok) {
      setStamped(decision);
      setConfirming(null);
      setNote("");
    }
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`relative overflow-hidden p-5 sm:p-6 rounded-3xl border glass flex flex-col gap-3.5 transition-shadow ${
        item.outdated ? "opacity-85" : ""
      }`}
      style={{
        borderColor: "var(--border-default)",
        borderLeftWidth: "4px",
        borderLeftColor: item.outdated ? "#94a3b8" : riskStyle.edge,
        boxShadow:
          "0 10px 24px -18px rgba(15, 23, 42, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.25)",
      }}
    >
      {/* Top metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className="font-mono text-xs font-bold tracking-wide"
            style={{ color: "var(--text-primary)" }}
          >
            {item.target_masked}
          </span>
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${riskStyle.badgeCls}`}
          >
            {riskStyle.label}
          </span>
          {item.demo && (
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-slate-400/35 bg-slate-500/10 text-slate-600 dark:text-slate-300">
              Demo
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {item.outdated && (
            <span
              title={item.outdated_reason || "Outdated proposal"}
              className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300"
            >
              Outdated
            </span>
          )}
          <span
            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${statusBadgeCls}`}
          >
            {currentStatus}
          </span>
        </div>
      </div>

      {/* Title & reason */}
      <div>
        <h3 className="font-extrabold text-[15px] tracking-tight" style={{ color: "var(--text-primary)" }}>
          {title}
        </h3>
        <p
          className={`text-xs leading-relaxed mt-1 ${!expanded && isLong ? "line-clamp-2" : ""}`}
          style={{ color: "var(--text-secondary)" }}
        >
          {reasonText}
        </p>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold hover:underline"
            style={{ color: "var(--brand-primary)" }}
          >
            {expanded ? (
              <>
                Show less <ChevronUp size={12} />
              </>
            ) : (
              <>
                Read full summary <ChevronDown size={12} />
              </>
            )}
          </button>
        )}
      </div>

      {/* Readable evidence chips & real money-loop diagram */}
      <ApprovalEvidence chips={chips} loopPath={loopPath} />

      {/* Animated stamp overlay after decision */}
      <AnimatePresence>
        {stamped && (
          <motion.div
            initial={{ scale: 1.8, opacity: 0, rotate: -18 }}
            animate={{ scale: 1, opacity: 1, rotate: -10 }}
            exit={{ opacity: 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 18 }}
            className={`pointer-events-none select-none self-end -mt-2 px-3 py-1 rounded-lg border-2 font-black text-xs tracking-[0.2em] uppercase ${
              stamped === "APPROVED"
                ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 dark:border-emerald-400"
                : "border-rose-600 text-rose-600 dark:text-rose-400 dark:border-rose-400"
            }`}
          >
            {stamped}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inline confirmation panel with reviewer note */}
      <AnimatePresence>
        {confirming && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div
              className="rounded-2xl border p-3.5 space-y-2.5"
              style={{
                background: "var(--bg-base)",
                borderColor: confirming === "APPROVED" ? "rgba(5,150,105,0.4)" : "rgba(225,29,72,0.4)",
              }}
            >
              <label
                className="block text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)" }}
              >
                Confirm {confirming === "APPROVED" ? "approval" : "rejection"} — optional note
              </label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add reviewer context for the append-only audit trail..."
                className="w-full rounded-xl border p-2.5 text-xs focus:outline-none focus:ring-2"
                style={{
                  background: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirm}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm flex items-center gap-1.5 ai-btn-press disabled:opacity-50 ${
                    confirming === "APPROVED" ? "hover:opacity-90" : "bg-rose-600 hover:bg-rose-500"
                  }`}
                  style={confirming === "APPROVED" ? { background: "var(--brand-primary)" } : undefined}
                >
                  <Check size={13} /> Confirm {confirming === "APPROVED" ? "Approve" : "Reject"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirming(null);
                    setNote("");
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold border hover:opacity-85 ai-btn-press"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer actions */}
      <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-3 border-t" style={{ borderColor: "var(--border-default)" }}>
        {currentStatus === "PENDING" ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming("APPROVED")}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 hover:opacity-95 ai-btn-press disabled:opacity-50"
              style={{
                background: "var(--brand-primary)",
                boxShadow: "0 2px 0 rgba(4, 120, 87, 0.8), 0 6px 14px -6px rgba(5, 150, 105, 0.65)",
              }}
            >
              <Check size={14} /> Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming("REJECTED")}
              className="px-4 py-2 rounded-xl text-xs font-bold border border-rose-500/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5 ai-btn-press disabled:opacity-50"
              style={{ boxShadow: "0 1px 0 rgba(225, 29, 72, 0.12)" }}
            >
              <X size={14} /> Reject
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
            <Clock size={12} />
            Decided {item.decided_at ? new Date(item.decided_at).toLocaleString() : "just now"}
          </span>
        )}

        {item.run_id && onViewRun && (
          <button
            type="button"
            onClick={() => onViewRun(item.run_id)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold hover:underline"
            style={{ color: "var(--text-secondary)" }}
          >
            View investigation <ExternalLink size={12} />
          </button>
        )}
      </div>
    </motion.article>
  );
}
