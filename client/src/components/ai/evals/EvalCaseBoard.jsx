import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { STATUS_COLOR, TYPOLOGY_LABELS } from "../shared/constants";
import { AI_TIMINGS, prefersReducedMotion, scaleMs } from "../shared/timings";

export default function EvalCaseBoard({ results, speed = 1 }) {
  const [revealed, setRevealed] = useState(results.length);

  useEffect(() => {
    setRevealed(0);
  }, [results]);

  useEffect(() => {
    if (revealed >= results.length) return undefined;
    const delay = prefersReducedMotion() ? 0 : scaleMs(AI_TIMINGS.EVAL_STEP_MS, speed);
    const t = setTimeout(() => setRevealed((n) => n + 1), delay);
    return () => clearTimeout(t);
  }, [revealed, results.length, speed]);
  const allTypologies = Object.keys(TYPOLOGY_LABELS);
  const grouped = allTypologies.reduce((acc, key) => {
    acc[key] = results.filter((r) => r.typology === key);
    return acc;
  }, {});
  results.forEach((r) => {
    const k = r.typology || "OTHER";
    if (!grouped[k]) grouped[k] = [];
    if (!TYPOLOGY_LABELS[k]) grouped[k].push(r);
  });

  const defaultPick = results.find((r) => !r.passed) || results[0] || null;
  const [picked, setPicked] = useState(defaultPick);
  const active = picked || defaultPick;

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div
        className="p-6 rounded-3xl border glass lg:col-span-2"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h2 className="font-bold mb-4" style={{ color: "var(--text-primary)" }}>
          Results by Fraud Type
        </h2>
        {Object.entries(grouped).map(([typology, items]) => {
          const passedCount = items.filter((i) => i.passed).length;
          return (
            <div key={typology} className="mb-4 last:mb-0">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-bold" style={{ color: "var(--text-primary)" }}>
                  {TYPOLOGY_LABELS[typology] || typology}
                </span>
                <span className="font-mono font-bold" style={{ color: "var(--text-secondary)" }}>
                  {passedCount} / {items.length}
                </span>
              </div>
              <div
                className="p-2 rounded-xl border flex flex-wrap gap-1.5 min-h-[44px] items-center"
                style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
              >
                {items.length === 0 ? (
                  <span className="text-xs px-2" style={{ color: "var(--text-secondary)" }}>
                    No cases in this run
                  </span>
                ) : items.map((item) => {
                  const globalIdx = results.findIndex((r) => r.case_id === item.case_id);
                  const isTested = globalIdx < revealed;
                  const isRunning = globalIdx === revealed;
                  const isSel = active?.case_id === item.case_id;
                  const bg = !isTested
                    ? isRunning
                      ? STATUS_COLOR.working
                      : "var(--border-default)"
                    : item.passed
                      ? STATUS_COLOR.done
                      : STATUS_COLOR.failed;
                  return (
                    <button
                      key={item.case_id}
                      type="button"
                      onClick={() => setPicked(item)}
                      aria-label={`${item.case_id}: ${!isTested ? "waiting" : item.passed ? "passed" : "failed"}`}
                      className={`w-8 h-8 rounded-lg text-white flex items-center justify-center ai-btn-press ai-smooth ${
                        isSel ? "ring-2 ring-amber-500 ring-offset-1" : ""
                      }`}
                      style={{ background: bg }}
                    >
                      {isTested ? (item.passed ? <Check size={14} /> : <X size={14} />) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="p-6 rounded-3xl border glass"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h2 className="font-bold mb-4" style={{ color: "var(--text-primary)" }}>
          Case Details
        </h2>
        {active ? (
          <div className="space-y-3 text-sm">
            <div className="font-mono text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {active.case_id}
            </div>
            <div
              className="text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--text-secondary)" }}
            >
              {TYPOLOGY_LABELS[active.typology] || active.typology}
            </div>
            <div
              className="p-3 rounded-xl border text-xs"
              style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              Expected: <span className="font-bold">{active.expected_risk}</span>
            </div>
            <div
              className="p-3 rounded-xl border text-xs"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                borderLeftWidth: "3px",
                borderLeftColor: active.passed ? "var(--brand-primary)" : "rgb(225, 29, 72)",
                color: "var(--text-primary)",
              }}
            >
              Actual: <span className="font-bold">{active.actual_risk}</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {active.reason}
            </p>
            <p className="text-xs pt-1" style={{ color: "var(--text-secondary)" }}>
              Latency: <span className="font-mono font-bold">{active.latency_ms}ms</span> · Score:{" "}
              <span className="font-mono font-bold">{active.score}</span>
            </p>
          </div>
        ) : (
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Select any square to inspect expected vs actual output.
          </p>
        )}
      </div>
    </div>
  );
}
