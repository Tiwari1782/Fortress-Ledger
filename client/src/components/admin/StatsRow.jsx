import { motion } from "framer-motion";
import { Vault, Users, Cpu, Server, Wifi } from "lucide-react";

export default function StatsRow({ stats, isSystemLocked, fadeUp }) {
  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8 transition-opacity duration-700 ${isSystemLocked ? "opacity-50" : "opacity-100"}`}
    >
      <motion.div
        initial="hidden"
        animate="visible"
        custom={1}
        variants={fadeUp}
        className="p-6 rounded-3xl border glass lg:col-span-2 flex items-center gap-6"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg"
          style={{ background: "var(--brand-primary)" }}
        >
          <Vault size={28} />
        </div>
        <div>
          <p
            className="text-xs font-bold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            Total System Liquidity
          </p>
          <p className="text-3xl font-extrabold font-mono shimmer-text mt-1">
            $
            {parseFloat(stats.total_liquidity || 0).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </p>
        </div>
      </motion.div>
      <motion.div
        initial="hidden"
        animate="visible"
        custom={2}
        variants={fadeUp}
        className="p-6 rounded-3xl border glass flex items-center gap-4"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg"
          style={{ background: "var(--text-primary)" }}
        >
          <Users size={24} />
        </div>
        <div>
          <p
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            Active Nodes
          </p>
          <p
            className="text-2xl font-extrabold font-mono"
            style={{ color: "var(--text-primary)" }}
          >
            {stats.active_accounts}
          </p>
        </div>
      </motion.div>
      <motion.div
        initial="hidden"
        animate="visible"
        custom={3}
        variants={fadeUp}
        className="p-6 rounded-3xl border glass flex flex-col justify-center gap-2"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div
          className="flex justify-between items-center text-xs font-bold"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="flex items-center gap-1">
            <Cpu size={14} /> DB Load
          </span>{" "}
          <span
            style={{
              color: isSystemLocked ? "#e11d48" : "var(--brand-primary)",
            }}
          >
            {isSystemLocked ? "0%" : "12%"}
          </span>
        </div>
        <div
          className="flex justify-between items-center text-xs font-bold"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="flex items-center gap-1">
            <Server size={14} /> Latency
          </span>{" "}
          <span
            style={{
              color: isSystemLocked ? "#e11d48" : "var(--brand-primary)",
            }}
          >
            {isSystemLocked ? "ERR" : "8ms"}
          </span>
        </div>
        <div
          className="flex justify-between items-center text-xs font-bold"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="flex items-center gap-1">
            <Wifi size={14} /> Network
          </span>{" "}
          <span
            style={{
              color: isSystemLocked ? "#e11d48" : "var(--brand-primary)",
            }}
          >
            {isSystemLocked ? "OFFLINE" : "Stable"}
          </span>
        </div>
      </motion.div>
    </div>
  );
}
