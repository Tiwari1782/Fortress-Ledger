import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Info,
  Minus,
  Play,
  ShieldAlert,
  ShieldCheck,
  Target,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import StyledSelect from "../shared/StyledSelect";
import { EmptyWell } from "../shared/StateViews";
import { TYPOLOGY_LABELS } from "../shared/constants";
import EvalMetricCard from "./EvalMetricCard";
import EvalConfusionAndBreakdown from "./EvalConfusionAndBreakdown";
import EvalTrendChart from "./EvalTrendChart";

const RUN_GROUP = (r) => {
  if (!r) return "stub";
  if (r.runner_type === "stub" || r.demo) return "stub";
  const v = (r.version || "").toLowerCase();
  if (v.includes("held") || v.includes("frozen")) return "held_out";
  return "dev";
};

function caseTier(c) {
  const act = String(c.actual_risk || "").toUpperCase();
  const exp = String(c.expected_risk || "").toUpperCase();
  const reason = String(c.reason || "").toLowerCase();
  if (act === "INCOMPLETE" || act === "ERROR" || reason.includes("cause=timeout") || reason.includes("cause=rate_limit")) {
    return "incomplete";
  }
  if (act === exp) return "exact";
  if (exp === "HIGH" && act === "MEDIUM") return "partial";
  return "wrong";
}

function deriveMetrics(results = [], serverMetrics = {}) {
  const total = results.length;
  if (total === 0) return serverMetrics || {};
  let tp = 0, fp = 0, tn = 0, fn = 0;
  let exact = 0, partial = 0, fraudTotal = 0, normalTotal = 0;
  let incomplete = 0, rateLimited = 0, passed = 0;
  const lats = [];

  for (const r of results) {
    const exp = String(r.expected_risk || "").toUpperCase();
    const act = String(r.actual_risk || "").toUpperCase();
    const tier = caseTier(r);
    const lat = Number(r.latency_ms) || 0;
    if (lat > 0) lats.push(lat);
    if (r.passed) passed += 1;

    const expPos = exp === "HIGH" || exp === "MEDIUM";
    if (expPos) fraudTotal += 1;
    else normalTotal += 1;

    if (tier === "incomplete") {
      if (act === "ERROR") rateLimited += 1;
      else incomplete += 1;
      if (expPos) fn += 1;
      continue;
    }
    if (tier === "exact") exact += 1;
    if (tier === "partial") partial += 1;

    const predPos = act === "HIGH" || act === "MEDIUM";
    if (expPos && predPos) tp += 1;
    else if (!expPos && predPos) fp += 1;
    else if (!expPos && !predPos) tn += 1;
    else fn += 1;
  }

  lats.sort((a, b) => a - b);
  const completed = total - incomplete - rateLimited;
  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  const f1 = precision !== null && recall !== null && precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : null;

  return {
    ...serverMetrics,
    case_count: total,
    passed_count: passed,
    failed_count: total - passed,
    exact_match_count: exact,
    partial_match_count: partial,
    exact_match_rate: exact / total,
    fraud_total: fraudTotal,
    normal_total: normalTotal,
    tp,
    fp,
    tn,
    fn,
    incomplete_count: incomplete,
    rate_limit_count: rateLimited,
    accuracy: passed / total,
    precision,
    recall,
    f1,
    completion_rate: completed / total,
    avg_latency_ms: lats.length ? Math.round(lats.reduce((a, b) => a + b, 0) / lats.length) : null,
    p95_latency_ms: lats.length ? lats[Math.min(lats.length - 1, Math.round(0.95 * (lats.length - 1)))] : null,
    consistency: serverMetrics?.consistency ?? null,
  };
}

