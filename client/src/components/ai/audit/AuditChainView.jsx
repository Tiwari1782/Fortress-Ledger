import { useEffect, useMemo, useState } from "react";
import { Folder, Search } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import { EmptyWell } from "../shared/StateViews";
import StyledSelect from "../shared/StyledSelect";
import { prefersReducedMotion } from "../shared/timings";
import VaultHero from "./VaultHero";
import AuditRunChain from "./AuditRunChain";
import AuditBlockCard from "./AuditBlockCard";

export default function AuditChainView({ audit, onRefresh, onViewCase }) {
  const rawEntries = audit?.entries || [];
  const anchor = audit?.anchor || {};

  const [modeFilter, setModeFilter] = useState("real");
  const [resultFilter, setResultFilter] = useState("ALL");
  const [toolFilter, setToolFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifySummary, setVerifySummary] = useState(null);
  const [litCount, setLitCount] = useState(0);
  const [anchoring, setAnchoring] = useState(false);

  const toolsAvailable = useMemo(() => {
    const s = new Set();
    for (const e of rawEntries) if (e.tool) s.add(e.tool);
    return Array.from(s).sort();
  }, [rawEntries]);

  const runs = useMemo(() => {
    const modeRows = rawEntries.filter((e) => {
      if (modeFilter === "real") return !e.demo;
      if (modeFilter === "demo") return Boolean(e.demo);
      return true;
    });
    const map = new Map();
    for (const e of modeRows) {
      const rid = e.run_id || `row-${e.id}`;
      if (!map.has(rid)) map.set(rid, []);
      map.get(rid).push(e);
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.entries())
      .map(([runId, steps]) => {
        const ordered = [...steps].sort((a, b) => (a.seq ?? a.id) - (b.seq ?? b.id));
        const hasFail = ordered.some((s) => s.status === "failed");
        const hasIncomplete = ordered.some((s) => String(s.decision || "").includes("INCOMPLETE"));
        const runResult = hasIncomplete ? "Incomplete" : hasFail ? "Failed" : "Completed";
        const acctMatch = ordered
          .map((s) => `${s.data_ref || ""} ${s.reason || ""}`)
          .join(" ")
          .match(/FL\*{4,}\d{4}|FL\d{6,}/);
        const totalMs = ordered.reduce((sum, s) => sum + (Number(s.duration_ms) || 0), 0);
        const model = ordered.find((s) => s.model_version)?.model_version || "—";
        const tools = ordered.map((s) => s.tool).filter(Boolean);
        return {
          runId,
          steps: ordered,
          latestAt: ordered[ordered.length - 1]?.created_at,
          account: acctMatch ? acctMatch[0] : "System / eval",
          runResult,
          totalMs,
          model,
          tools,
          demo: ordered.every((s) => s.demo),
        };
      })
      .filter((r) => {
        if (resultFilter !== "ALL" && r.runResult !== resultFilter) return false;
        if (toolFilter !== "ALL" && !r.tools.includes(toolFilter)) return false;
        if (q) {
          const hay = `${r.account} ${r.model} ${r.runResult} ${r.tools.join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [rawEntries, modeFilter, resultFilter, toolFilter, search]);

  const activeRun = runs.find((r) => r.runId === selectedRunId) || runs[0] || null;
  const activeBlock = useMemo(() => {
    if (!activeRun) return null;
    const found = activeRun.steps.find((s) => s.id === selectedBlockId);
    return found || activeRun.steps[activeRun.steps.length - 1] || null;
  }, [activeRun, selectedBlockId]);

  useEffect(() => {
    if (!verifying || !activeRun) return undefined;
    if (litCount >= activeRun.steps.length) return undefined;
    const delay = prefersReducedMotion() ? 0 : 120;
    const t = setTimeout(() => setLitCount((n) => n + 1), delay);
    return () => clearTimeout(t);
  }, [verifying, litCount, activeRun]);

  const verifyChain = async () => {
    setVerifying(true);
    setLitCount(0);
    try {
      const res = await api.get("/admin/audit-chain-verify");
      setVerifySummary(res.data);
      const st = res.data?.summary?.chain_status;
      if (st === "INTACT") toast.success("Evidence vault verified intact.");
      else toast.error(`Tampering detected: ${st}`);
      onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Verification failed");
    } finally {
      setTimeout(() => setVerifying(false), prefersReducedMotion() ? 0 : 500);
    }
  };

  const saveAnchor = async () => {
    setAnchoring(true);
    try {
      await api.post("/admin/ai/audit/anchor");
      toast.success("External anchor copy updated.");
      onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Anchor update blocked");
    } finally {
      setAnchoring(false);
    }
  };

  const stats = {
    entries: rawEntries.length,
    runs: runs.length,
    failures: runs.filter((r) => r.runResult === "Failed").length,
  };

  return (
    <div className="space-y-4">
      <VaultHero
        anchor={anchor}
        verifySummary={verifySummary}
        verifying={verifying}
        anchoring={anchoring}
        stats={stats}
        onVerify={verifyChain}
        onSaveAnchor={saveAnchor}
      />

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px] max-w-[280px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" style={{ color: "var(--text-secondary)" }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search account, model, tool…"
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          />
        </div>
        <StyledSelect
          ariaLabel="Real or Demo runs"
          value={modeFilter}
          onChange={(v) => { setModeFilter(v); setSelectedRunId(null); setSelectedBlockId(null); }}
          options={[
            { value: "real", label: "Real runs", dot: "bg-emerald-500" },
            { value: "demo", label: "Demo runs", dot: "bg-amber-500" },
            { value: "all", label: "All runs" },
          ]}
        />
        <StyledSelect
          ariaLabel="Filter by run result"
          value={resultFilter}
          onChange={setResultFilter}
          options={[
            { value: "ALL", label: "All results" },
            { value: "Completed", label: "Completed", dot: "bg-emerald-500" },
            { value: "Failed", label: "Failed", dot: "bg-rose-500" },
            { value: "Incomplete", label: "Incomplete", dot: "bg-amber-500" },
          ]}
        />
        <StyledSelect
          ariaLabel="Filter by tool"
          value={toolFilter}
          onChange={setToolFilter}
          options={[
            { value: "ALL", label: "All tools" },
            ...toolsAvailable.slice(0, 12).map((t) => ({ value: t, label: t })),
          ]}
        />
      </div>

      {runs.length === 0 ? (
        <EmptyWell
          title={`No ${modeFilter} audit runs found`}
          description="Run a live investigation or adjust your search/filters."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Compact Run Folders */}
          <div
            className="lg:col-span-4 rounded-2xl border p-2 space-y-1.5 lg:h-[640px] max-h-[640px] overflow-y-auto"
            style={{
              background: "var(--bg-base)",
              borderColor: "var(--border-default)",
              boxShadow: "inset 0 2px 6px rgba(15, 23, 42, 0.08)",
            }}
          >
            {runs.map((run) => {
              const isSel = activeRun?.runId === run.runId;
              return (
                <button
                  key={run.runId}
                  type="button"
                  onClick={() => {
                    setSelectedRunId(run.runId);
                    setSelectedBlockId(run.steps[run.steps.length - 1]?.id || null);
                  }}
                  className="w-full text-left p-3 rounded-xl border transition-all space-y-1.5 ai-btn-press"
                  style={{
                    background: isSel ? "var(--bg-card)" : "transparent",
                    borderColor: isSel ? "var(--brand-primary)" : "transparent",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      <Folder size={13} style={{ color: isSel ? "var(--brand-primary)" : "var(--text-secondary)" }} />
                      {run.account}
                    </span>
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                        run.runResult === "Completed"
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : run.runResult === "Incomplete"
                            ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                            : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {run.runResult}
                    </span>
                  </div>
                  {/* Mini colored step-dot strip */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {run.steps.slice(0, 14).map((st) => (
                      <span
                        key={st.id}
                        className="w-2 h-2 rounded-full"
                        style={{
                          background:
                            st.status === "failed"
                              ? "rgb(225, 29, 72)"
                              : "var(--brand-primary)",
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono" style={{ color: "var(--text-secondary)" }}>
                    <span className="truncate">{run.model}</span>
                    <span>{run.totalMs}ms</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* RIGHT: Horizontal block chain + duration bars + index card */}
          <div className="lg:col-span-8 lg:h-[640px] overflow-y-auto space-y-4 pr-0.5">
            {activeRun && (
              <div className="p-4 sm:p-5 rounded-2xl border glass" style={{ borderColor: "var(--border-default)" }}>
                <AuditRunChain
                  steps={activeRun.steps}
                  selectedId={activeBlock?.id}
                  litCount={litCount}
                  verifying={verifying}
                  onSelect={(st) => setSelectedBlockId(st.id)}
                />
              </div>
            )}
            <AuditBlockCard entry={activeBlock} anchor={anchor} onViewCase={onViewCase} />
          </div>
        </div>
      )}
    </div>
  );
}
