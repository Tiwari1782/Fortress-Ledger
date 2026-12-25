import { useEffect, useMemo, useState } from "react";
import { ShieldAlert, SlidersHorizontal } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import { EmptyWell, ErrorWell, LoadingWell } from "../shared/StateViews";
import StyledSelect from "../shared/StyledSelect";
import ApprovalCard from "./ApprovalCard";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Open (active)", dot: "bg-amber-500" },
  { value: "APPROVED", label: "Approved", dot: "bg-emerald-500" },
  { value: "REJECTED", label: "Rejected", dot: "bg-rose-500" },
  { value: "OUTDATED", label: "Outdated", dot: "bg-slate-400" },
  { value: "ALL", label: "All history" },
];

const RISK_OPTIONS = [
  { value: "ALL", label: "All risks" },
  { value: "HIGH", label: "High risk", dot: "bg-rose-500" },
  { value: "MEDIUM", label: "Medium", dot: "bg-amber-500" },
  { value: "LOW", label: "Low risk", dot: "bg-emerald-500" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "risk", label: "Highest risk" },
];
import {
  RISK_RANK,
  RISK_STYLES,
  extractRiskLevel,
  formatShortTime,
  groupByAccount,
  topSignalLabel,
} from "./approvalHelpers";

export default function ApprovalsView({
  approvals = [],
  loading = false,
  error = null,
  onRefresh,
  onViewRun,
}) {
  const [busyId, setBusyId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");
  const [selectedKey, setSelectedKey] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const stats = useMemo(() => {
    let pending = 0;
    let highRisk = 0;
    let approved = 0;
    let rejected = 0;
    for (const p of approvals) {
      if (p.status === "PENDING" && !p.outdated && !p.superseded) {
        pending += 1;
        if (extractRiskLevel(p.stated_reason) === "HIGH") highRisk += 1;
      }
      if (p.status === "APPROVED") approved += 1;
      if (p.status === "REJECTED") rejected += 1;
    }
    return { pending, highRisk, approved, rejected };
  }, [approvals]);

  const groups = useMemo(() => {
    const filtered = approvals.filter((p) => {
      if (statusFilter === "ACTIVE") {
        if (p.status !== "PENDING" || p.outdated || p.superseded) return false;
      } else if (statusFilter === "OUTDATED") {
        if (!p.outdated && !p.superseded) return false;
      } else if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }
      if (riskFilter !== "ALL" && extractRiskLevel(p.stated_reason) !== riskFilter) {
        return false;
      }
      return true;
    });

    const grouped = groupByAccount(filtered);
    return grouped.sort((a, b) => {
      if (sortBy === "risk") {
        const diff =
          RISK_RANK[extractRiskLevel(b.latest.stated_reason)] -
          RISK_RANK[extractRiskLevel(a.latest.stated_reason)];
        if (diff !== 0) return diff;
      }
      const ta = new Date(a.latest.created_at || 0).getTime();
      const tb = new Date(b.latest.created_at || 0).getTime();
      return sortBy === "oldest" ? ta - tb : tb - ta;
    });
  }, [approvals, statusFilter, riskFilter, sortBy]);

  const activeGroup = groups.find((g) => g.key === selectedKey) || groups[0] || null;

  useEffect(() => {
    if (activeGroup && activeGroup.key !== selectedKey) {
      setSelectedKey(activeGroup.key);
    }
  }, [activeGroup, selectedKey]);

  // Keyboard navigation: ArrowUp / ArrowDown moves through queue cases.
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (!groups.length) return;
      const idx = groups.findIndex((g) => g.key === activeGroup?.key);
      if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = groups[Math.min(groups.length - 1, idx + 1)];
        if (next) setSelectedKey(next.key);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prev = groups[Math.max(0, idx - 1)];
        if (prev) setSelectedKey(prev.key);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [groups, activeGroup]);

  const decide = async (id, decision, note) => {
    setBusyId(id);
    try {
      await api.post(`/admin/ai/approvals/${id}/decision`, { decision, note });
      toast.success(`Action ${decision.toLowerCase()} by admin.`);
      onRefresh?.();
      return true;
    } catch (err) {
      toast.error(err.response?.data?.detail || "Decision failed");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingWell message="Loading approval queue…" />;
  if (error) return <ErrorWell message={error} onRetry={onRefresh} />;

  return (
    <div className="space-y-4">
      {/* One slim summary strip */}
      <div
        className="px-4 py-2.5 rounded-xl border glass flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <button
            type="button"
            onClick={() => { setStatusFilter("ACTIVE"); setRiskFilter("ALL"); }}
            className="hover:underline"
          >
            <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">{stats.pending}</span>{" "}
            <span style={{ color: "var(--text-secondary)" }}>pending</span>
          </button>
          <button
            type="button"
            onClick={() => { setStatusFilter("ACTIVE"); setRiskFilter("HIGH"); }}
            className="hover:underline"
          >
            <span className="font-mono font-extrabold text-rose-600 dark:text-rose-400">{stats.highRisk}</span>{" "}
            <span style={{ color: "var(--text-secondary)" }}>high risk</span>
          </button>
          <button
            type="button"
            onClick={() => { setStatusFilter("APPROVED"); setRiskFilter("ALL"); }}
            className="hover:underline"
          >
            <span className="font-mono font-extrabold" style={{ color: "var(--brand-primary)" }}>{stats.approved}</span>{" "}
            <span style={{ color: "var(--text-secondary)" }}>approved</span>
          </button>
          <button
            type="button"
            onClick={() => { setStatusFilter("REJECTED"); setRiskFilter("ALL"); }}
            className="hover:underline"
          >
            <span className="font-mono font-extrabold text-slate-600 dark:text-slate-300">{stats.rejected}</span>{" "}
            <span style={{ color: "var(--text-secondary)" }}>rejected</span>
          </button>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <ShieldAlert size={11} /> Human-only approvals
        </span>
      </div>

      {approvals.length === 0 ? (
        <EmptyWell
          title="No proposed actions queued"
          description="Run an investigation in the Live tab on a flagged account to generate a human-review proposal."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[35%_1fr] gap-4 items-start">
          {/* LEFT: Compact filter bar + inset review queue */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StyledSelect
                ariaLabel="Filter by status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={STATUS_OPTIONS}
              />
              <StyledSelect
                ariaLabel="Filter by risk"
                value={riskFilter}
                onChange={setRiskFilter}
                options={RISK_OPTIONS}
              />
              <div className="ml-auto">
                <StyledSelect
                  ariaLabel="Sort queue"
                  value={sortBy}
                  onChange={setSortBy}
                  options={SORT_OPTIONS}
                  prefixIcon={SlidersHorizontal}
                />
              </div>
            </div>

            <div
              className="rounded-xl border p-1.5 space-y-1 lg:h-[580px] max-h-[580px] overflow-y-auto"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                boxShadow: "inset 0 2px 6px rgba(15, 23, 42, 0.08)",
              }}
            >
              {groups.length === 0 ? (
                <p className="p-4 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                  No matching proposals.
                </p>
              ) : (
                groups.map((grp) => {
                  const latest = grp.latest;
                  const risk = extractRiskLevel(latest.stated_reason);
                  const style = RISK_STYLES[risk] || RISK_STYLES.UNKNOWN;
                  const selected = activeGroup?.key === grp.key;
                  const statusShort = latest.outdated ? "OUTDATED" : latest.status;
                  return (
                    <button
                      key={grp.key}
                      type="button"
                      onClick={() => {
                        setSelectedKey(grp.key);
                        setMobileOpen(true);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all flex items-start gap-2.5 ${
                        selected ? "shadow-sm" : "border-transparent hover:border-slate-400/30"
                      }`}
                      style={
                        selected
                          ? { background: "var(--bg-card)", borderColor: "var(--border-default)" }
                          : undefined
                      }
                    >
                      <span
                        className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${latest.outdated ? "bg-slate-400" : style.dot}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                            {latest.target_masked}
                            {grp.count > 1 && (
                              <span className="ml-1.5 text-[10px] font-sans px-1.5 py-0.2 rounded bg-slate-500/15" style={{ color: "var(--text-secondary)" }}>
                                ×{grp.count}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] shrink-0" style={{ color: "var(--text-secondary)" }}>
                            {formatShortTime(latest.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>
                            {topSignalLabel(latest)}
                          </span>
                          <span
                            className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                              statusShort === "APPROVED"
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : statusShort === "REJECTED"
                                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                  : statusShort === "OUTDATED"
                                    ? "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                                    : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {statusShort}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
            <p className="hidden lg:block text-[10px] px-1" style={{ color: "var(--text-secondary)" }}>
              Tip: Use ↑ / ↓ arrow keys to move through cases.
            </p>
          </div>

          {/* RIGHT: Desktop case file (matched height, independent scroll) */}
          <div className="hidden lg:block lg:h-[632px]">
            {activeGroup ? (
              <ApprovalCard
                group={activeGroup}
                busyId={busyId}
                onDecide={decide}
                onViewRun={onViewRun}
              />
            ) : (
              <EmptyWell title="Select a case" description="Choose a proposal from the review queue." />
            )}
          </div>
        </div>
      )}

      {/* Mobile full-screen case file */}
      {mobileOpen && activeGroup && (
        <div
          className="lg:hidden fixed inset-0 z-50 p-3 overflow-y-auto"
          style={{ background: "var(--bg-base)" }}
        >
          <ApprovalCard
            group={activeGroup}
            busyId={busyId}
            onDecide={decide}
            onViewRun={(rid) => {
              setMobileOpen(false);
              onViewRun?.(rid);
            }}
            onCloseMobile={() => setMobileOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