function ScoreRing({ exact = 0, partial = 0, wrong = 0, incomplete = 0 }) {
  const total = Math.max(1, exact + partial + wrong + incomplete);
  const r = 38;
  const circ = 2 * Math.PI * r;
  const segs = [
    { count: exact, color: "var(--brand-primary)" },
    { count: partial, color: "rgb(217, 119, 6)" },
    { count: wrong, color: "rgb(225, 29, 72)" },
    { count: incomplete, color: "#94a3b8" },
  ];
  let offset = 0;
  return (
    <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
        <circle cx="48" cy="48" r={r} fill="none" stroke="var(--border-default)" strokeWidth="9" opacity="0.35" />
        {segs.map((s, i) => {
          if (s.count <= 0) return null;
          const len = (s.count / total) * circ;
          const curOffset = offset;
          offset += len;
          return (
            <circle
              key={i}
              cx="48"
              cy="48"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth="9"
              strokeDasharray={`${len} ${circ - len}`}
              strokeDashoffset={-curOffset}
              strokeLinecap="butt"
              className="transition-all duration-500"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-lg font-extrabold leading-none" style={{ color: "var(--text-primary)" }}>
          {Math.round(((exact + partial) / total) * 100)}%
        </span>
        <span className="text-[9px] font-bold uppercase mt-0.5" style={{ color: "var(--text-secondary)" }}>
          pass
        </span>
      </div>
    </div>
  );
}

const TIER_META = {
  exact: { label: "Exact match", bg: "var(--brand-primary)", cls: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
  partial: { label: "Flagged correctly", bg: "rgb(217, 119, 6)", cls: "bg-amber-500/12 text-amber-600 dark:text-amber-400" },
  wrong: { label: "Wrong", bg: "rgb(225, 29, 72)", cls: "bg-rose-500/12 text-rose-600 dark:text-rose-400" },
  incomplete: { label: "Incomplete", bg: "#94a3b8", cls: "bg-slate-500/15 text-slate-600 dark:text-slate-300" },
};

export default function EvalsView({ evals, onRefresh, onOpenAudit, onSelectRun }) {
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [groupFilter, setGroupFilter] = useState("all");
  const [caseFilter, setCaseFilter] = useState("all");
  const [selectedCase, setSelectedCase] = useState(null);
  const [showMoreMetrics, setShowMoreMetrics] = useState(false);

  const runs = evals?.runs || [];
  const results = evals?.results || [];
  const metrics = useMemo(() => deriveMetrics(results, evals?.metrics || {}), [results, evals?.metrics]);
  const latest = runs[0] || null;

  const comparableRuns = useMemo(() => {
    if (!latest) return [];
    const targetGroup = groupFilter === "all" ? RUN_GROUP(latest) : groupFilter;
    return runs.filter((r) => RUN_GROUP(r) === targetGroup);
  }, [runs, latest, groupFilter]);

  const activeRun = comparableRuns.find((r) => r.id === evals?.selected_run_id) || comparableRuns[0] || latest;
  const prevRun = comparableRuns.find((r) => r.id !== activeRun?.id) || null;
  const activeGroup = activeRun ? RUN_GROUP(activeRun) : "dev";
  const isSmallDev = activeGroup !== "held_out" || (activeRun?.case_count || 0) < 20;

  const avgMs = metrics.avg_latency_ms || 0;
  const needsAttention = useMemo(() => {
    return results
      .map((c) => {
        const tier = caseTier(c);
        const slow = avgMs > 0 && (c.latency_ms || 0) > avgMs * 1.25;
        let note = "";
        if (tier === "wrong") note = `Wrong verdict (${c.expected_risk} → ${c.actual_risk})`;
        else if (tier === "incomplete") note = "Incomplete / timed out";
        else if (tier === "partial") note = `Partial match (${c.expected_risk} → ${c.actual_risk})`;
        else if (slow) note = `Slow (${((c.latency_ms || 0) / 1000).toFixed(1)}s vs ${(avgMs / 1000).toFixed(1)}s avg)`;
        return note ? { ...c, tier, note } : null;
      })
      .filter(Boolean);
  }, [results, avgMs]);

  const filteredCases = useMemo(() => {
    return results.filter((c) => caseFilter === "all" || caseTier(c) === caseFilter);
  }, [results, caseFilter]);

  const runEval = async () => {
    setRunning(true);
    setProgressPct(25);
    try {
      const nextVer = `v0.${runs.length}-stub`;
      await api.post("/admin/ai/evals/run-stub", { version: nextVer, limit: 15 });
      setProgressPct(100);
      toast.success(`Eval ${nextVer} saved.`);
      onRefresh?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eval run failed");
    } finally {
      setTimeout(() => {
        setRunning(false);
        setProgressPct(0);
      }, 450);
    }
  };

  const pct = (v) => (v === null || v === undefined ? null : Math.round(v * 100));
  const fraudCaught = metrics.tp ?? 0;
  const fraudTotal = metrics.fraud_total ?? 0;
  const falseAlarms = metrics.fp ?? 0;
  const normalTotal = metrics.normal_total ?? 0;
  const exactCount = metrics.exact_match_count ?? 0;
  const partialCount = metrics.partial_match_count ?? 0;
  const wrongCount = results.filter((c) => caseTier(c) === "wrong").length;
  const incompleteCount = results.filter((c) => caseTier(c) === "incomplete").length;
  const totalCount = metrics.case_count ?? 0;
  const accTrend = [...comparableRuns].reverse().map((r) => Math.round((r.accuracy || 0) * 100));
  const deltaAcc = activeRun && prevRun ? Math.round((activeRun.accuracy - prevRun.accuracy) * 100) : null;

  return (
    <div className="space-y-5">
      {/* Large top scorecard with score ring */}
      <div
        className="p-5 sm:p-6 rounded-3xl border glass space-y-4"
        style={{
          borderColor: "var(--border-default)",
          boxShadow: "0 14px 30px -22px rgba(15, 23, 42, 0.32), inset 0 1px 0 rgba(255,255,255,0.22)",
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {activeRun && (
              <ScoreRing
                exact={exactCount}
                partial={partialCount}
                wrong={wrongCount}
                incomplete={incompleteCount}
              />
            )}
            <div className="space-y-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-2 flex-wrap" style={{ color: "var(--text-secondary)" }}>
                <span>{activeRun ? `Run ${activeRun.version}` : "Evaluation Suite"}</span>
                <span>·</span>
                <span>{activeGroup.replace("_", " ")}</span>
                {activeRun?.demo && (
                  <span className="px-1.5 py-0.5 rounded border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    Demo data
                  </span>
                )}
              </p>
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight" style={{ color: "var(--text-primary)" }}>
                {activeRun
                  ? `Caught ${fraudCaught} of ${fraudTotal} frauds, ${falseAlarms} false ${falseAlarms === 1 ? "alarm" : "alarms"} on ${totalCount} ${activeGroup.replace("_", " ")} cases`
                  : "No eval runs recorded yet"}
              </h2>
              {activeRun && (
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  <span className="font-semibold">Exact match</span> = same label ·{" "}
                  <span className="font-semibold">Flagged correctly</span> = MEDIUM for expected HIGH ·{" "}
                  <span className="font-semibold">Incomplete</span> never passes.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <StyledSelect
              ariaLabel="Filter comparable runs"
              value={groupFilter}
              onChange={setGroupFilter}
              options={[
                { value: "all", label: "Auto (same split)" },
                { value: "dev", label: "Dev runs only" },
                { value: "held_out", label: "Held-out only" },
                { value: "stub", label: "Stub demo only" },
              ]}
            />
            <button
              type="button"
              onClick={runEval}
              disabled={running}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow flex items-center gap-1.5 hover:opacity-90 ai-btn-press disabled:opacity-50"
              style={{ background: "var(--brand-primary)" }}
            >
              <Play size={13} /> {running ? "Running…" : "Run eval"}
            </button>
          </div>
        </div>

        {isSmallDev && activeRun && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 font-medium">
            <AlertTriangle size={14} className="shrink-0" />
            Small development set, not proof of real accuracy. Run the full frozen held-out suite before trusting production rates.
          </div>
        )}

        {running && (
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-base)" }}>
            <div className="h-full transition-all duration-300" style={{ width: `${progressPct}%`, background: "var(--brand-primary)" }} />
          </div>
        )}

        {activeRun && (
          <>
            {/* 4 KPI cards with icon, sparkline & delta where real */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <EvalMetricCard
                label="Fraud caught"
                icon={ShieldCheck}
                value={fraudCaught}
                displayText={`${fraudCaught} of ${fraudTotal}`}
                subText={partialCount > 0 ? `${partialCount} partial (MEDIUM)` : "All exact"}
                trend={accTrend}
                delta={deltaAcc}
                tooltip="Real fraud cases caught as HIGH or MEDIUM."
              />
              <EvalMetricCard
                label="False alarms"
                icon={ShieldAlert}
                value={falseAlarms}
                displayText={`${falseAlarms} of ${normalTotal}`}
                subText="Normal accounts"
                accent={falseAlarms > 0 ? "rgb(225, 29, 72)" : "var(--brand-primary)"}
                tooltip="Normal accounts wrongly flagged HIGH or MEDIUM."
              />
              <EvalMetricCard
                label="Exact match"
                icon={Target}
                value={exactCount}
                displayText={`${exactCount} of ${totalCount}`}
                subText={partialCount > 0 ? `${partialCount} partial` : `${pct(metrics.exact_match_rate) ?? 0}% exact`}
                tooltip="Cases where predicted risk exactly equals expected risk."
              />
              <EvalMetricCard
                label="Average time"
                icon={Clock}
                value={metrics.avg_latency_ms}
                displayText={metrics.avg_latency_ms !== null ? `${(metrics.avg_latency_ms / 1000).toFixed(1)}s` : undefined}
                subText={activeRun.model_version}
                tooltip="Mean wall-clock latency per completed case."
              />
            </div>

            {/* Per-case strip with icon inside orange partial square */}
            {results.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                  <span>Per-case strip (click any square)</span>
                  <span className="flex flex-wrap items-center gap-3">
                    {Object.entries(TIER_META).map(([k, m]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm" style={{ background: m.bg }} /> {m.label}
                      </span>
                    ))}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-2 rounded-xl border" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
                  {results.map((c) => {
                    const tier = caseTier(c);
                    const isSel = selectedCase?.case_id === c.case_id;
                    return (
                      <button
                        key={c.case_id}
                        type="button"
                        onClick={() => setSelectedCase(c)}
                        title={`${c.case_id}: ${TIER_META[tier].label} (${c.expected_risk} → ${c.actual_risk})`}
                        className={`w-7 h-7 rounded-md text-white flex items-center justify-center ai-btn-press ${isSel ? "ring-2 ring-offset-1 ring-slate-900 dark:ring-white" : ""}`}
                        style={{ background: TIER_META[tier].bg }}
                      >
                        {tier === "exact" ? (
                          <Check size={12} strokeWidth={3} />
                        ) : tier === "partial" ? (
                          <Minus size={12} strokeWidth={3} />
                        ) : tier === "wrong" ? (
                          <X size={12} strokeWidth={3} />
                        ) : (
                          <Clock size={11} strokeWidth={2.5} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {!activeRun ? (
        <EmptyWell title="No eval runs stored yet" description="Click Run eval or run the CLI suite to store a versioned baseline." />
      ) : (
        <>
          {/* Styled What changed + Needs attention */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              className="p-5 rounded-3xl border glass space-y-3"
              style={{
                borderColor: "var(--border-default)",
                boxShadow: "0 10px 24px -18px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255,255,255,0.2)",
              }}
            >
              <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>What changed</h3>
              {!prevRun ? (
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  No earlier comparable {activeGroup.replace("_", " ")} run to compare against yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(() => {
                    const prevAcc = Math.round(prevRun.accuracy * 100);
                    const curAcc = Math.round(activeRun.accuracy * 100);
                    const accCol = curAcc > prevAcc ? "var(--brand-primary)" : curAcc < prevAcc ? "rgb(225, 29, 72)" : "var(--text-secondary)";
                    const prevSec = Number(((prevRun.avg_latency_ms || 0) / 1000).toFixed(1));
                    const curSec = Number(((activeRun.avg_latency_ms || 0) / 1000).toFixed(1));
                    const latCol = curSec > prevSec ? "rgb(217, 119, 6)" : curSec < prevSec ? "var(--brand-primary)" : "var(--text-secondary)";
                    const sameModel = prevRun.model_version === activeRun.model_version;
                    return (
                      <>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span style={{ color: "var(--text-secondary)" }}>Pass rate</span>
                          <span className="inline-flex items-center gap-1.5 font-mono font-bold px-2.5 py-1 rounded-lg border" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
                            <span style={{ color: "var(--text-secondary)" }}>{prevAcc}%</span>
                            <ArrowRight size={12} style={{ color: accCol }} />
                            <span style={{ color: accCol }}>{curAcc}%</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span style={{ color: "var(--text-secondary)" }}>Avg time</span>
                          <span className="inline-flex items-center gap-1.5 font-mono font-bold px-2.5 py-1 rounded-lg border" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
                            <span style={{ color: "var(--text-secondary)" }}>{prevSec}s</span>
                            <ArrowRight size={12} style={{ color: latCol }} />
                            <span style={{ color: latCol }}>{curSec}s</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span style={{ color: "var(--text-secondary)" }}>Model</span>
                          <span className="font-mono font-semibold text-[11px] px-2.5 py-1 rounded-lg border" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                            {sameModel ? activeRun.model_version : (
                              <span className="inline-flex items-center gap-1.5">
                                <span style={{ color: "var(--text-secondary)" }}>{prevRun.model_version}</span>
                                <ArrowRight size={11} />
                                <span>{activeRun.model_version}</span>
                              </span>
                            )}
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            <div
              className="p-5 rounded-3xl border glass space-y-2.5"
              style={{
                borderColor: "var(--border-default)",
                boxShadow: "0 10px 24px -18px rgba(15, 23, 42, 0.22), inset 0 1px 0 rgba(255,255,255,0.2)",
              }}
            >
              <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>Needs attention</h3>
              {needsAttention.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  All cases passed exactly within normal time.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {needsAttention.map((c) => {
                    const maxT = Math.max(1, ...results.map((r) => Number(r.latency_ms) || 0));
                    const barPct = Math.max(10, Math.round(((c.latency_ms || 0) / maxT) * 100));
                    const isWrong = c.tier === "wrong";
                    const isPartial = c.tier === "partial" || c.tier === "incomplete";
                    const isSlow = !isWrong && !isPartial;
                    const edgeCol = isWrong ? "rgb(225, 29, 72)" : "rgb(217, 119, 6)";
                    const badgeCls = isWrong
                      ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                      : "bg-amber-500/12 text-amber-600 dark:text-amber-400";
                    const iconCls = isWrong
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                      : "bg-amber-500/15 text-amber-600 dark:text-amber-400";
                    const BadgeIcon = isWrong ? X : isSlow ? Clock : AlertTriangle;
                    const tagText = isWrong ? "Wrong" : isSlow ? "Slow" : c.tier === "incomplete" ? "Incomplete" : "Partial";
                    return (
                      <button
                        key={c.case_id}
                        type="button"
                        onClick={() => setSelectedCase(c)}
                        className="group relative w-full overflow-hidden rounded-xl border p-3 pl-4 text-left flex items-center gap-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ai-btn-press"
                        style={{
                          background: "var(--bg-base)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        <span
                          className="absolute left-0 top-0 bottom-0 w-1"
                          style={{ background: edgeCol }}
                        />
                        <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconCls}`}>
                          <BadgeIcon size={15} />
                        </span>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                                {c.case_id}
                              </span>
                              <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${badgeCls}`}>
                                {tagText}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] font-semibold shrink-0" style={{ color: edgeCol }}>
                              {((c.latency_ms || 0) / 1000).toFixed(1)}s
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-[11px] truncate shrink-0" style={{ color: "var(--text-secondary)" }}>
                              {c.note}
                            </span>
                            <div className="flex-1 h-1.5 rounded-full overflow-hidden min-w-[48px]" style={{ background: "var(--border-default)" }}>
                              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${barPct}%`, background: edgeCol }} />
                            </div>
                          </div>
                        </div>
                        <ArrowRight size={13} className="shrink-0 opacity-40 group-hover:opacity-90 group-hover:translate-x-0.5 transition-all" style={{ color: "var(--text-secondary)" }} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <EvalConfusionAndBreakdown metrics={metrics} results={results} />
          <EvalTrendChart runs={comparableRuns} selectedRunId={activeRun?.id} onSelectRun={onSelectRun} />

          {/* Collapsible More metrics */}
          <div className="rounded-3xl border glass overflow-hidden" style={{ borderColor: "var(--border-default)" }}>
            <button
              type="button"
              onClick={() => setShowMoreMetrics((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider"
              style={{ color: "var(--text-primary)" }}
            >
              <span className="inline-flex items-center gap-1.5"><Info size={13} /> More metrics</span>
              <ChevronDown size={14} className={`transition-transform ${showMoreMetrics ? "rotate-180" : ""}`} />
            </button>
            {showMoreMetrics && (
              <div className="px-5 pb-5 grid grid-cols-2 md:grid-cols-5 gap-3">
                <EvalMetricCard label="Precision" value={pct(metrics.precision)} displayText={metrics.precision !== null ? `${pct(metrics.precision)}%` : undefined} />
                <EvalMetricCard label="F1 Score" value={pct(metrics.f1)} displayText={metrics.f1 !== null ? `${pct(metrics.f1)}%` : undefined} />
                <EvalMetricCard label="p95 Latency" value={metrics.p95_latency_ms} displayText={metrics.p95_latency_ms !== null ? `${(metrics.p95_latency_ms / 1000).toFixed(1)}s` : undefined} />
                <EvalMetricCard label="Completion" value={pct(metrics.completion_rate)} displayText={metrics.completion_rate !== null ? `${pct(metrics.completion_rate)}%` : undefined} />
                <EvalMetricCard label="Consistency" value={metrics.consistency} subText="Needs 3 repeats" />
              </div>
            )}
          </div>

          {/* Filterable Case Table */}
          <div className="p-5 sm:p-6 rounded-3xl border glass space-y-4" style={{ borderColor: "var(--border-default)" }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>Cases ({filteredCases.length})</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {["all", "exact", "partial", "wrong", "incomplete"].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCaseFilter(f)}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ai-btn-press"
                    style={
                      caseFilter === f
                        ? { background: "var(--brand-primary)", borderColor: "var(--brand-primary)", color: "#fff" }
                        : { background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }
                    }
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-[10px] font-bold uppercase tracking-wider" style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                    <th className="py-2 pr-3">Case</th>
                    <th className="py-2 pr-3">Typology</th>
                    <th className="py-2 pr-3">Expected</th>
                    <th className="py-2 pr-3">Actual</th>
                    <th className="py-2 pr-3">Verdict</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.map((c) => {
                    const tier = caseTier(c);
                    return (
                      <tr
                        key={c.case_id}
                        onClick={() => setSelectedCase(c)}
                        className="border-b cursor-pointer hover:bg-slate-500/5 transition-colors"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        <td className="py-2.5 pr-3 font-mono font-bold" style={{ color: "var(--text-primary)" }}>{c.case_id}</td>
                        <td className="py-2.5 pr-3" style={{ color: "var(--text-secondary)" }}>{TYPOLOGY_LABELS[c.typology] || c.typology}</td>
                        <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>{c.expected_risk}</td>
                        <td className="py-2.5 pr-3 font-semibold" style={{ color: tier === "wrong" ? "rgb(225, 29, 72)" : "var(--text-primary)" }}>{c.actual_risk}</td>
                        <td className="py-2.5 pr-3">
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${TIER_META[tier].cls}`}>
                            {TIER_META[tier].label}
                          </span>
                        </td>
                        <td className="py-2.5 font-mono" style={{ color: "var(--text-secondary)" }}>{((c.latency_ms || 0) / 1000).toFixed(1)}s</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selectedCase && (
              <div className="rounded-2xl border p-4 space-y-2" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                    {selectedCase.case_id} — {selectedCase.expected_risk} vs {selectedCase.actual_risk}
                  </span>
                  <button type="button" onClick={() => setSelectedCase(null)} className="text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                    Close
                  </button>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{selectedCase.reason}</p>
                {onOpenAudit && (
                  <button
                    type="button"
                    onClick={onOpenAudit}
                    className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                    style={{ color: "var(--brand-primary)" }}
                  >
                    Open Audit trail <ExternalLink size={11} />
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
