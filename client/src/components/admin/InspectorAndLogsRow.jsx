import { motion } from "framer-motion";
import {
  Search,
  Fingerprint,
  Lock,
  Unlock,
  AlertTriangle,
  ShieldCheck,
  Server,
  ArrowRight,
} from "lucide-react";

export default function InspectorAndLogsRow({
  searchQuery,
  setSearchQuery,
  handleInspect,
  inspectError,
  inspectedAccount,
  confirmFreeze,
  alerts,
  logs,
  isSystemLocked,
  fadeUp,
}) {
  return (
    <>
      <motion.div
        initial="hidden"
        animate="visible"
        custom={8}
        variants={fadeUp}
        className="mb-8 p-6 lg:p-8 rounded-3xl border glass"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-col lg:flex-row items-start lg:items-center gap-8">
          <div className="w-full lg:w-1/3">
            <h3
              className="font-bold mb-4 flex items-center gap-2 text-lg"
              style={{ color: "var(--text-primary)" }}
            >
              <Fingerprint
                size={20}
                style={{ color: "var(--brand-primary)" }}
              />{" "}
              Deep Entity Inspector
            </h3>
            <p
              className="text-xs mb-5"
              style={{ color: "var(--text-secondary)" }}
            >
              Search ledger by precise FL-Account string to view forensics and
              manage network access.
            </p>
            <form onSubmit={handleInspect} className="relative">
              <input
                type="text"
                required
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter FL-XXXXXXXX"
                className="w-full p-4 pl-4 pr-14 rounded-xl border focus:ring-2 font-mono text-sm transition-all"
                style={{
                  background: "var(--bg-base)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                  outlineColor: "var(--brand-primary)",
                }}
              />
              <button
                type="submit"
                className="absolute right-2 top-2 bottom-2 aspect-square flex items-center justify-center rounded-lg text-white transition-all shadow-md hover:scale-105"
                style={{ background: "var(--brand-primary)" }}
              >
                <Search size={16} />
              </button>
            </form>
            {inspectError && (
              <p className="text-xs mt-3 font-bold text-rose-500">
                {inspectError}
              </p>
            )}
          </div>

          <div
            className="flex-1 w-full border-t lg:border-t-0 lg:border-l pt-6 lg:pt-0 lg:pl-8"
            style={{ borderColor: "var(--border-default)" }}
          >
            {!inspectedAccount ? (
              <div
                className="h-full min-h-[120px] flex items-center justify-center text-sm font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Awaiting target designation...
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
              >
                <div className="space-y-1">
                  <p
                    className="text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Verified Entity ID
                  </p>
                  <p
                    className="text-lg font-mono font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {inspectedAccount.account_no}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${inspectedAccount.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500"}`}
                    >
                      Status: {inspectedAccount.status}
                    </span>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <p
                    className="text-[10px] font-bold uppercase tracking-wider mb-1"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Current Liquidity
                  </p>
                  <p
                    className="text-3xl font-extrabold font-mono mb-4"
                    style={{ color: "var(--brand-primary)" }}
                  >
                    $
                    {parseFloat(inspectedAccount.balance).toLocaleString(
                      undefined,
                      { minimumFractionDigits: 2 },
                    )}
                  </p>
                  <button
                    onClick={() =>
                      confirmFreeze(
                        inspectedAccount.id,
                        inspectedAccount.account_no,
                        inspectedAccount.status,
                      )
                    }
                    className={`w-full sm:w-auto px-6 py-2.5 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-2 shadow-lg transition-transform hover:-translate-y-0.5 ${inspectedAccount.status === "ACTIVE" ? "bg-rose-600" : "bg-emerald-600"}`}
                  >
                    {inspectedAccount.status === "ACTIVE" ? (
                      <>
                        <Lock size={14} /> Freeze Target
                      </>
                    ) : (
                      <>
                        <Unlock size={14} /> Unfreeze Target
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        <motion.div
          initial="hidden"
          animate="visible"
          custom={9}
          variants={fadeUp}
          className="rounded-3xl border p-6 glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div
            className="flex items-center gap-2 mb-6 font-bold"
            style={{ color: "#e11d48" }}
          >
            <AlertTriangle size={18} /> Velocity Anomalies
          </div>
          {alerts.length === 0 ? (
            <div
              className="h-32 flex flex-col items-center justify-center text-center opacity-50"
              style={{ color: "var(--text-secondary)" }}
            >
              <ShieldCheck size={32} className="mb-2" />
              <p className="text-xs font-bold uppercase tracking-wider">
                No Anomalies Detected
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[250px] overflow-y-auto pr-2">
              {alerts.map((a, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border"
                  style={{
                    background: "rgba(225, 29, 72, 0.05)",
                    borderColor: "rgba(225, 29, 72, 0.2)",
                  }}
                >
                  <div className="flex justify-between items-start mb-2">
                    <p
                      className="font-mono text-[11px] font-bold"
                      style={{ color: "#e11d48" }}
                    >
                      {(a.sender_id || "UNKNOWN").substring(0, 12)}...
                    </p>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500">
                      Flagged
                    </span>
                  </div>
                  <p
                    className="text-xs font-medium mb-3"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {a.tx_count} Transactions / $
                    {parseFloat(a.total_volume).toFixed(0)}
                  </p>
                  <button
                    onClick={() =>
                      confirmFreeze(a.sender_id, a.sender_id, "ACTIVE")
                    }
                    className="w-full py-2 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all hover:opacity-80"
                    style={{ background: "#e11d48" }}
                  >
                    <Lock size={14} /> Execute Protocol Freeze
                  </button>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        <motion.div
          initial="hidden"
          animate="visible"
          custom={10}
          variants={fadeUp}
          className="rounded-3xl border p-6 flex flex-col glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center justify-between mb-6">
            <h3
              className="font-bold flex items-center gap-2"
              style={{ color: "var(--text-primary)" }}
            >
              <Server size={18} style={{ color: "var(--brand-primary)" }} />{" "}
              Database Trigger Log
            </h3>
            <div
              className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--brand-primary)" }}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${isSystemLocked ? "bg-rose-500" : "bg-emerald-500 animate-pulse"}`}
              ></span>{" "}
              {isSystemLocked ? "HALTED" : "Streaming"}
            </div>
          </div>
          <div
            className="flex-1 overflow-y-auto pr-2 space-y-2.5 font-mono text-[11px] bg-[#020617] p-4 rounded-2xl border"
            style={{
              maxHeight: "280px",
              borderColor: "var(--border-default)",
            }}
          >
            {logs.length === 0 ? (
              <p style={{ color: "var(--text-secondary)" }}>
                Awaiting trigger execution...
              </p>
            ) : (
              logs.map((log, i) => (
                <div
                  key={i}
                  className="flex gap-4 items-start pb-2.5 border-b border-slate-800 last:border-0"
                >
                  <span className="text-slate-500 min-w-[120px]">
                    {log.timestamp
                      ? new Date(log.timestamp)
                          .toISOString()
                          .replace("T", " ")
                          .substring(5, 19)
                      : "Unknown Time"}
                  </span>
                  <span
                    className="font-bold min-w-[110px]"
                    style={{
                      color:
                        log.action === "BALANCE_UPDATE"
                          ? "var(--brand-primary)"
                          : "#e11d48",
                    }}
                  >
                    [{log.action}]
                  </span>
                  <span className="text-slate-300 flex-1 leading-relaxed">
                    Entity{" "}
                    <span className="text-blue-400">
                      {(log.entity_id || "SYS").substring(0, 8)}
                    </span>
                    : <span className="text-rose-400">{log.old_value}</span>{" "}
                    <ArrowRight size={10} className="inline mx-1" />{" "}
                    <span className="text-emerald-400">{log.new_value}</span>
                  </span>
                </div>
              ))
            )}
          </div>
        </motion.div>
      </div>
    </>
  );
}
