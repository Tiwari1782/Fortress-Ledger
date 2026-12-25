import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  Link2,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import { NODE_META, STATUS_COLOR, normalizeNode } from "../shared/constants";
import { EmptyWell } from "../shared/StateViews";

function shortHash(h) {
  if (!h) return "—";
  return `${String(h).slice(0, 12)}…${String(h).slice(-6)}`;
}

function CopyHash({ label, value }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      toast.error("Copy failed");
    }
  };
  return (
    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
      <span className="truncate" style={{ color: "var(--text-primary)" }}>
        <span style={{ color: "var(--text-secondary)" }}>{label}:</span> {shortHash(value)}
      </span>
      {value && (
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label}`}
          className="p-1 rounded hover:bg-slate-500/10 shrink-0"
          style={{ color: copied ? "var(--brand-primary)" : "var(--text-secondary)" }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      )}
    </div>
  );
}

export default function AuditChainView({ audit, onRefresh, onViewCase }) {
  const rawEntries = audit?.entries || [];
  const anchor = audit?.anchor || {};
  const [modeFilter, setModeFilter] = useState("real"); // "real" default | "demo" | "all"
  const [expandedRun, setExpandedRun] = useState(null);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifySummary, setVerifySummary] = useState(null);
  const [anchoring, setAnchoring] = useState(false);

  const entries = useMemo(() => {
    return rawEntries.filter((e) => {
      if (modeFilter === "real") return !e.demo;
      if (modeFilter === "demo") return Boolean(e.demo);
      return true;
    });
  }, [rawEntries, modeFilter]);

  const runs = useMemo(() => {
    const map = new Map();
    for (const e of entries) {
      const rid = e.run_id || `row-${e.id}`;
      if (!map.has(rid)) map.set(rid, []);
      map.get(rid).push(e);
    }
    return Array.from(map.entries()).map(([runId, steps]) => {
      const ordered = [...steps].sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id));
      const hasFail = ordered.some((s) => s.status === "failed");
      const hasIncomplete = ordered.some((s) =>
        String(s.decision || "").includes("INCOMPLETE")
      );
      const runResult = hasIncomplete ? "Incomplete" : hasFail ? "Failed" : "Completed";
      const acctMatch = ordered
        .map((s) => `${s.data_ref || ""} ${s.reason || ""}`)
        .join(" ")
        .match(/FL\*{4,}\d{4}|FL\d{6,}/);
      return {
        runId,
        steps: ordered,
        latestAt: ordered[ordered.length - 1]?.created_at,
        account: acctMatch ? acctMatch[0] : "System / eval",
        runResult,
        demo: ordered.every((s) => s.demo),
      };
    });
  }, [entries]);

  const active = selectedEntry || runs[0]?.steps?.[runs[0].steps.length - 1] || null;

  const verifyChain = async () => {
    setVerifying(true);
    try {
      const res = await api.get("/admin/audit-chain-verify");
      setVerifySummary(res.data);
      const st = res.data?.summary?.chain_status;
      if (st === "INTACT") toast.success("Audit chain verified intact.");
      else toast.error(`Tampering detected: ${st}`);
      onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Verification failed");
    } finally {
      setVerifying(false);
    }
  };

  const saveAnchor = async () => {
    setAnchoring(true);
    try {
      await api.post("/admin/ai/audit/anchor");
      toast.success("Saved external anchor copy.");
      onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Anchor update blocked or failed");
    } finally {
      setAnchoring(false);
    }
  };

  const chainBad =
    anchor.status === "DRIFT" || verifySummary?.summary?.chain_status === "COMPROMISED";
  const chainBehind = anchor.status === "MATCH_BEHIND" && !chainBad;
  const plainStatus = chainBad
    ? "Tampering detected"
    : chainBehind
      ? `Verified, saved copy is ${anchor.behind_count || "some"} entries behind`
      : anchor.status === "MATCH"
        ? "Verified"
        : anchor.status === "MISSING"
          ? "Saved copy missing"
          : "Not yet checked";

  const StatusIcon = chainBad ? ShieldAlert : chainBehind ? Shield : ShieldCheck;
  const statusColor = chainBad
    ? "rgb(225, 29, 72)"
    : chainBehind
      ? "rgb(217, 119, 6)"
      : "var(--brand-primary)";

  return (
    <div className="space-y-4">
      {/* Integrity banner (separated cleanly from run results) */}
      <div
        className="p-5 rounded-3xl border glass flex flex-wrap items-center justify-between gap-4"
        style={{
          borderColor: "var(--border-default)",
          borderLeftWidth: "4px",
          borderLeftColor: statusColor,
        }}
      >
        <div className="flex items-start gap-3 min-w-[220px] flex-1">
          <StatusIcon size={24} style={{ color: statusColor }} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold text-sm flex items-center gap-2 flex-wrap" style={{ color: "var(--text-primary)" }}>
              Chain integrity: {plainStatus}
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border"
                style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                <Link2 size={10} /> Append-only SHA-256
              </span>
            </p>
            <p className="text-[11px] mt-1" style={{ color: "var(--text-secondary)" }}>
              Last checked:{" "}
              {anchor.checked_at ? new Date(anchor.checked_at).toLocaleString() : "—"} · External file:{" "}
              <span className="font-mono">{anchor.anchor_file || "audit_tip.json"}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={verifyChain}
            disabled={verifying}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 hover:opacity-90 ai-btn-press disabled:opacity-50"
            style={{ background: "var(--brand-primary)" }}
          >
            <RefreshCw size={13} className={verifying ? "animate-spin" : ""} /> Verify Chain
          </button>
          <button
            type="button"
            onClick={saveAnchor}
            disabled={anchoring}
            className="px-3.5 py-2 rounded-xl border text-xs font-bold ai-btn-press disabled:opacity-50"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            {anchoring ? "Checking…" : "Save Anchor Copy"}
          </button>
        </div>
      </div>

      {/* Filter Real / Demo + skipped-ID explanation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {["real", "demo", "all"].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setModeFilter(m);
                setExpandedRun(null);
                setSelectedEntry(null);
              }}
              className="px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ai-btn-press"
              style={
                modeFilter === m
                  ? { background: "var(--brand-primary)", borderColor: "var(--brand-primary)", color: "#fff" }
                  : { background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }
              }
            >
              {m}
            </button>
          ))}
        </div>
        <p className="inline-flex items-center gap-1 text-[11px]" style={{ color: "var(--text-secondary)" }}>
          <Info size={12} /> Gaps in block #s are normal: PostgreSQL sequences advance on rolled-back writes (chain links remain intact).
        </p>
      </div>

      {runs.length === 0 ? (
        <EmptyWell
          title={`No ${modeFilter} audit runs found`}
          description="Run a live investigation or switch the filter to All / Demo."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Grouped run list (independent scroll) */}
          <div
            className="lg:col-span-3 p-4 rounded-3xl border glass lg:h-[580px] overflow-y-auto space-y-2.5"
            style={{ borderColor: "var(--border-default)" }}
          >
            {runs.map((run) => {
              const isOpen = expandedRun === run.runId;
              const resultCls =
                run.runResult === "Completed"
                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  : run.runResult === "Incomplete"
                    ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                    : "bg-rose-500/12 text-rose-600 dark:text-rose-400";
              return (
                <div
                  key={run.runId}
                  className="rounded-2xl border overflow-hidden"
                  style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedRun(isOpen ? null : run.runId)}
                    className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-500/5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        <span className="font-mono">{run.account}</span>
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${resultCls}`}>
                          {run.runResult}
                        </span>
                        {run.demo && (
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-500/15" style={{ color: "var(--text-secondary)" }}>
                            Demo
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                        {run.steps.length} steps · {run.latestAt ? new Date(run.latestAt).toLocaleString() : "—"}
                      </p>
                    </div>
                    <ChevronDown size={14} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} style={{ color: "var(--text-secondary)" }} />
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 space-y-1.5 border-t" style={{ borderColor: "var(--border-default)" }}>
                      {run.steps.map((st) => {
                        const isSel = active?.id === st.id;
                        const fail = st.status === "failed";
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setSelectedEntry(st)}
                            className="w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left text-xs"
                            style={{
                              background: isSel ? "var(--bg-card)" : "transparent",
                              borderColor: isSel ? "var(--brand-primary)" : "var(--border-default)",
                            }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded text-white shrink-0"
                                style={{ background: fail ? STATUS_COLOR.failed : "var(--brand-primary)" }}
                              >
                                #{st.id}
                              </span>
                              <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                                {st.action}
                              </span>
                            </div>
                            {fail ? <X size={13} className="text-rose-500 shrink-0" /> : <Check size={13} style={{ color: "var(--brand-primary)" }} className="shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Detail panel (side-by-side independent scroll) */}
          <div
            className="lg:col-span-2 p-5 rounded-3xl border glass lg:h-[580px] overflow-y-auto space-y-3"
            style={{ borderColor: "var(--border-default)" }}
          >
            {active ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-base" style={{ color: "var(--text-primary)" }}>
                    Block <span className="font-mono">#{active.id}</span>
                  </h3>
                  {onViewCase && (
                    <button
                      type="button"
                      onClick={onViewCase}
                      className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                      style={{ color: "var(--brand-primary)" }}
                    >
                      View case <ExternalLink size={11} />
                    </button>
                  )}
                </div>
                {[
                  ["Who", NODE_META[normalizeNode(active.node)]?.label || active.node],
                  ["Action", active.action],
                  ["Tool", active.tool ? `${active.tool} (${active.duration_ms}ms)` : "None"],
                  ["Data Ref", active.data_ref || "—"],
                  ["Stated Reason", active.reason || "—"],
                  ["Model & Prompt", `${active.model_version}, ${active.prompt_version}`],
                  ["Timestamp", active.created_at ? new Date(active.created_at).toLocaleString() : "—"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>{k}</p>
                    <p className="text-xs break-words" style={{ color: "var(--text-primary)" }}>{v}</p>
                  </div>
                ))}
                <div
                  className="p-3 rounded-xl border space-y-1.5"
                  style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
                >
                  <CopyHash label="prev" value={active.prev_hash || "GENESIS"} />
                  <CopyHash label="hash" value={active.chain_hash} />
                  <CopyHash label="saved" value={anchor.file_hash} />
                </div>
              </>
            ) : (
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Expand a run and select a block to inspect details.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
