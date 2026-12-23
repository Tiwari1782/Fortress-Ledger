import { motion, AnimatePresence } from "framer-motion";
import { Lock, Unlock, PowerOff } from "lucide-react";

export default function AdminModals({
  freezeTarget,
  setFreezeTarget,
  executeFreezeAccount,
  showDefconModal,
  setShowDefconModal,
  isSystemLocked,
  executeDefconProtocol,
}) {
  return (
    <AnimatePresence>
      {/* 1. Account Freeze Modal */}
      {freezeTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="w-full max-w-md p-8 rounded-3xl border shadow-2xl glass"
            style={{
              borderColor: "var(--border-default)",
              background: "var(--bg-card)",
            }}
          >
            <div
              className="flex items-center gap-3 mb-4"
              style={{
                color:
                  freezeTarget.status === "ACTIVE" ? "#e11d48" : "#10b981",
              }}
            >
              {freezeTarget.status === "ACTIVE" ? (
                <Lock size={24} />
              ) : (
                <Unlock size={24} />
              )}
              <h3 className="text-xl font-extrabold">
                Confirm Protocol Execution
              </h3>
            </div>
            <p
              className="text-sm font-medium mb-6 leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              You are about to{" "}
              <strong
                className="font-bold tracking-wide uppercase"
                style={{
                  color:
                    freezeTarget.status === "ACTIVE" ? "#e11d48" : "#10b981",
                }}
              >
                {freezeTarget.status === "ACTIVE" ? "FREEZE" : "UNFREEZE"}
              </strong>{" "}
              the target entity. <br />
              <br />
              <span className="text-xs uppercase tracking-wider opacity-60">
                Target ID:
              </span>
              <br />
              <span
                className="font-mono text-lg"
                style={{ color: "var(--text-primary)" }}
              >
                {freezeTarget.account_no}
              </span>
            </p>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setFreezeTarget(null)}
                className="flex-1 py-3 rounded-xl text-sm font-bold border transition-all hover:bg-slate-800/50"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={executeFreezeAccount}
                className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 flex items-center justify-center gap-2 shadow-lg"
                style={{
                  background:
                    freezeTarget.status === "ACTIVE" ? "#e11d48" : "#10b981",
                }}
              >
                {freezeTarget.status === "ACTIVE" ? (
                  <>
                    <Lock size={16} /> Execute Freeze
                  </>
                ) : (
                  <>
                    <Unlock size={16} /> Execute Unfreeze
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* 2. DEFCON 1 GLOBAL LOCKDOWN MODAL */}
      {showDefconModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-red-950/80 backdrop-blur-md">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 30 }}
            className="w-full max-w-lg p-10 rounded-[2rem] border-2 shadow-[0_0_100px_rgba(225,29,72,0.4)] bg-slate-950"
            style={{ borderColor: "#e11d48" }}
          >
            <div className="flex justify-center mb-6">
              <div className="w-20 h-20 rounded-full bg-rose-500/20 flex items-center justify-center text-rose-500 animate-pulse">
                <PowerOff size={40} />
              </div>
            </div>
            <h3 className="text-3xl font-black text-center text-rose-500 mb-2 uppercase tracking-widest">
              {isSystemLocked ? "Disengage Lockdown" : "Execute Defcon 1"}
            </h3>
            <p className="text-center text-rose-200/70 text-sm font-medium mb-8 px-4 leading-relaxed">
              {isSystemLocked
                ? "Re-initializing central network nodes. This will allow liquidity flow and user authentication to resume normally."
                : "WARNING: This will instantly freeze ALL global liquidity. No entities will be able to process transactions until protocol is reversed."}
            </p>
            <div className="flex flex-col gap-3">
              <button
                onClick={executeDefconProtocol}
                className="w-full py-4 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.02] flex items-center justify-center gap-2 shadow-2xl"
                style={{ background: isSystemLocked ? "#10b981" : "#e11d48" }}
              >
                {isSystemLocked
                  ? "RESTORE NETWORK ACCESS"
                  : "CONFIRM GLOBAL SHUTDOWN"}
              </button>
              <button
                onClick={() => setShowDefconModal(false)}
                className="w-full py-3 rounded-xl text-sm font-bold border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 transition-all"
              >
                ABORT
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
