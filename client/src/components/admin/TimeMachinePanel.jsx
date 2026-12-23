import { motion } from "framer-motion";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { History, Activity } from "lucide-react";

export default function TimeMachinePanel({
  timeMachineForm,
  setTimeMachineForm,
  handleTimeMachine,
  tmLoading,
  timeMachineResult,
  fadeUp,
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={15}
      variants={fadeUp}
      className="rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div
        className="flex items-center gap-2 mb-4 font-bold"
        style={{ color: "var(--text-primary)" }}
      >
        <History size={18} style={{ color: "var(--brand-primary)" }} />{" "}
        Temporal Point-In-Time
      </div>
      <p className="text-xs mb-4 text-[var(--text-secondary)] leading-relaxed">
        Queries JSON diffs backwards in{" "}
        <span className="font-mono text-[var(--brand-primary)]">
          audit_logs
        </span>{" "}
        to reverse-engineer exact historical balance state.
      </p>
      <form onSubmit={handleTimeMachine} className="space-y-3 mb-4">
        <input
          required
          value={timeMachineForm.account_no}
          onChange={(e) =>
            setTimeMachineForm({
              ...timeMachineForm,
              account_no: e.target.value,
            })
          }
          type="text"
          placeholder="Account No"
          className="w-full p-3 text-xs font-mono rounded-xl bg-[var(--bg-base)] border border-[var(--border-default)] outline-[var(--brand-primary)] text-[var(--text-primary)] focus:ring-1 focus:ring-[var(--brand-primary)]"
        />

        {/* Custom Date Picker to replace native browser popups */}
        <DatePicker
          required
          selected={
            timeMachineForm.target_time
              ? new Date(timeMachineForm.target_time)
              : null
          }
          onChange={(date) =>
            setTimeMachineForm({
              ...timeMachineForm,
              target_time: date ? date.toISOString() : "",
            })
          }
          showTimeSelect
          timeFormat="h:mm aa"
          timeIntervals={15}
          dateFormat="MMMM d, yyyy h:mm aa"
          placeholderText="Select exact historical time..."
          className="w-full p-3 text-xs font-mono rounded-xl bg-[var(--bg-base)] border border-[var(--border-default)] outline-none text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--brand-primary)] transition-all hover:border-[var(--brand-primary)]"
          wrapperClassName="w-full custom-datepicker-wrapper"
        />

        <button
          type="submit"
          disabled={tmLoading}
          className="w-full py-3 mt-2 bg-[var(--brand-primary)] hover:opacity-90 transition-opacity text-white text-xs font-bold rounded-xl shadow-[0_4px_14px_0_rgba(5,150,105,0.39)] flex justify-center items-center gap-2"
        >
          {tmLoading ? (
            <Activity size={14} className="animate-spin" />
          ) : (
            <History size={14} />
          )}{" "}
          {tmLoading ? "Reversing Time Diffs..." : "Reconstruct Balance"}
        </button>
      </form>
      {timeMachineResult && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-4 border border-[var(--brand-primary)] bg-emerald-500/10 rounded-xl"
        >
          <p className="text-[10px] uppercase tracking-wider text-[var(--brand-primary)] font-bold mb-1">
            State @ {new Date(timeMachineResult.at_time).toLocaleString()}
          </p>
          <p className="text-3xl font-mono font-black mt-2 text-[var(--text-primary)] shimmer-text">
            ${parseFloat(timeMachineResult.reconstructed_balance).toFixed(2)}
          </p>
        </motion.div>
      )}
    </motion.div>
  );
}
