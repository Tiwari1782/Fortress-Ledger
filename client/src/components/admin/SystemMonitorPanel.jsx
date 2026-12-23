import { motion } from "framer-motion";
import { TerminalSquare } from "lucide-react";

export default function SystemMonitorPanel({ threads, fadeUp }) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={16}
      variants={fadeUp}
      className="rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div
        className="flex items-center justify-between mb-4 font-bold"
        style={{ color: "var(--text-primary)" }}
      >
        <div className="flex gap-2 items-center">
          <TerminalSquare
            size={18}
            style={{ color: "var(--brand-primary)" }}
          />{" "}
          Connection Monitor
        </div>
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-[var(--brand-primary)] uppercase tracking-wider border border-[var(--brand-primary)]">
          SYS.PROCESSLIST
        </div>
      </div>
      <p className="text-xs mb-4 text-[var(--text-secondary)] leading-relaxed">
        Live diagnostic of active queries and processes running directly on
        MySQL Server threadpool.
      </p>
      <div className="space-y-2 max-h-[300px] overflow-y-auto">
        {threads.map((t, i) => (
          <div
            key={i}
            className="p-3 bg-[#020617] border border-slate-800 rounded-xl text-[10px] font-mono text-slate-300"
          >
            <div className="flex justify-between w-full border-b border-slate-800 pb-2 mb-2">
              <span className="text-blue-400 font-bold">
                PID: {t.ID} | {t.USER}
              </span>
              <span
                className={
                  t.TIME > 5 ? "text-rose-500 font-bold" : "text-emerald-500"
                }
              >
                {t.TIME} sec
              </span>
            </div>
            <span className="text-amber-400 opacity-90">
              {t.COMMAND}:{" "}
              {t.INFO
                ? t.INFO.substring(0, 100) + (t.INFO.length > 100 ? "..." : "")
                : "NULL"}
            </span>
            <br />
            {t.STATE && (
              <span className="text-slate-500 mt-2 block ">[{t.STATE}]</span>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}
