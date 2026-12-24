import { useState } from "react";
import { Play } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../../api/axios";
import Gauge from "../shared/Gauge";
import { EmptyWell } from "../shared/StateViews";
import EvalCaseBoard from "./EvalCaseBoard";
import EvalTrendChart from "./EvalTrendChart";

export default function EvalsView({ evals, speed = 1, onRefresh }) {
  const [running, setRunning] = useState(false);
  const runs = evals?.runs || [];
  const results = evals?.results || [];
  const latest = runs[0] || null;

  const runStub = async () => {
    setRunning(true);
    try {
      const nextVer = `v0.${runs.length}-stub`;
      await api.post("/admin/ai/evals/run-stub", { version: nextVer, limit: 15 });
      toast.success(`Stub eval ${nextVer} saved to database.`);
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eval run failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div
        className="p-6 rounded-3xl border glass flex flex-wrap items-center justify-between gap-4"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div>
          <h2 className="font-bold flex items-center gap-2.5 flex-wrap" style={{ color: "var(--text-primary)" }}>
            {latest ? `Version ${latest.version} against ${latest.case_count} cases` : "Evaluation Suite (Phase 3 Stub)"}
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400">
              Demo data
            </span>
          </h2>
          <p className="text-xs sm:text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
            {latest ? (
              <>
                {latest.passed_count} passed, {latest.failed_count} failed · Avg latency{" "}
                <span className="font-mono">{latest.avg_latency_ms}ms</span> · Cost{" "}
                <span className="font-mono">${latest.total_cost_usd.toFixed(2)}</span> (free tier)
              </>
            ) : (
              "Run the stub eval once to persist the first versioned baseline in PostgreSQL."
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={runStub}
          disabled={running}
          className="px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg flex items-center gap-2 hover:opacity-90 ai-btn-press disabled:opacity-50"
          style={{ background: "var(--brand-primary)" }}
        >
          <Play size={15} /> {running ? "Running…" : "Run Stub Eval"}
        </button>
      </div>

      {!latest ? (
        <EmptyWell
          title="No eval runs stored yet"
          description="Click Run Stub Eval to evaluate the seeded AML cases and store scores by version."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Gauge label="Accuracy" value={Math.round(latest.accuracy * 100)} />
            <Gauge label="Relevance" value={Math.round(latest.relevance * 100)} />
            <Gauge label="Consistency" value={Math.round(latest.consistency * 100)} />
          </div>
          {results.length > 0 && <EvalCaseBoard results={results} speed={speed} />}
          <EvalTrendChart runs={runs} />
        </>
      )}
    </div>
  );
}
