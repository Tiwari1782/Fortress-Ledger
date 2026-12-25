import { motion } from "framer-motion";
import { Lock, RefreshCw, ShieldAlert, ShieldCheck, Unlink } from "lucide-react";
import { prefersReducedMotion } from "../shared/timings";

export default function VaultHero({
  anchor,
  verifySummary,
  verifying,
  anchoring,
  stats,
  onVerify,
  onSaveAnchor,
}) {
  const reduced = prefersReducedMotion();
  const chainBad =
    anchor?.status === "DRIFT" || verifySummary?.summary?.chain_status === "COMPROMISED";
  const chainBehind = anchor?.status === "MATCH_BEHIND" && !chainBad;
  const plainStatus = chainBad
    ? "Tampering detected"
    : chainBehind
      ? `Verified, saved copy is ${anchor?.behind_count ?? 0} ${anchor?.behind_count === 1 ? "entry" : "entries"} behind`
      : anchor?.status === "MATCH"
        ? "Verified"
        : anchor?.status === "MISSING"
          ? "Saved copy missing"
          : "Not yet checked";

  const color = chainBad
    ? "rgb(225, 29, 72)"
    : chainBehind
      ? "rgb(217, 119, 6)"
      : "var(--brand-primary)";

  const SealIcon = chainBad ? Unlink : chainBehind ? ShieldAlert : verifying ? Lock : ShieldCheck;

  return (
    <div
      className="p-5 sm:p-6 rounded-3xl border glass flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      style={{
        borderColor: "var(--border-default)",
        boxShadow: "0 14px 30px -22px rgba(15, 23, 42, 0.35), inset 0 1px 0 rgba(255,255,255,0.22)",
      }}
    >
      {/* Vault Seal + Status */}
      <div className="flex items-center gap-4 min-w-0">
        <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
          <motion.div
            className="absolute inset-0 rounded-full border-2 border-dashed"
            style={{ borderColor: color, opacity: verifying ? 0.95 : 0.35 }}
            animate={verifying && !reduced ? { rotate: 360 } : { rotate: 0 }}
            transition={verifying && !reduced ? { duration: 1.8, repeat: Infinity, ease: "linear" } : undefined}
          />
          <div
            className="w-12 h-12 rounded-full border flex items-center justify-center shadow-inner"
            style={{
              background: "var(--bg-base)",
              borderColor: color,
              color,
              boxShadow: "inset 0 2px 6px rgba(15, 23, 42, 0.14)",
            }}
          >
            <SealIcon size={22} />
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
            Evidence Vault · Append-Only SHA-256
          </p>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate" style={{ color: "var(--text-primary)" }}>
            {verifying ? "Verifying chain…" : plainStatus}
          </h2>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Last checked:{" "}
            <span className="font-mono font-semibold">
              {anchor?.checked_at ? new Date(anchor.checked_at).toLocaleString() : "Not yet checked"}
            </span>
          </p>
        </div>
      </div>

      {/* Stats + actions */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-4 text-center px-3 py-2 rounded-2xl border" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
          <div>
            <p className="text-base font-extrabold font-mono leading-none" style={{ color: "var(--text-primary)" }}>{stats.entries}</p>
            <p className="text-[9px] font-bold uppercase tracking-wider mt-1" style={{ color: "var(--text-secondary)" }}>Entries</p>
          </div>
          <div>
            <p className="text-base font-extrabold font-mono leading-none" style={{ color: "var(--text-primary)" }}>{stats.runs}</p>
            <p className="text-[9px] font-bold uppercase tracking-wider mt-1" style={{ color: "var(--text-secondary)" }}>Runs</p>
          </div>
          <div>
            <p className="text-base font-extrabold font-mono leading-none" style={{ color: stats.failures > 0 ? "rgb(225, 29, 72)" : "var(--brand-primary)" }}>{stats.failures}</p>
            <p className="text-[9px] font-bold uppercase tracking-wider mt-1" style={{ color: "var(--text-secondary)" }}>Failures</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onVerify}
            disabled={verifying}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 hover:opacity-90 ai-btn-press disabled:opacity-50"
            style={{ background: "var(--brand-primary)" }}
          >
            <RefreshCw size={13} className={verifying ? "animate-spin" : ""} />
            {verifying ? "Checking…" : "Verify Vault"}
          </button>
          <button
            type="button"
            onClick={onSaveAnchor}
            disabled={anchoring || verifying}
            className="px-3.5 py-2 rounded-xl border text-xs font-bold ai-btn-press disabled:opacity-50"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            {anchoring ? "Saving…" : "Save Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}
