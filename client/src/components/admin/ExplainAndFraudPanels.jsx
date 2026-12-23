import { motion } from "framer-motion";
import { Eye, Activity, Layers } from "lucide-react";

export default function ExplainAndFraudPanels({
  fetchExplainPlan,
  explainLoading,
  explainData,
  fraudSummary,
  fadeUp,
}) {
  return (
    <>
      <div className="lg:col-span-3">
        <motion.div
          initial="hidden"
          animate="visible"
          custom={12}
          variants={fadeUp}
          className="rounded-3xl border p-6 glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center justify-between mb-4">
            <h3
              className="font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <Eye size={18} style={{ color: "var(--brand-primary)" }} /> Query
              Execution Plan
            </h3>
            <button
              onClick={fetchExplainPlan}
              disabled={explainLoading}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md flex items-center gap-2 transition-all hover:opacity-90 disabled:opacity-50"
              style={{ background: "var(--brand-primary)" }}
            >
              {explainLoading ? (
                <Activity size={12} className="animate-spin" />
              ) : (
                <Layers size={12} />
              )}
              {explainLoading ? "Analyzing..." : "Run EXPLAIN"}
            </button>
          </div>
          <p className="text-xs mb-4" style={{ color: "var(--text-secondary)" }}>
            Shows the MySQL execution plan for the fraud velocity query —
            verifying index usage.
          </p>
          {explainData ? (
            <div className="space-y-4">
              {/* EXPLAIN output */}
              <div
                className="overflow-x-auto rounded-xl border"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div className="bg-[#0a0f1a] p-4 font-mono text-[11px] min-w-[600px]">
                  <div className="flex gap-4 pb-2 mb-2 border-b border-slate-700 text-slate-400 font-bold">
                    <span className="w-8">ID</span>
                    <span className="w-16">Type</span>
                    <span className="w-24">Table</span>
                    <span className="w-32">Key</span>
                    <span className="w-12">Rows</span>
                    <span className="flex-1">Extra</span>
                  </div>
                  {explainData.explain_plan.map((row, i) => (
                    <div key={i} className="flex gap-4 py-1 text-slate-300">
                      <span className="w-8 text-blue-400">{row.id}</span>
                      <span className="w-16 text-purple-400">
                        {row.select_type}
                      </span>
                      <span className="w-24 text-emerald-400">{row.table}</span>
                      <span className="w-32 text-amber-400">
                        {row.key || "NULL"}
                      </span>
                      <span className="w-12 text-rose-400">{row.rows}</span>
                      <span className="flex-1 text-slate-400">
                        {row.Extra || "-"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              {/* Indexes */}
              <div>
                <p
                  className="text-[10px] font-bold uppercase tracking-wider mb-2"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Active Indexes on Transactions Table
                </p>
                <div className="flex flex-wrap gap-2">
                  {explainData.indexes.map((idx, i) => (
                    <span
                      key={i}
                      className="px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold border"
                      style={{
                        background: "var(--bg-base)",
                        borderColor: "var(--border-default)",
                        color: "var(--brand-primary)",
                      }}
                    >
                      {idx.key_name}.{idx.column_name}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div
              className="h-32 flex items-center justify-center text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Click "Run EXPLAIN" to analyze the fraud velocity query execution
              plan.
            </div>
          )}
        </motion.div>
      </div>

      {/* Materialized Fraud Summary */}
      {fraudSummary.length > 0 && (
        <motion.div
          initial="hidden"
          animate="visible"
          custom={13}
          variants={fadeUp}
          className="lg:col-span-3 rounded-3xl border p-6 glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center justify-between mb-4">
            <h3
              className="font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <Layers size={18} style={{ color: "var(--brand-primary)" }} />{" "}
              Materialized Fraud Summary
            </h3>
            <span
              className="text-[10px] uppercase font-bold border px-2 py-1 rounded-md"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--brand-primary)",
                background: "rgba(5,150,105,0.1)",
              }}
            >
              Auto-refreshed every 60s
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr
                  className="border-b"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <th
                    className="text-left py-2 px-3 text-[10px] font-bold uppercase"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Account
                  </th>
                  <th
                    className="text-right py-2 px-3 text-[10px] font-bold uppercase"
                    style={{ color: "#e11d48" }}
                  >
                    Tx Count
                  </th>
                  <th
                    className="text-right py-2 px-3 text-[10px] font-bold uppercase"
                    style={{ color: "#e11d48" }}
                  >
                    Volume
                  </th>
                  <th
                    className="text-right py-2 px-3 text-[10px] font-bold uppercase"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Refreshed
                  </th>
                </tr>
              </thead>
              <tbody>
                {fraudSummary.map((row, i) => (
                  <tr
                    key={i}
                    className="border-b last:border-0"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <td
                      className="py-2 px-3 font-mono text-xs font-bold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {row.account_no || row.sender_id?.substring(0, 12)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-xs font-bold text-rose-500">
                      {row.tx_count}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-xs font-bold text-rose-500">
                      ${parseFloat(row.total_volume).toLocaleString()}
                    </td>
                    <td
                      className="py-2 px-3 text-right text-[10px]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {row.refreshed_at
                        ? new Date(row.refreshed_at).toLocaleTimeString()
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}
    </>
  );
}
