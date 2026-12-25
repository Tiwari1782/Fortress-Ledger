import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  Clock,
  Cpu,
  Database,
  FileCode2,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import Led from "../shared/Led";
import { NODE_META, normalizeNode } from "../shared/constants";

function parseStepRef(rawRef) {
  if (!rawRef) return { pairs: [], rawJson: null, evidence: [] };
  const [mainPart, evPart] = rawRef.split(/\s*\|\s*evidence=/);
  const evidence = evPart
    ? evPart.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  const trimmed = (mainPart || "").trim();
  const jsonMatch = trimmed.match(/^(?:out|args)=(\{.*\}|\[.*\])$/s);
  if (jsonMatch) {
    try {
      return { pairs: [], rawJson: JSON.stringify(JSON.parse(jsonMatch[1]), null, 2), evidence };
    } catch {
      return { pairs: [], rawJson: jsonMatch[1], evidence };
    }
  }

  const pairs = trimmed
    .split(/,\s*/)
    .map((chunk) => {
      const idx = chunk.indexOf("=");
      if (idx === -1) return null;
      return [chunk.slice(0, idx).trim(), chunk.slice(idx + 1).trim()];
    })
    .filter(Boolean);

  return { pairs, rawJson: pairs.length ? null : trimmed, evidence };
}

