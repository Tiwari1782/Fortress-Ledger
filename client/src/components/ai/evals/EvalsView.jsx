import { useMemo, useState } from "react";
import { Check, ExternalLink, Play, X } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import Gauge from "../shared/Gauge";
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

export default function EvalsView({ evals, onRefresh, onOpenAudit }) {
  const [running, setRunning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [groupFilter, setGroupFilter] = useState("all");
  const [caseFilter, setCaseFilter] = useState("all");
  const [selectedCase, setSelectedCase] = useState(null);

  const runs = evals?.runs || [];
  const results = evals?.results || [];
  const metrics = evals?.metrics || {};
  const latest = runs[0] || null;

  const comparableRuns = useMemo(() => {
    if (!latest) return [];
    const targetGroup = groupFilter === "all" ? RUN_GROUP(latest) : groupFilter;
    return runs.filter((r) => RUN_GROUP(r) === targetGroup);
  }, [runs, latest, groupFilter]);

  const activeRun = comparableRuns[0] || latest;
  const prevRun = comparableRuns[1] || null;
  const accTrend = [...comparableRuns].reverse().map((r) => Math.round((r.accuracy || 0) * 100));

  const deltaAcc =
    activeRun && prevRun ? Math.round((activeRun.accuracy - prevRun.accuracy) * 100) : null;

  const filteredCases = useMemo(() => {
    return results.filter((c) => {
      if (caseFilter === "passed" && !c.passed) return false;
      if (caseFilter === "failed" && c.passed) return false;
      return true;
    });
  }, [results, caseFilter]);

  const runStub = async () => {
    setRunning(true);
    setProgressPct(25);
    try {
      const nextVer = `v0.${runs.length}-stub`;
      await api.post("/admin/ai/evals/run-stub", { version: nextVer, limit: 15 });
      setProgressPct(100);
      toast.success(`Stub eval ${nextVer} saved.`);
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
  const consistencyMeasured = metrics.consistency !== null && metrics.consistency !== undefined;
  const runGroupLabel = activeRun ? RUN_GROUP(activeRun).replace("_", " ").toUpperCase() : "NONE";

  return (
    <div className="space-y-6">
      {/* Header & scope controls (never mix stub, dev, and held-out!) */}
      <div
        className="p-5 sm:p-6 rounded-3xl border glass space-y-3"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--text-primary)" }}>
              {activeRun ? `Run ${activeRun.version}` : "Evaluation Suite"}
              {activeRun && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {runGroupLabel}
                </span>
              )}
              {activeRun?.demo && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  Demo data
                </span>
              )}
            </h2>
            <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
              {activeRun ? (
                <>
                  Model <span className="font-mono font-semibold">{activeRun.model_version}</span> · Prompt{" "}
                  <span className="font-mono font-semibold">{activeRun.prompt_version}</span> ·{" "}
                  {activeRun.passed_count} of {activeRun.case_count} passed
                </>
              ) : (
                "No eval runs persisted yet."
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={runStub}
              disabled={running}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow flex items-center gap-1.5 hover:opacity-90 ai-btn-press disabled:opacity-50"
              style={{ background: "var(--brand-primary)" }}
            >
              <Play size={13} /> {running ? "Running…" : "Run Stub Eval"}
            </button>
          </div>
        </div>

        {running && (
          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-base)" }}>
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${progressPct}%`, background: "var(--brand-primary)" }}
            />
          </div>
        )}
      </div>

      {!activeRun ? (
        <EmptyWell
          title="No eval runs stored yet"
          description="Run the eval CLI or click Run Stub Eval to persist a baseline."
        />
      ) : (
        <>
          {/* Headline truthful KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <EvalMetricCard
              label="Accuracy"
              value={pct(metrics.accuracy)}
              displayText={metrics.accuracy !== null ? `${pct(metrics.accuracy)}%` : undefined}
              subText={`${metrics.passed_count ?? 0} of ${metrics.case_count ?? 0}`}
              delta={deltaAcc}
              trend={accTrend}
              tooltip="Fraction of all cases (including timeouts/errors as failures) answered correctly."
            />
            <EvalMetricCard
              label="Precision"
              value={pct(metrics.precision)}
              displayText={metrics.precision !== null ? `${pct(metrics.precision)}%` : undefined}
              subText={`${metrics.tp ?? 0} caught / ${(metrics.tp ?? 0) + (metrics.fp ?? 0)} flagged`}
              tooltip="Of flagged accounts, how many were truly fraudulent."
            />
            <EvalMetricCard
              label="Recall"
              value={pct(metrics.recall)}
              displayText={metrics.recall !== null ? `${pct(metrics.recall)}%` : undefined}
              subText={`${metrics.tp ?? 0} of ${(metrics.tp ?? 0) + (metrics.fn ?? 0)} fraud`}
              tooltip="Of all real fraud cases, how many the investigator caught."
            />
            <EvalMetricCard
              label="F1 Score"
              value={pct(metrics.f1)}
              displayText={metrics.f1 !== null ? `${pct(metrics.f1)}%` : undefined}
              subText={`FP ${metrics.fp ?? 0} · FN ${metrics.fn ?? 0}`}
              tooltip="Harmonic mean of precision and recall."
            />
            <EvalMetricCard
              label="Completion Rate"
              value={pct(metrics.completion_rate)}
              displayText={metrics.completion_rate !== null ? `${pct(metrics.completion_rate)}%` : undefined}
              subText={`${metrics.incomplete_count ?? 0} timeout · ${metrics.rate_limit_count ?? 0} rate-limit`}
              tooltip="Percent of cases that completed without timeout or provider error."
            />
            <EvalMetricCard
              label="Avg Latency"
              value={metrics.avg_latency_ms}
              displayText={metrics.avg_latency_ms !== null ? `${(metrics.avg_latency_ms / 1000).toFixed(1)}s` : undefined}
              subText="Mean per case"
              tooltip="Average wall-clock latency across completed cases."
            />
            <EvalMetricCard
              label="p95 Latency"
              value={metrics.p95_latency_ms}
              displayText={metrics.p95_latency_ms !== null ? `${(metrics.p95_latency_ms / 1000).toFixed(1)}s` : undefined}
              subText="95th percentile"
              tooltip="Worst typical latency (95% of cases finish faster than this)."
            />
            <EvalMetricCard
              label="Consistency"
              value={consistencyMeasured ? pct(metrics.consistency) : null}
              subText="Requires 3-repeat run"
              tooltip="Same verdict across 3 repeated runs on a fixed subset."
            />
          </div>

          {/* 3 Dial Gauges */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <Gauge label="Accuracy" value={pct(metrics.accuracy) ?? 0} />
            <Gauge label="Recall" value={pct(metrics.recall) ?? 0} />
            <div className="relative">
              <Gauge label="Consistency" value={consistencyMeasured ? pct(metrics.consistency) : 0} />
              {!consistencyMeasured && (
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-slate-400/35 bg-slate-500/10 text-slate-500">
                  Not measured
                </span>
              )}
            </div>
          </div>

          {/* Confusion Matrix + Score by Fraud Type */}
          <EvalConfusionAndBreakdown metrics={metrics} results={results} />

          {/* Version comparison chart (comparable runs only) */}
          <EvalTrendChart runs={comparableRuns} />

          {/* Filterable Case Table */}
          <div
            className="p-5 sm:p-6 rounded-3xl border glass space-y-4"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                Cases ({filteredCases.length})
              </h3>
              <div className="flex items-center gap-1.5">
                {["all", "passed", "failed"].map((f) => (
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
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.map((c) => (
                    <tr
                      key={c.case_id}
                      onClick={() => setSelectedCase(c)}
                      className="border-b cursor-pointer hover:bg-slate-500/5 transition-colors"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <td className="py-2.5 pr-3 font-mono font-bold" style={{ color: "var(--text-primary)" }}>{c.case_id}</td>
                      <td className="py-2.5 pr-3" style={{ color: "var(--text-secondary)" }}>{TYPOLOGY_LABELS[c.typology] || c.typology}</td>
                      <td className="py-2.5 pr-3 font-semibold" style={{ color: "var(--text-primary)" }}>{c.expected_risk}</td>
                      <td className="py-2.5 pr-3 font-semibold" style={{ color: c.passed ? "var(--brand-primary)" : "rgb(225, 29, 72)" }}>{c.actual_risk}</td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${c.passed ? "bg-emerald-500/12 text-emerald-600" : "bg-rose-500/12 text-rose-600"}`}>
                          {c.passed ? <Check size={11} /> : <X size={11} />}
                          {c.passed ? "Pass" : "Fail"}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono" style={{ color: "var(--text-secondary)" }}>{c.latency_ms}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedCase && (
              <div
                className="rounded-2xl border p-4 space-y-2"
                style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                    {selectedCase.case_id} — {selectedCase.expected_risk} vs {selectedCase.actual_risk}
                  </span>
                  <button type="button" onClick={() => setSelectedCase(null)} className="text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
                    Close
                  </button>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                  {selectedCase.reason}
                </p>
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
