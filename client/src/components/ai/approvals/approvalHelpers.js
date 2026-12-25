export const RISK_RANK = { HIGH: 3, MEDIUM: 2, LOW: 1, UNKNOWN: 0 };

const UUID_RE = /\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/g;

export function maskUuids(text = "") {
  return String(text || "").replace(UUID_RE, "[id-redacted]");
}

export const RISK_STYLES = {
  HIGH: {
    edge: "rgb(225, 29, 72)",
    dot: "bg-rose-500",
    badgeCls: "border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400",
    label: "High",
  },
  MEDIUM: {
    edge: "rgb(217, 119, 6)",
    dot: "bg-amber-500",
    badgeCls: "border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400",
    label: "Medium",
  },
  LOW: {
    edge: "var(--brand-primary)",
    dot: "bg-emerald-500",
    badgeCls: "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    label: "Low",
  },
  UNKNOWN: {
    edge: "var(--border-default)",
    dot: "bg-slate-400",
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
  return maskUuids(String(reason).replace(/^\[(HIGH|MEDIUM|LOW)\]\s*/i, "").trim());
}

export function humanizeActionTitle(actionType = "") {
  if (ACTION_TITLES[actionType]) return ACTION_TITLES[actionType];
  return String(actionType)
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export const FRIENDLY_TOOL_NAMES = {
  get_account_summary: "Account summary",
  get_recent_transactions: "Recent transactions",
  check_laundering_loops: "Laundering loop check",
  list_policy_files: "Policy index",
  read_policy_file: "Policy document",
  ping_policy_index: "Policy health check",
  search_aml_typology: "AML typology lookup",
  fetch_allowlisted_get: "External GET check",
  mcp_ledger: "Ledger database query",
  mcp_files: "Policy folder lookup",
  mcp_web: "Web template check",
  mcp_api: "Allowlisted API call",
  llm_fallback: "Backup model switch",
  llm_decide: "Model decision step",
};

export function friendlyToolName(raw = "") {
  return FRIENDLY_TOOL_NAMES[raw] || String(raw).replace(/_/g, " ");
}

export function isAlreadyFrozen(item) {
  return /\bfrozen\b/i.test(cleanReason(item?.stated_reason || ""));
}
export function formatShortTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function parseEvidence(evidence = []) {
  const raised = [];
  const checkedZero = [];
  const neutral = [];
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
    if (key === "fraud_summary") {
      const item = { kind: "fraud", label: n === 1 ? "Fraud flag" : "Fraud flags", value: String(val), rawVal: n };
      (n > 0 ? raised : checkedZero).push(item);
    } else if (key === "spatial_logs") {
      const item = { kind: "travel", label: n === 1 ? "Travel alert" : "Travel alerts", value: String(val), rawVal: n };
      (n > 0 ? raised : checkedZero).push(item);
    } else if (key === "near_10k") {
      const item = { kind: "structuring", label: "Near-$10k tx", value: String(val), rawVal: n };
      (n > 0 ? raised : checkedZero).push(item);
    } else if (key === "suspicious_loops") {
      const item = { kind: "loop", label: n === 1 ? "Suspicious loop" : "Suspicious loops", value: String(val), rawVal: n };
      (n > 0 ? raised : checkedZero).push(item);
    } else if (key === "closed_loop") {
      const isTrue = val.toLowerCase() === "true";
      const item = {
        kind: "loop",
        label: isTrue ? "Closed loop found" : "No closed loop",
        value: isTrue ? "Found" : "0",
        rawVal: isTrue ? 1 : 0,
      };
      (isTrue ? raised : checkedZero).push(item);
    } else if (key === "tx_count") {
      neutral.push({ kind: "tx", label: "Transactions", value: String(val), rawVal: n });
    } else if (key === "open_chains") {
      neutral.push({ kind: "chains", label: "Open chains", value: String(val), rawVal: n });
    }
  }

  return { raised, checkedZero, neutral, loopPath };
}

export function topSignalLabel(item) {
  const { raised, neutral } = parseEvidence(item.evidence);
  if (raised.length > 0) {
    const first = raised[0];
    if (first.kind === "loop" && first.value === "Found") return "Closed loop found";
    return `${first.value} ${first.label.toLowerCase()}`;
  }
  const low = cleanReason(item.stated_reason).toLowerCase();
  if (low.includes("frozen")) return "Account frozen";
  if (neutral.length > 0) return `${neutral[0].value} ${neutral[0].label.toLowerCase()}`;
  return humanizeActionTitle(item.action_type);
}

export function buildFlagBullets(item) {
  const bullets = [];
  const { raised, neutral } = parseEvidence(item.evidence);
  const cleaned = cleanReason(item.stated_reason);
  if (/\bfrozen\b/i.test(cleaned)) {
    bullets.push("Account status is currently frozen pending review.");
  }
  for (const sig of raised) {
    if (sig.kind === "fraud") bullets.push(`${sig.value} prior fraud summary ${sig.rawVal === 1 ? "hit" : "hits"} recorded on this account.`);
    else if (sig.kind === "travel") bullets.push(`${sig.value} impossible-travel spatial ${sig.rawVal === 1 ? "alert" : "alerts"} detected.`);
    else if (sig.kind === "structuring") bullets.push(`${sig.value} outbound ${sig.rawVal === 1 ? "transfer" : "transfers"} just below the $10,000 threshold.`);
    else if (sig.kind === "loop") bullets.push(sig.value === "Yes" ? "Closed transfer loop observed in recent activity." : `${sig.value} time-bounded, similar-amount ${sig.rawVal === 1 ? "loop" : "loops"} detected.`);
  }
  if (bullets.length < 3 && neutral.length > 0) {
    const tx = neutral.find((x) => x.kind === "tx");
    if (tx) bullets.push(`Reviewed ${tx.value} total transactions on the ledger.`);
  }
  if (bullets.length === 0 && cleaned) {
    const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean).slice(0, 2);
    return sentences;
  }
  return bullets.slice(0, 3);
}

export function groupByAccount(items = []) {
  const map = new Map();
  for (const item of items) {
    const key = item.target_masked || item.id;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return Array.from(map.entries()).map(([account, history]) => {
    const sorted = [...history].sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
    return {
      key: account,
      latest: sorted[0],
      history: sorted,
      count: sorted.length,
    };
  });
}