function evidenceTone(tag) {
  const lower = tag.toLowerCase();
  if (
    lower.includes("near_10k:") && !lower.endsWith(":0") ||
    lower.includes("fraud_summary:") && !lower.endsWith(":0") ||
    lower.includes("spatial_logs:") && !lower.endsWith(":0") ||
    lower.includes("closed_loop:true")
  ) {
    return "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  if (lower.endsWith(":ok") || lower.includes("status:ok")) {
    return "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  return "text-[var(--text-secondary)]";
}

function makeAccountResolver(accounts = []) {
  const map = {};
  accounts.forEach((a) => {
    if (a.account_masked && a.account_no) map[a.account_masked] = a.account_no;
  });
  return (text) => {
    if (!text) return "";
    return String(text).replace(/FL\*+\d{4}/g, (m) => map[m] || m.replace(/\*+/g, ""));
  };
}

export default function ActivityFeed({ events, accounts = [], activePhase, finished }) {
  const cleanDisplay = makeAccountResolver(accounts);
  const reversed = [...events].reverse();
  const [openKey, setOpenKey] = useState(null);
  const [showRaw, setShowRaw] = useState({});

  return (
    <div
      className="p-6 rounded-3xl border glass overflow-y-auto"
      style={{ borderColor: "var(--border-default)", maxHeight: 520 }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <div>
          <h2 className="font-bold text-base" style={{ color: "var(--text-primary)" }}>
            Activity Feed
          </h2>
          <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
            Click any step to inspect tool calls, model used, evidence, and stated reason.
          </p>
        </div>
        <span
          className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border"
          style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
        >
          {events.length} Step(s)
        </span>
      </div>

      {reversed.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Start an investigation to stream real backend steps here.
        </p>
      ) : (
        <div className="space-y-3">
          {reversed.map((e, i) => {
            const key = `${e.run_id}-${e.seq}`;
            const isOpen = openKey === key || (openKey === null && i === 0);
            const isCurrent = i === 0 && !finished;
            const ledStatus =
              isCurrent && (activePhase === "packet" || activePhase === "working")
                ? "working"
                : e.status === "failed"
                  ? "failed"
                  : "done";
            const nodeLabel = NODE_META[normalizeNode(e.node)]?.label || e.node;
            const parsed = parseStepRef(e.data_ref);
            const mergedEvidence = Array.from(
              new Set([...(e.evidence || []), ...parsed.evidence])
            );
            const accentBorder =
              ledStatus === "working"
                ? "rgb(217, 119, 6)"
                : ledStatus === "failed"
                  ? "rgb(225, 29, 72)"
                  : "var(--border-default)";

            return (
              <div
                key={key}
                className="rounded-2xl border overflow-hidden ai-smooth"
                style={{ background: "var(--bg-base)", borderColor: accentBorder }}
              >
                <button
                  type="button"
                  onClick={() => setOpenKey(isOpen ? "__none__" : key)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors hover:opacity-90"
                >
                  <Led status={ledStatus} />
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md border shrink-0" style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                    #{e.seq}
                  </span>
                  <span className="flex-1 text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                    {cleanDisplay(e.action)}
                  </span>
                  {e.model_version && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border" style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                      <Sparkles size={10} style={{ color: "var(--brand-primary)" }} />
                      {e.model_version}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold shrink-0" style={{ color: "var(--text-secondary)" }}>
                    <Clock size={12} /> {e.duration_ms ?? 0}ms
                  </span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    style={{ color: "var(--text-secondary)" }}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div
                        className="px-4 pb-4 pt-3 border-t space-y-3"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        {/* Meta chips */}
                        <div className="flex flex-wrap gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold" style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                            <Cpu size={12} style={{ color: "var(--brand-primary)" }} /> {nodeLabel}
                          </span>
                          {e.tool && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold" style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                              <Wrench size={12} style={{ color: "var(--brand-primary)" }} /> {e.tool}
                            </span>
                          )}
                          {e.model_version && (
                            <span className="sm:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold" style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-secondary)" }}>
                              <Sparkles size={12} /> {e.model_version}
                            </span>
                          )}
                        </div>

                        {/* Stated reason callout */}
                        {e.reason && (
                          <div
                            className="p-3 rounded-xl border text-xs leading-relaxed flex gap-2.5"
                            style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                          >
                            <ShieldAlert size={14} className="shrink-0 mt-0.5" style={{ color: ledStatus === "failed" ? "rgb(225, 29, 72)" : "var(--brand-primary)" }} />
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider block mb-0.5" style={{ color: "var(--text-secondary)" }}>
                                Stated Reason
                              </span>
                              {cleanDisplay(e.reason)}
                            </div>
                          </div>
                        )}

                        {/* Evidence pills */}
                        {mergedEvidence.length > 0 && (
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--text-secondary)" }}>
                              Evidence Signals
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {mergedEvidence.map((tag, idx) => (
                                <span
                                  key={`${tag}-${idx}`}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-semibold ${evidenceTone(tag)}`}
                                  style={
                                    evidenceTone(tag).includes("text-[var")
                                      ? { background: "var(--bg-card)", borderColor: "var(--border-default)" }
                                      : undefined
                                  }
                                >
                                  {cleanDisplay(tag)}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Structured Key/Value Reference */}
                        {parsed.pairs.length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {parsed.pairs.map(([k, v]) => (
                              <div
                                key={k}
                                className="px-3 py-2 rounded-xl border"
                                style={{ background: "var(--bg-card)", borderColor: "var(--border-default)" }}
                              >
                                <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                                  {k.replace(/_/g, " ")}
                                </p>
                                <p className="text-xs font-mono font-bold truncate mt-0.5" style={{ color: "var(--text-primary)" }}>
                                  {cleanDisplay(v)}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Collapsible raw JSON / payload */}
                        {parsed.rawJson && (
                          <div>
                            <button
                              type="button"
                              onClick={() => setShowRaw((r) => ({ ...r, [key]: !r[key] }))}
                              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider hover:opacity-80"
                              style={{ color: "var(--brand-primary)" }}
                            >
                              {parsed.rawJson.startsWith("{") ? <FileCode2 size={12} /> : <Database size={12} />}
                              {showRaw[key] ? "Hide Payload" : "View Payload"}
                            </button>
                            {showRaw[key] && (
                              <pre className="mt-2 p-3 rounded-xl border text-[11px] font-mono overflow-x-auto leading-relaxed" style={{ background: "var(--bg-card)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}>
                                {cleanDisplay(parsed.rawJson)}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
