import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  History,
  Lock,
  Wrench,
  X,
} from "lucide-react";
import api from "../../../api/axios";
import StyledSelect from "../shared/StyledSelect";
import ApprovalEvidence from "./ApprovalEvidence";
import {
  RISK_STYLES,
  buildFlagBullets,
  extractRiskLevel,
  formatShortTime,
  friendlyToolName,
  humanizeActionTitle,
  isAlreadyFrozen,
  maskUuids,
  parseEvidence,
} from "./approvalHelpers";

export default function ApprovalCard({
  group,
  busyId,
  onDecide,
  onViewRun,
  onCloseMobile,
}) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [confirming, setConfirming] = useState(null);
  const [note, setNote] = useState("");
  const [stampedMap, setStampedMap] = useState({});
  const [toolSteps, setToolSteps] = useState([]);
  const [stepsLoading, setStepsLoading] = useState(false);
  const [openStepIdx, setOpenStepIdx] = useState(null);

  useEffect(() => {
    setSelectedIdx(0);
    setConfirming(null);
    setNote("");
  }, [group?.key]);

  const item = group?.history?.[selectedIdx] || group?.latest;

  useEffect(() => {
    let alive = true;
    if (!item?.run_id) {
      setToolSteps([]);
      return undefined;
    }
    setStepsLoading(true);
    api
      .get(`/admin/ai/runs/${item.run_id}/events`)
      .then((res) => {
        if (!alive) return;
        const rows = (res.data || []).filter(
          (e) => e.tool && !["list_tools", "llm_report", "rbac_approval"].includes(e.tool)
        );
        setToolSteps(rows);
      })
      .catch(() => {
        if (alive) setToolSteps([]);
      })
      .finally(() => {
        if (alive) setStepsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [item?.run_id]);

  if (!item) return null;

  const risk = extractRiskLevel(item.stated_reason);
  const riskStyle = RISK_STYLES[risk] || RISK_STYLES.UNKNOWN;
  const { raised, checkedZero, neutral, loopPath } = parseEvidence(item.evidence);
  const bullets = buildFlagBullets(item);
  const title = humanizeActionTitle(item.action_type);
  const frozen = isAlreadyFrozen(item);
  const currentStatus = stampedMap[item.id] || item.status;
  const busy = busyId === item.id;
  const historyOptions = group.history.map((h, i) => ({
    value: String(i),
    label: i === 0 ? `Latest (${h.outdated ? "outdated" : h.status.toLowerCase()})` : `Run #${group.count - i} (${h.outdated ? "outdated" : h.status.toLowerCase()})`,
  }));

  const statusBadgeCls =
    currentStatus === "APPROVED"
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : currentStatus === "REJECTED"
        ? "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400"
        : "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400";

  const handleConfirm = async () => {
    if (!confirming) return;
    const decision = confirming;
    const ok = await onDecide(
      item.id,
      decision,
      note.trim() || `Reviewed in AI Command Center (${decision})`
    );
    if (ok) {
      setStampedMap((m) => ({ ...m, [item.id]: decision }));
      setConfirming(null);
      setNote("");
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Subtle skeuomorphic file-folder tab */}
      <div className="flex items-end justify-between gap-2 pl-2">
        <div
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-t-lg border border-b-0 text-[11px] font-mono font-bold"
          style={{
            background: "var(--bg-card)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
            marginBottom: "-1px",
            zIndex: 2,
          }}
        >
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Back to queue"
              className="lg:hidden mr-1 p-0.5 rounded hover:bg-slate-500/10"
            >
              <ArrowLeft size={14} />
            </button>
          )}
          CASE {item.target_masked}
        </div>
        {group.count > 1 && (
          <div className="pb-1">
            <StyledSelect
              ariaLabel="Proposal history"
              value={String(selectedIdx)}
              onChange={(v) => {
                setSelectedIdx(Number(v));
                setConfirming(null);
              }}
              prefixIcon={History}
              options={historyOptions.map((o, i) => ({
                ...o,
                label: i === 0 ? `History (${group.count}) · Latest` : o.label,
              }))}
            />
          </div>
        )}
      </div>

      {/* Main case-file sheet with thin STRAIGHT left risk strip */}
      <div
        className="relative flex flex-col flex-1 rounded-b-2xl rounded-tr-2xl border glass overflow-hidden"
        style={{
          borderColor: "var(--border-default)",
          boxShadow: "0 14px 30px -22px rgba(15, 23, 42, 0.35), inset 0 1px 0 rgba(255,255,255,0.22)",
        }}
      >
        <div
          className="absolute left-0 top-0 bottom-0 w-[4px]"
          style={{ background: item.outdated ? "#94a3b8" : riskStyle.edge }}
        />

        {/* Scrollable content body */}
        <div className="flex-1 overflow-y-auto p-5 pl-6 space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-default)" }}>
            <div>
              <h3 className="text-base font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
                {title}
              </h3>
              <p className="text-[11px] mt-0.5 flex flex-wrap items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                <span className="font-mono font-semibold">{item.target_masked}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} /> {formatShortTime(item.created_at)}
                </span>
                {item.demo && <span>· Demo</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {frozen && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  <Lock size={10} /> Account already frozen
                </span>
              )}
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${riskStyle.badgeCls}`}>
                {riskStyle.label}
              </span>
              {item.outdated && (
                <span
                  title={item.outdated_reason || "Outdated proposal"}
                  className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-slate-400/40 bg-slate-500/10 text-slate-600 dark:text-slate-300"
                >
                  Outdated
                </span>
              )}
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${statusBadgeCls}`}>
                {currentStatus}
              </span>
            </div>
          </div>

          {/* Why it was flagged (2-3 crisp bullets) */}
          <section>
            <h4 className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
              Why it was flagged
            </h4>
            <ul className="space-y-1.5">
              {bullets.map((b, i) => (
                <li
                  key={i}
                  className="text-xs leading-relaxed flex items-start gap-2"
                  style={{ color: "var(--text-primary)" }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                    style={{ background: item.outdated ? "#94a3b8" : riskStyle.edge }}
                  />
                  <span>{maskUuids(b)}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Evidence signal tiles & money loop */}
          <section>
            <ApprovalEvidence
              raised={raised}
              checkedZero={checkedZero}
              neutral={neutral}
              loopPath={loopPath}
            />
          </section>

          {/* Tool timeline */}
          <section>
            <h4 className="text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
              <Wrench size={11} /> Agent tool timeline
            </h4>
            {stepsLoading ? (
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>Loading steps…</p>
            ) : toolSteps.length === 0 ? (
              <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                No tool calls recorded for this run.
              </p>
            ) : (
              <ol className="space-y-1.5">
                {toolSteps.slice(0, 8).map((st, idx) => {
                  const isOpen = openStepIdx === idx;
                  const ok = st.status !== "failed";
                  return (
                    <li
                      key={`${st.seq}-${idx}`}
                      className="rounded-xl border px-3 py-2 text-xs"
                      style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenStepIdx(isOpen ? null : idx)}
                        className="w-full flex items-center justify-between gap-2 text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-white ${
                              ok ? "bg-emerald-600" : "bg-rose-600"
                            }`}
                          >
                            {ok ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
                          </span>
                          <span className="font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                            {friendlyToolName(st.tool)}
                          </span>
                          <span className="hidden sm:inline truncate text-[11px]" style={{ color: "var(--text-secondary)" }}>
                            {maskUuids(st.action)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[10px]" style={{ color: "var(--text-secondary)" }}>
                            {st.duration_ms}ms
                          </span>
                          <ChevronDown
                            size={12}
                            className={`transition-transform ${isOpen ? "rotate-180" : ""}`}
                            style={{ color: "var(--text-secondary)" }}
                          />
                        </div>
                      </button>
                      {isOpen && (
                        <div className="mt-2 pt-2 border-t text-[11px] space-y-1" style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                          <p>
                            Raw tool: <span className="font-mono font-bold" style={{ color: "var(--text-primary)" }}>{st.tool}</span>
                          </p>
                          <p>{maskUuids(st.reason || st.action)}</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* Rubber-stamp overlay after decision */}
          <AnimatePresence>
            {stampedMap[item.id] && (
              <motion.div
                initial={{ scale: 1.9, opacity: 0, rotate: -18 }}
                animate={{ scale: 1, opacity: 1, rotate: -8 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 280, damping: 18 }}
                className={`pointer-events-none select-none inline-flex px-3.5 py-1 rounded border-2 font-black text-xs tracking-[0.22em] uppercase ${
                  stampedMap[item.id] === "APPROVED"
                    ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 dark:border-emerald-400"
                    : "border-rose-600 text-rose-600 dark:text-rose-400 dark:border-rose-400"
                }`}
              >
                {stampedMap[item.id]}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Confirmation drawer with note */}
          <AnimatePresence>
            {confirming && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{
                    background: "var(--bg-base)",
                    borderColor: confirming === "APPROVED" ? "rgba(5,150,105,0.45)" : "rgba(225,29,72,0.45)",
                  }}
                >
                  <label className="block text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                    Confirm {confirming === "APPROVED" ? "approval" : "rejection"} — optional note
                  </label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Reviewer context for append-only audit trail..."
                    className="w-full rounded-lg border p-2 text-xs focus:outline-none focus:ring-2"
                    style={{
                      background: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirm}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 ai-btn-press disabled:opacity-50 ${
                        confirming === "APPROVED" ? "hover:opacity-90" : "bg-rose-600 hover:bg-rose-500"
                      }`}
                      style={confirming === "APPROVED" ? { background: "var(--brand-primary)" } : undefined}
                    >
                      <Check size={13} /> Confirm
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setConfirming(null);
                        setNote("");
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold border hover:opacity-85 ai-btn-press"
                      style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sticky bottom bar */}
        <div
          className="sticky bottom-0 px-5 pl-6 py-3 border-t space-y-1.5"
          style={{ background: "var(--bg-card)", borderColor: "var(--border-default)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {currentStatus === "PENDING" ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming("APPROVED")}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 hover:opacity-95 ai-btn-press disabled:opacity-50"
                  style={{
                    background: "var(--brand-primary)",
                    boxShadow: "0 2px 0 rgba(4, 120, 87, 0.85)",
                  }}
                >
                  <Check size={14} /> Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming("REJECTED")}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold border border-rose-500/55 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-1.5 ai-btn-press disabled:opacity-50"
                >
                  <X size={14} /> Reject
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
                <Clock size={12} /> Decided {formatShortTime(item.decided_at)}
              </span>
            )}

            {item.run_id && onViewRun && (
              <button
                type="button"
                onClick={() => onViewRun(item.run_id)}
                className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                style={{ color: "var(--brand-primary)" }}
              >
                View investigation <ExternalLink size={12} />
              </button>
            )}
          </div>
          {currentStatus === "PENDING" && (
            <p className="text-[10px]" style={{ color: "var(--text-secondary)" }}>
              Approve logs this case for analyst review only — no funds are moved or accounts frozen.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
