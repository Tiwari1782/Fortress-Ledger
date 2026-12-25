export const RISK_RANK = { HIGH: 3, MEDIUM: 2, LOW: 1, UNKNOWN: 0 };

export const RISK_STYLES = {
  HIGH: {
    edge: "rgb(225, 29, 72)",
    badgeCls: "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    label: "High Risk",
  },
  MEDIUM: {
    edge: "rgb(217, 119, 6)",
    badgeCls: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    label: "Medium Risk",
  },
  LOW: {
    edge: "var(--brand-primary)",
    badgeCls: "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    label: "Low Risk",
  },
  UNKNOWN: {
    edge: "var(--border-default)",
    badgeCls: "border-slate-400/35 bg-slate-500/10 text-slate-600 dark:text-slate-300",
    label: "Review",
  },
};

const ACTION_TITLES = {
  FLAG_FOR_ANALYST_REVIEW: "Flag for analyst review",
  REQUEST_DOCUMENT_CHECK: "Request document check",
  ESCALATE_COMPLIANCE: "Escalate to compliance",
};

export function extractRiskLevel(reason = "") {
  const m = String(reason).match(/^\[(HIGH|MEDIUM|LOW)\]\s*/i);
  if (m) return m[1].toUpperCase();
  const low = String(reason).toLowerCase();
  if (low.includes("high risk") || low.includes("high-risk")) return "HIGH";
  if (low.includes("medium risk") || low.includes("medium-risk")) return "MEDIUM";
  if (low.includes("low risk") || low.includes("low-risk")) return "LOW";
  return "UNKNOWN";
}

export function cleanReason(reason = "") {
  return String(reason).replace(/^\[(HIGH|MEDIUM|LOW)\]\s*/i, "").trim();
}

export function humanizeActionTitle(actionType = "") {
  if (ACTION_TITLES[actionType]) return ACTION_TITLES[actionType];
  return String(actionType)
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function parseEvidence(evidence = []) {
  const chips = [];
  let loopPath = [];
  const seen = new Set();

  for (const rawItem of evidence) {
    const raw = String(rawItem || "").trim();
    if (!raw || seen.has(raw)) continue;
    seen.add(raw);

    const idx = raw.indexOf(":");
    if (idx === -1) continue;
    const key = raw.slice(0, idx).trim().toLowerCase();
    const val = raw.slice(idx + 1).trim();

    if (key === "account" || key === "get_recent_transactions" || key === "get_account_summary") {
      continue;
    }
    if (key === "loop_path") {
      const nodes = val.split("->").map((s) => s.trim()).filter(Boolean);
      if (nodes.length >= 3) loopPath = nodes;
      continue;
    }

    const n = Number(val);
    if (key === "tx_count") {
      chips.push({ kind: "tx", label: `${val} ${n === 1 ? "transaction" : "transactions"}`, raised: false });
    } else if (key === "fraud_summary") {
      chips.push({ kind: "fraud", label: `${val} fraud ${n === 1 ? "flag" : "flags"}`, raised: n > 0 });
    } else if (key === "spatial_logs") {
      chips.push({ kind: "travel", label: `${val} travel ${n === 1 ? "alert" : "alerts"}`, raised: n > 0 });
    } else if (key === "near_10k") {
      chips.push({ kind: "structuring", label: `${val} near-$10k ${n === 1 ? "transfer" : "transfers"}`, raised: n > 0 });
    } else if (key === "suspicious_loops") {
      chips.push({ kind: "loop", label: `${val} suspicious ${n === 1 ? "loop" : "loops"}`, raised: n > 0 });
    } else if (key === "closed_loop") {
      const isTrue = val.toLowerCase() === "true";
      chips.push({ kind: "loop", label: isTrue ? "Closed loop detected" : "No closed loop", raised: isTrue });
    } else if (key === "open_chains") {
      chips.push({ kind: "chains", label: `${val} open ${n === 1 ? "chain" : "chains"}`, raised: false });
    } else {
      chips.push({ kind: "info", label: `${key.replace(/_/g, " ")}: ${val}`, raised: false });
    }
  }

  return { chips, loopPath };
}
