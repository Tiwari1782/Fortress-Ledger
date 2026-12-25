import { motion } from "framer-motion";
import {
  Cog,
  FileText,
  Orbit,
  ScanLine,
  ShieldCheck,
} from "lucide-react";

/**
 * Animated gate icons respecting reduced motion:
 * - input: shield scan
 * - agents: orbiting dots
 * - tools: turning gear + document
 * - guardrails: laser check sweep
 * - report: writing page lines
 */
export default function GateIcon({ stageId, state, color, reduced = false }) {
  const active = state === "working" && !reduced;

  if (stageId === "input") {
    return (
      <div className="relative w-9 h-9 rounded-xl flex items-center justify-center overflow-hidden border"
        style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color }}>
        <ShieldCheck size={18} />
        {active && (
          <motion.span
            className="absolute inset-x-1 h-0.5 rounded-full"
            style={{ background: color }}
            animate={{ y: [-12, 12, -12] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
      </div>
    );
  }

  if (stageId === "agents") {
    return (
      <div className="relative w-9 h-9 rounded-xl flex items-center justify-center border"
        style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color }}>
        <Orbit size={18} />
        {active && (
          <motion.span
            className="absolute inset-1 rounded-full border border-dashed"
            style={{ borderColor: color }}
            animate={{ rotate: 360 }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
          />
        )}
      </div>
    );
  }

  if (stageId === "tools") {
    return (
      <div className="relative w-9 h-9 rounded-xl flex items-center justify-center border"
        style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color }}>
        <FileText size={16} className="opacity-75" />
        <motion.span
          className="absolute -bottom-0.5 -right-0.5 rounded-full p-0.5"
          style={{ background: "var(--bg-card)", color }}
          animate={active ? { rotate: 360 } : { rotate: 0 }}
          transition={active ? { duration: 2, repeat: Infinity, ease: "linear" } : undefined}
        >
          <Cog size={12} />
        </motion.span>
      </div>
    );
  }

  if (stageId === "guardrails") {
    return (
      <div className="relative w-9 h-9 rounded-xl flex items-center justify-center overflow-hidden border"
        style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color }}>
        <ScanLine size={18} />
        {active && (
          <motion.span
            className="absolute inset-y-1 w-0.5 opacity-80"
            style={{ background: color }}
            animate={{ x: [-12, 12, -12] }}
            transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
      </div>
    );
  }

  // report: writing page
  return (
    <div className="relative w-9 h-9 rounded-xl flex flex-col items-start justify-center gap-1 px-2 border"
      style={{ background: "var(--bg-card)", borderColor: "var(--border-default)" }}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="h-0.5 rounded-full"
          style={{ background: color }}
          initial={false}
          animate={
            active
              ? { width: ["20%", i === 2 ? "65%" : "100%", "20%"] }
              : { width: i === 2 ? "65%" : "100%" }
          }
          transition={
            active
              ? { duration: 1.6, delay: i * 0.2, repeat: Infinity, ease: "easeInOut" }
              : undefined
          }
        />
      ))}
    </div>
  );
}
