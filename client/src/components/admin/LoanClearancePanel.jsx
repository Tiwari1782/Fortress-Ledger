import { motion } from "framer-motion";
import { BadgeDollarSign, Activity, CheckCircle2, XCircle } from "lucide-react";

export default function LoanClearancePanel({
  pendingLoans,
  fetchPendingLoans,
  processLoan,
  loanLoading,
  fadeUp,
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={11}
      variants={fadeUp}
      className="lg:col-span-2 rounded-3xl border p-6 glass overflow-hidden relative"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div className="flex items-center justify-between mb-6">
        <h3
          className="font-bold flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          <BadgeDollarSign
            size={18}
            style={{ color: "var(--brand-primary)" }}
          />{" "}
          Pending Loan Clearances
        </h3>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
            {pendingLoans.length} Awaiting Review
          </span>
          <button
            onClick={fetchPendingLoans}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-base)] transition-colors"
            style={{ color: "var(--text-secondary)" }}
          >
            <Activity size={14} className={loanLoading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr
              className="text-[10px] uppercase tracking-wider"
              style={{ color: "var(--text-secondary)" }}
            >
              <th className="pb-3 px-2 font-bold">Applicant</th>
              <th className="pb-3 px-2 font-bold">Capital</th>
              <th className="pb-3 px-2 font-bold">Heuristic Decision</th>
              <th className="pb-3 px-2 font-bold text-right">Clearance</th>
            </tr>
          </thead>
          <tbody className="text-sm">
            {pendingLoans.length === 0 ? (
              <tr>
                <td
                  colSpan="4"
                  className="py-12 text-center text-xs italic"
                  style={{ color: "var(--text-secondary)" }}
                >
                  No pending capital requests in the queue.
                </td>
              </tr>
            ) : (
              pendingLoans.map((loan) => (
                <tr
                  key={loan.id}
                  className="border-t transition-colors hover:bg-[var(--bg-base)]"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <td className="py-4 px-2">
                    <div className="flex flex-col">
                      <span className="font-bold text-[var(--text-primary)]">
                        {loan.email}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                        {loan.id.substring(0, 8)}...
                      </span>
                    </div>
                  </td>
                  <td className="py-4 px-2">
                    <span className="text-emerald-500 font-extrabold font-mono">
                      ${parseFloat(loan.amount).toLocaleString()}
                    </span>
                  </td>
                  <td className="py-4 px-2">
                    <div
                      className="max-w-[200px] text-[10px] leading-tight opacity-80"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {loan.reason}
                    </div>
                  </td>
                  <td className="py-4 px-2 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => processLoan(loan.id, "reject")}
                        disabled={loanLoading}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-bold border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 transition-all flex items-center gap-1"
                      >
                        <XCircle size={12} /> Veto
                      </button>
                      <button
                        onClick={() => processLoan(loan.id, "approve")}
                        disabled={loanLoading}
                        className="px-3 py-1.5 rounded-lg text-[10px] font-bold text-white shadow-md hover:opacity-90 transition-all flex items-center gap-1"
                        style={{ background: "var(--brand-primary)" }}
                      >
                        <CheckCircle2 size={12} /> Approve
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
