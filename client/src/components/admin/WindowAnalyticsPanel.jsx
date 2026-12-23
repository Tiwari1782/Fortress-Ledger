import { motion } from "framer-motion";
import { Trophy, Crown } from "lucide-react";

export default function WindowAnalyticsPanel({ windowData, fadeUp }) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={18}
      variants={fadeUp}
      className="lg:col-span-2 rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div className="flex items-center justify-between mb-6">
        <h3
          className="font-bold flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          <Trophy size={18} style={{ color: "#f59e0b" }} /> Window Functions
          Leaderboard
        </h3>
      </div>
      <p
        className="text-xs mb-4 leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        Uses{" "}
        <span className="font-mono text-[var(--brand-primary)]">RANK()</span>,{" "}
        <span className="font-mono text-[var(--brand-primary)]">
          DENSE_RANK()
        </span>
        ,{" "}
        <span className="font-mono text-[var(--brand-primary)]">NTILE(4)</span>,{" "}
        <span className="font-mono text-[var(--brand-primary)]">LAG()</span>,{" "}
        <span className="font-mono text-[var(--brand-primary)]">LEAD()</span>,{" "}
        <span className="font-mono text-[var(--brand-primary)]">
          ROW_NUMBER()
        </span>
        , and{" "}
        <span className="font-mono text-[var(--brand-primary)]">
          SUM() OVER
        </span>{" "}
        window functions.
      </p>

      {windowData ? (
        <div className="space-y-6">
          {/* Leaderboard Table */}
          <div
            className="overflow-x-auto rounded-xl border"
            style={{ borderColor: "var(--border-default)" }}
          >
            <table className="w-full text-xs">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: "var(--border-default)",
                    background: "var(--bg-base)",
                  }}
                >
                  <th
                    className="py-2.5 px-3 text-left font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    RANK()
                  </th>
                  <th
                    className="py-2.5 px-3 text-left font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Entity
                  </th>
                  <th
                    className="py-2.5 px-3 text-right font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Balance
                  </th>
                  <th
                    className="py-2.5 px-3 text-center font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    NTILE(4)
                  </th>
                  <th
                    className="py-2.5 px-3 text-right font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    % of Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {windowData.leaderboard.map((row, i) => (
                  <tr
                    key={i}
                    className="border-b last:border-0 hover:bg-[var(--bg-hover)] transition-colors"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        {row.wealth_rank <= 3 ? (
                          <Crown
                            size={14}
                            style={{
                              color:
                                row.wealth_rank === 1
                                  ? "#f59e0b"
                                  : row.wealth_rank === 2
                                    ? "#94a3b8"
                                    : "#cd7c32",
                            }}
                          />
                        ) : (
                          <span
                            className="text-[10px] font-mono"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            #{row.wealth_rank}
                          </span>
                        )}
                        <span
                          className="font-mono font-bold"
                          style={{
                            color:
                              row.wealth_rank <= 3
                                ? "#f59e0b"
                                : "var(--text-primary)",
                          }}
                        >
                          #{row.wealth_rank}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <p
                        className="font-bold truncate max-w-[140px]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {row.email}
                      </p>
                      <p
                        className="text-[10px] font-mono"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {row.account_no}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold shimmer-text">
                      $
                      {parseFloat(row.balance).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                          row.quartile === 1
                            ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                            : row.quartile === 2
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                              : row.quartile === 3
                                ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                                : "bg-slate-500/10 text-slate-400 border-slate-500/30"
                        }`}
                      >
                        Q{row.quartile}
                      </span>
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-mono text-xs"
                      style={{ color: "var(--brand-primary)" }}
                    >
                      {row.pct_of_total}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Quartile Summary */}
          {windowData.quartile_summary?.length > 0 && (
            <div>
              <p
                className="text-[10px] font-bold uppercase tracking-wider mb-3"
                style={{ color: "var(--text-secondary)" }}
              >
                NTILE(4) Quartile Distribution
              </p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {windowData.quartile_summary.map((q, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl border"
                    style={{
                      borderColor: "var(--border-default)",
                      background: "var(--bg-base)",
                    }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                          q.quartile === 1
                            ? "bg-amber-500/10 text-amber-500"
                            : q.quartile === 2
                              ? "bg-emerald-500/10 text-emerald-500"
                              : q.quartile === 3
                                ? "bg-blue-500/10 text-blue-400"
                                : "bg-slate-500/10 text-slate-400"
                        }`}
                      >
                        Q{q.quartile}{" "}
                        {q.quartile === 1
                          ? "(Top)"
                          : q.quartile === 4
                            ? "(Bottom)"
                            : ""}
                      </span>
                    </div>
                    <p
                      className="text-lg font-extrabold font-mono"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {q.account_count}
                    </p>
                    <p
                      className="text-[10px]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Avg: ${parseFloat(q.avg_balance).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Window Functions Used Badge */}
          <div className="flex flex-wrap gap-2">
            {windowData.window_functions_used.map((fn, i) => (
              <span
                key={i}
                className="px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold border"
                style={{
                  background: "var(--bg-base)",
                  borderColor: "var(--border-default)",
                  color: "#f59e0b",
                }}
              >
                {fn}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}
