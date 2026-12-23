import { motion } from "framer-motion";
import {
  Hash,
  Activity,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from "lucide-react";

export default function AuditChainPanel({
  verifyAuditChain,
  chainLoading,
  auditChainResult,
  fadeUp,
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={11}
      variants={fadeUp}
      className="rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div
        className="flex items-center gap-2 mb-4 font-bold"
        style={{ color: "var(--text-primary)" }}
      >
        <Hash size={18} style={{ color: "var(--brand-primary)" }} /> SHA2 Chain
        Integrity
      </div>
      <p
        className="text-xs mb-4 leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        Verify the tamper-evident hash chain. Each audit log row hashes its
        content + the previous hash.
      </p>
      <button
        onClick={verifyAuditChain}
        disabled={chainLoading}
        className="w-full py-3 rounded-xl text-sm font-bold text-white shadow-lg flex items-center justify-center gap-2 transition-all hover:opacity-90 disabled:opacity-50 mb-4"
        style={{ background: "var(--brand-primary)" }}
      >
        {chainLoading ? (
          <Activity size={14} className="animate-spin" />
        ) : (
          <ShieldCheck size={14} />
        )}
        {chainLoading ? "Verifying..." : "Run Verification"}
      </button>
      {auditChainResult && (
        <div className="space-y-3">
          <div
            className={`p-4 rounded-xl border text-center ${
              auditChainResult.summary.chain_status === "INTACT"
                ? "bg-emerald-500/10 border-emerald-500/30"
                : auditChainResult.summary.chain_status === "COMPROMISED"
                  ? "bg-rose-500/10 border-rose-500/30"
                  : "bg-slate-500/10 border-slate-500/30"
            }`}
          >
            <div className="flex items-center justify-center gap-2 mb-2">
              {auditChainResult.summary.chain_status === "INTACT" ? (
                <CheckCircle2 size={24} className="text-emerald-500" />
              ) : auditChainResult.summary.chain_status === "COMPROMISED" ? (
                <XCircle size={24} className="text-rose-500" />
              ) : (
                <AlertCircle size={24} className="text-slate-400" />
              )}
            </div>
            <p
              className={`text-lg font-extrabold uppercase tracking-wider ${
                auditChainResult.summary.chain_status === "INTACT"
                  ? "text-emerald-500"
                  : auditChainResult.summary.chain_status === "COMPROMISED"
                    ? "text-rose-500"
                    : "text-slate-400"
              }`}
            >
              {auditChainResult.summary.chain_status}
            </p>
            <p
              className="text-[10px] mt-1 font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              {auditChainResult.summary.valid} valid /{" "}
              {auditChainResult.summary.total_checked} checked
            </p>
          </div>
          <div
            className="max-h-[120px] overflow-y-auto space-y-1 text-[10px] font-mono"
            style={{ color: "var(--text-secondary)" }}
          >
            {auditChainResult.entries.slice(0, 8).map((e, i) => (
              <div
                key={i}
                className="flex items-center justify-between px-2 py-1 rounded"
                style={{ background: "var(--bg-base)" }}
              >
                <span>
                  #{e.id} {e.action}
                </span>
                <span
                  className={
                    e.integrity === "VALID"
                      ? "text-emerald-500"
                      : e.integrity === "TAMPERED"
                        ? "text-rose-500"
                        : "text-slate-400"
                  }
                >
                  {e.integrity}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
