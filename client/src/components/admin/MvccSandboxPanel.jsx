import { motion } from "framer-motion";
import {
  HardDrive,
  Database,
  ShieldAlert,
  Shield,
  ShieldCheck,
  Lock,
  ChevronDown,
  Activity,
  TerminalSquare,
} from "lucide-react";

export default function MvccSandboxPanel({
  mvccIsolationLevel,
  setMvccIsolationLevel,
  mvccDropdownOpen,
  setMvccDropdownOpen,
  handleRunMvcc,
  mvccLoading,
  mvccLogs,
  fadeUp,
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={18}
      variants={fadeUp}
      className="rounded-3xl border p-6 sm:p-8 glass shadow-2xl relative overflow-hidden"
      style={{
        borderColor: "var(--border-default)",
        background: "var(--bg-card)",
      }}
    >
      {/* Background Decoration */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] opacity-[0.03] pointer-events-none transform translate-x-1/3 -translate-y-1/3">
        <HardDrive size={500} style={{ color: "var(--brand-primary)" }} />
      </div>

      <div
        className="flex flex-col sm:flex-row sm:items-start justify-between mb-8 pb-6 border-b z-10 relative"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex-1 pr-4">
          <h3
            className="text-2xl font-extrabold flex items-center gap-3 mb-2"
            style={{ color: "var(--text-primary)" }}
          >
            <Database size={24} style={{ color: "var(--brand-primary)" }} />{" "}
            Engine Sandbox: MVCC
          </h3>
          <p className="text-sm text-[var(--text-secondary)] xl:w-5/6 leading-relaxed">
            Test the **InnoDB Multi-Version Concurrency Control**. This tool
            explicitly opens two parallel database connections to race against
            each other. Connection A acts as a hacker temporarily altering data,
            while Connection B acts relative to the active Isolation Level.
          </p>
        </div>
        <div className="mt-4 sm:mt-0 flex items-center gap-3 shrink-0">
          {/* CUSTOM STYLED DROPDOWN */}
          <div className="relative">
            <button
              onClick={() => setMvccDropdownOpen(!mvccDropdownOpen)}
              className="flex items-center justify-between w-[280px] py-2.5 px-4 rounded-xl border bg-[var(--bg-base)] transition-all hover:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)] outline-none shadow-sm"
              style={{
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <div className="flex items-center gap-2.5">
                {mvccIsolationLevel === "READ UNCOMMITTED" && (
                  <ShieldAlert size={14} className="text-rose-500" />
                )}
                {mvccIsolationLevel === "READ COMMITTED" && (
                  <Shield size={14} className="text-amber-500" />
                )}
                {mvccIsolationLevel === "REPEATABLE READ" && (
                  <ShieldCheck size={14} className="text-emerald-500" />
                )}
                {mvccIsolationLevel === "SERIALIZABLE" && (
                  <Lock size={14} className="text-indigo-500" />
                )}
                <span className="font-bold text-[11px] uppercase tracking-wider">
                  {mvccIsolationLevel === "READ UNCOMMITTED"
                    ? "READ UNCOMMITTED (Dirty Reads)"
                    : mvccIsolationLevel === "REPEATABLE READ"
                      ? "REPEATABLE READ (Default)"
                      : mvccIsolationLevel}
                </span>
              </div>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${mvccDropdownOpen ? "rotate-180" : ""}`}
                style={{ color: "var(--text-secondary)" }}
              />
            </button>

            {mvccDropdownOpen && (
              <>
                {/* Invisible backdrop to close dropdown when clicking outside */}
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMvccDropdownOpen(false)}
                ></div>

                <div
                  className="absolute top-full right-0 w-[280px] mt-2 p-1.5 rounded-2xl border shadow-[0_10px_40px_rgba(0,0,0,0.1)] z-50 overflow-hidden"
                  style={{
                    background: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  {[
                    {
                      val: "READ UNCOMMITTED",
                      text: "READ UNCOMMITTED (Dirty Reads)",
                      icon: ShieldAlert,
                      color: "text-rose-500",
                      bg: "bg-rose-500/10",
                    },
                    {
                      val: "READ COMMITTED",
                      text: "READ COMMITTED",
                      icon: Shield,
                      color: "text-amber-500",
                      bg: "bg-amber-500/10",
                    },
                    {
                      val: "REPEATABLE READ",
                      text: "REPEATABLE READ (Default)",
                      icon: ShieldCheck,
                      color: "text-emerald-500",
                      bg: "bg-emerald-500/10",
                    },
                    {
                      val: "SERIALIZABLE",
                      text: "SERIALIZABLE",
                      icon: Lock,
                      color: "text-indigo-500",
                      bg: "bg-indigo-500/10",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      onClick={() => {
                        setMvccIsolationLevel(opt.val);
                        setMvccDropdownOpen(false);
                      }}
                      className="w-full flex items-center gap-3 p-3 rounded-xl transition-colors hover:bg-[var(--bg-hover)] text-left"
                    >
                      <div className={`p-1.5 rounded-full ${opt.bg}`}>
                        <opt.icon size={14} className={opt.color} />
                      </div>
                      <span
                        className="font-bold text-[11px] uppercase tracking-wider"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {opt.text}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <button
            onClick={handleRunMvcc}
            disabled={mvccLoading}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-[0_0_15px_rgba(5,150,105,0.3)] transition-all hover:opacity-90 disabled:opacity-50 flex items-center gap-2 tracking-wide"
            style={{ background: "var(--brand-primary)" }}
          >
            {mvccLoading ? (
              <Activity size={14} className="animate-spin" />
            ) : (
              <TerminalSquare size={14} />
            )}
            EXECUTE TEST
          </button>
        </div>
      </div>

      {/* Output Console Base */}
      <div
        className="rounded-2xl border bg-[#0A0A0A] p-4 min-h-[300px] overflow-hidden relative font-mono text-[11px]"
        style={{ borderColor: "var(--border-default)" }}
      >
        {!mvccLogs && !mvccLoading && (
          <div className="absolute inset-0 flex items-center justify-center flex-col text-slate-500">
            <TerminalSquare size={32} className="mb-3 opacity-20" />
            <p>Awaiting Execution Command...</p>
          </div>
        )}

        {mvccLoading && (
          <div className="absolute inset-0 flex items-center justify-center flex-col text-[var(--brand-primary)]">
            <Activity size={32} className="mb-3 animate-spin" />
            <p className="animate-pulse">
              Opening connections and forging race condition...
            </p>
          </div>
        )}

        {/* Display Logs */}
        {mvccLogs && !mvccLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-slate-800">
            {/* Writer Split */}
            <div className="bg-[#0A0A0A] p-4 flex flex-col space-y-3">
              <div className="text-slate-500 font-bold tracking-wider uppercase mb-2 border-b border-slate-800 pb-2">
                Conn A (Writer)
              </div>
              {mvccLogs
                .filter((L) => L.owner === "WRITER" || L.owner === "SYSTEM")
                .map((log, i) => (
                  <div
                    key={i}
                    className={`flex gap-3 leading-loose ${log.owner === "SYSTEM" ? "text-slate-500/50" : "text-slate-300"}`}
                  >
                    <span className="text-slate-600 shrink-0">
                      [{log.time}]
                    </span>
                    <span className={log.isError ? "text-rose-400" : ""}>
                      {log.message}
                    </span>
                  </div>
                ))}
            </div>
            {/* Reader Split */}
            <div className="bg-[#0A0A0A] p-4 flex flex-col space-y-3">
              <div className="text-slate-500 font-bold tracking-wider uppercase mb-2 border-b border-slate-800 pb-2">
                Conn B (Reader)
              </div>
              {mvccLogs
                .filter((L) => L.owner === "READER" || L.owner === "SYSTEM")
                .map((log, i) => (
                  <div
                    key={i}
                    className={`flex gap-3 leading-loose ${log.owner === "SYSTEM" ? "text-slate-500/50" : log.highlight === "rose" ? "text-rose-400 font-bold" : log.highlight === "emerald" ? "text-emerald-400 font-bold" : "text-slate-300"}`}
                  >
                    <span className="text-slate-600 shrink-0">
                      [{log.time}]
                    </span>
                    <span className={log.isError ? "text-rose-400" : ""}>
                      {log.message}
                      {log.highlight === "rose" && (
                        <span className="block mt-1 text-[10px] text-rose-500 opacity-80">
                          This highlights exactly why banks DO NOT use READ
                          UNCOMMITTED! Conn B read uncommitted data instantly
                          exposing a false balance.
                        </span>
                      )}
                      {log.highlight === "emerald" && (
                        <span className="block mt-1 text-[10px] text-emerald-500 opacity-80">
                          MVCC snapshot correctly withheld the uncommitted data.
                          Clean read!
                        </span>
                      )}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
