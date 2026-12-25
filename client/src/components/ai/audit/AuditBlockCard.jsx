import { useState } from "react";
import { Check, ChevronDown, Copy, ExternalLink, Info } from "lucide-react";
import toast from "react-hot-toast";
import { NODE_META, normalizeNode } from "../shared/constants";

function shortHash(h) {
  if (!h) return "—";
  return `${String(h).slice(0, 12)}…${String(h).slice(-6)}`;
}

function HashFingerprint({ hash = "" }) {
  const clean = String(hash || "");
  if (clean.length < 16) return null;
  const bars = Array.from({ length: 16 }, (_, i) => {
    const code = parseInt(clean[i] || "0", 16) || 0;
    return 6 + Math.round((code / 15) * 18);
  });
  return (
    <div className="flex items-end gap-0.5 h-6" aria-hidden="true">
      {bars.map((h, i) => (
        <span
          key={i}
          className="w-1.5 rounded-t-sm opacity-80"
          style={{
            height: `${h}px`,
            background: i % 2 === 0 ? "var(--brand-primary)" : "var(--text-secondary)",
          }}
        />
      ))}
    </div>
  );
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

export default function AuditBlockCard({ entry, anchor, onViewCase }) {
  const [showRaw, setShowRaw] = useState(false);
  if (!entry) return null;

  return (
    <div
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
      style={{
        background: "var(--bg-card)",
        borderColor: "var(--border-default)",
        boxShadow: "0 10px 24px -18px rgba(15, 23, 42, 0.3), inset 0 1px 0 rgba(255,255,255,0.2)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-default)" }}>
        <div className="flex items-center gap-3">
          <HashFingerprint hash={entry.chain_hash} />
          <div>
            <p className="font-mono text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
              Block #{entry.id}
            </p>
            <p className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
              {NODE_META[normalizeNode(entry.node)]?.label || entry.node} ·{" "}
              {entry.created_at ? new Date(entry.created_at).toLocaleString() : "—"}
            </p>
          </div>
        </div>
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Action</p>
          <p className="font-semibold mt-0.5" style={{ color: "var(--text-primary)" }}>{entry.action}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Tool & Timing</p>
          <p className="font-mono mt-0.5" style={{ color: "var(--text-primary)" }}>
            {entry.tool || "—"} ({entry.duration_ms || 0}ms)
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Stated Reason</p>
          <p className="mt-0.5 leading-relaxed" style={{ color: "var(--text-primary)" }}>
            {entry.reason || "—"}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Model & Prompt</p>
          <p className="font-mono mt-0.5" style={{ color: "var(--text-secondary)" }}>
            {entry.model_version} · {entry.prompt_version}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Decision</p>
          <p className="font-mono mt-0.5" style={{ color: "var(--text-secondary)" }}>
            {entry.decision || "—"}
          </p>
        </div>
      </div>

      <div className="p-3 rounded-xl border space-y-1.5" style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}>
        <CopyHash label="prev" value={entry.prev_hash || "GENESIS"} />
        <CopyHash label="hash" value={entry.chain_hash} />
        <CopyHash label="saved" value={anchor?.file_hash} />
      </div>

      {/* Collapsible raw data */}
      <div>
        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-bold"
          style={{ color: "var(--text-secondary)" }}
        >
          <ChevronDown size={13} className={`transition-transform ${showRaw ? "rotate-180" : ""}`} />
          {showRaw ? "Hide raw payload" : "Show raw payload"}
        </button>
        {showRaw && (
          <pre
            className="mt-2 p-3 rounded-xl border font-mono text-[11px] whitespace-pre-wrap break-all"
            style={{ background: "var(--bg-base)", borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            {entry.data_ref || "(empty)"}
          </pre>
        )}
      </div>

      <p className="inline-flex items-start gap-1.5 text-[10px] leading-snug" style={{ color: "var(--text-secondary)" }}>
        <Info size={12} className="shrink-0 mt-0.5" />
        Block IDs step by 2 (2, 4, 6…) because the PostgreSQL hash-chain trigger assigns a fresh <span className="font-mono">nextval()</span> inside its advisory lock after the initial identity reservation. Chain links remain intact.
      </p>
    </div>
  );
}
