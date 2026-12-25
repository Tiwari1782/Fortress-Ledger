import { useMemo, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import { EmptyWell, ErrorWell, LoadingWell } from "../shared/StateViews";
import ApprovalCard from "./ApprovalCard";
import { RISK_RANK, extractRiskLevel } from "./approvalHelpers";

const STATUS_FILTERS = ["ALL", "PENDING", "APPROVED", "REJECTED", "OUTDATED"];
const RISK_FILTERS = ["ALL", "HIGH", "MEDIUM", "LOW"];

export default function ApprovalsView({
  approvals = [],
  loading = false,
  error = null,
  onRefresh,
  onViewRun,
}) {
  const [busyId, setBusyId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");

  const stats = useMemo(() => {
    let pending = 0;
    let highRisk = 0;
    let approved = 0;
    let rejected = 0;
    for (const p of approvals) {
      if (p.status === "PENDING") pending += 1;
      if (p.status === "APPROVED") approved += 1;
      if (p.status === "REJECTED") rejected += 1;
      if (extractRiskLevel(p.stated_reason) === "HIGH" && p.status === "PENDING" && !p.outdated) {
        highRisk += 1;
      }
    }
    return { pending, highRisk, approved, rejected };
  }, [approvals]);

  const filtered = useMemo(() => {
    const out = approvals.filter((p) => {
      if (statusFilter === "OUTDATED" && !p.outdated) return false;
      if (statusFilter !== "ALL" && statusFilter !== "OUTDATED" && p.status !== statusFilter) {
        return false;
      }
      if (riskFilter !== "ALL" && extractRiskLevel(p.stated_reason) !== riskFilter) {
        return false;
      }
      return true;
    });

    return out.sort((a, b) => {
      if (sortBy === "risk") {
        const diff =
          RISK_RANK[extractRiskLevel(b.stated_reason)] -
          RISK_RANK[extractRiskLevel(a.stated_reason)];
        if (diff !== 0) return diff;
      }
      const ta = new Date(a.created_at || 0).getTime();
      const tb = new Date(b.created_at || 0).getTime();
      return sortBy === "oldest" ? ta - tb : tb - ta;
    });
  }, [approvals, statusFilter, riskFilter, sortBy]);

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

  const tiles = [
    {
      label: "Pending",
      value: stats.pending,
      Icon: Clock,
      accent: "rgb(217, 119, 6)",
      onClick: () => {
        setStatusFilter("PENDING");
        setRiskFilter("ALL");
      },
    },
    {
      label: "High Risk (Current)",
      value: stats.highRisk,
      Icon: AlertOctagon,
      accent: "rgb(225, 29, 72)",
      onClick: () => {
        setStatusFilter("PENDING");
        setRiskFilter("HIGH");
      },
    },
    {
      label: "Approved",
      value: stats.approved,
      Icon: CheckCircle2,
      accent: "var(--brand-primary)",
      onClick: () => {
        setStatusFilter("APPROVED");
        setRiskFilter("ALL");
      },
    },
    {
      label: "Rejected",
      value: stats.rejected,
      Icon: XCircle,
      accent: "rgb(225, 29, 72)",
      onClick: () => {
        setStatusFilter("REJECTED");
        setRiskFilter("ALL");
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <div
        className="p-5 sm:p-6 rounded-3xl border glass flex flex-wrap items-center justify-between gap-3"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-2xl border flex items-center justify-center"
            style={{
              background: "var(--bg-base)",
              borderColor: "var(--border-default)",
              color: "var(--brand-primary)",
            }}
          >
            <ClipboardList size={18} />
          </span>
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
              Proposed Actions (Human-Only Execution)
            </h2>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              Every approval or rejection is sealed in the append-only audit trail.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <ShieldAlert size={12} /> Agents never move money or freeze accounts
        </span>
      </div>

      {/* 4 Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {tiles.map(({ label, value, Icon, accent, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="p-4 sm:p-5 rounded-3xl border glass flex items-center gap-3.5 text-left hover:border-emerald-600/45 transition-all ai-btn-press"
            style={{
              borderColor: "var(--border-default)",
              boxShadow: "0 8px 20px -16px rgba(15, 23, 42, 0.25)",
            }}
          >
            <span
              className="w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                color: accent,
              }}
            >
              <Icon size={18} />
            </span>
            <span className="min-w-0">
              <span
                className="block text-[10px] font-bold uppercase tracking-wider truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {label}
              </span>
              <span
                className="block text-2xl font-extrabold font-mono leading-tight"
                style={{ color: "var(--text-primary)" }}
              >
                {value}
              </span>
            </span>
          </button>
        ))}
      </div>

      {/* Filters & sorting bar */}
      <div
        className="p-4 rounded-2xl border glass flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((s) => {
            const active = statusFilter === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all ai-btn-press"
                style={
                  active
                    ? {
                        background: "var(--brand-primary)",
                        borderColor: "var(--brand-primary)",
                        color: "#ffffff",
                      }
                    : {
                        background: "var(--bg-base)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-secondary)",
                      }
                }
              >
                {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {RISK_FILTERS.map((r) => {
              const active = riskFilter === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRiskFilter(r)}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-all ai-btn-press"
                  style={
                    active
                      ? {
                          background: "var(--text-primary)",
                          borderColor: "var(--text-primary)",
                          color: "var(--bg-base)",
                        }
                      : {
                          background: "var(--bg-base)",
                          borderColor: "var(--border-default)",
                          color: "var(--text-secondary)",
                        }
                  }
                >
                  {r}
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: "var(--text-secondary)" }}>
            <SlidersHorizontal size={13} />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border px-2.5 py-1.5 text-[11px] font-bold focus:outline-none"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="risk">Highest risk</option>
            </select>
          </label>
        </div>
      </div>

      {/* Case-file cards */}
      {approvals.length === 0 ? (
        <EmptyWell
          title="No proposed actions queued"
          description="Run an investigation in the Live tab on a flagged account to generate a human-review proposal."
        />
      ) : filtered.length === 0 ? (
        <EmptyWell
          title="No matching proposals"
          description="Try clearing the status or risk filters to view all proposals."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((p) => (
            <ApprovalCard
              key={p.id}
              item={p}
              busy={busyId === p.id}
              onDecide={decide}
              onViewRun={onViewRun}
            />
          ))}
        </div>
      )}
    </div>
  );
}
