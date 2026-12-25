export const STATUS_COLOR = {
  waiting: "var(--text-secondary)", // Grey = waiting
  thinking: "rgb(217, 119, 6)", // Amber = running / thinking
  working: "rgb(217, 119, 6)", // Amber = running / working
  done: "var(--brand-primary)", // Emerald green = completed successfully
  failed: "rgb(225, 29, 72)", // Rose red = failed
};

export const NODE_META = {
  ui: { label: "Admin Console", sub: "React", data: "Admin UI state" },
  gate: { label: "FastAPI & Access", sub: "Login & roles", data: "Session cookie & RBAC" },
  guard: { label: "Guardrails", sub: "Phase 5", data: "Input checks & masking" },
  orch: { label: "Orchestrator", sub: "Phase 6", data: "Investigation goal" },
  txn: { label: "Transaction Agent", sub: "Amounts & timing", data: "Transactions (read-only)" },
  net: { label: "Network Agent", sub: "Laundering rings", data: "Fraud summary & spatial logs" },
  pol: { label: "Policy Agent", sub: "Rules via RAG (P5)", data: "AML policy documents" },
  rep: { label: "Report Agent", sub: "Evidence & figures", data: "Masked findings & report" },
  ledger: { label: "Ledger MCP", sub: "Phase 4", data: "Static parameterized SQL" },
  files: { label: "Files MCP", sub: "Phase 4", data: "One allowed folder" },
  web: { label: "Web Search MCP", sub: "Phase 4", data: "Approved templates, no PII" },
  api: { label: "Allowed APIs MCP", sub: "Phase 4", data: "GET allowlist only" },
  db: { label: "PostgreSQL + pgvector", sub: "Ledger & vectors", data: "Neon PostgreSQL" },
  audit: { label: "Audit Chain", sub: "Append-only", data: "ai_audit_logs + external anchor" },
  evals: { label: "Eval Suite", sub: "Phase 3 stub", data: "eval_runs & eval_results" },
};

export const normalizeNode = (raw) => {
  const map = {
    orchestrator: "orch",
    transaction: "txn",
    network: "net",
    policy: "pol",
    report: "rep",
    human_approval: "audit",
    mcp_ledger: "ledger",
    ledger_query_stub: "ledger",
    mcp_files: "files",
    mcp_web: "web",
    mcp_api: "api",
    stub_planner: "orch",
  };
  return map[raw] || raw || "orch";
};

export const WIRES = [
  ["ui", "gate", "M290 48H405"],
  ["gate", "guard", "M595 48H710"],
  ["guard", "orch", "M800 76V102Q800 112 790 112H510Q500 112 500 122V128"],
  ["orch", "txn", "M446 180H150Q140 180 140 190V250"],
  ["orch", "net", "M468 220V232Q468 240 460 240H390Q380 240 380 248V250"],
  ["orch", "pol", "M532 220V232Q532 240 540 240H610Q620 240 620 248V250"],
  ["orch", "rep", "M554 180H850Q860 180 860 190V250"],
  ["txn", "ledger", "M140 344V410"],
  ["net", "ledger", "M350 344V372Q350 382 340 382H172Q162 382 162 392V410"],
  ["pol", "files", "M590 344V372Q590 382 580 382H390Q380 382 380 392V410"],
  ["pol", "web", "M640 344V410"],
  ["ledger", "db", "M140 468V505Q140 520 155 520H180"],
];

export const PIPELINE_STAGES = [
  {
    id: "input",
    label: "Input Checks",
    phase: "Phase 3",
    nodes: ["gate", "guard"],
    checks: ["Admin role confirmed", "UUID & schema validated", "Personal data masked"],
  },
  {
    id: "agents",
    label: "Agents",
    phase: "Phase 4 / 6",
    nodes: ["orch", "txn", "net"],
    checks: ["Goal planned", "Transactions reviewed", "Risk signals checked"],
  },
  {
    id: "tools",
    label: "Tools & RAG",
    phase: "Phase 4 / 5",
    nodes: ["pol", "ledger", "files", "web"],
    checks: ["Read-only MCP queries", "Policy retrieval (P5)", "No PII in web search"],
  },
  {
    id: "guardrails",
    label: "Guardrails",
    phase: "Phase 5",
    nodes: ["guard"],
    checks: ["Citations checked (P5)", "Figures match SQL (P5)"],
  },
  {
    id: "report",
    label: "Report",
    phase: "Phase 3",
    nodes: ["rep", "audit"],
    checks: ["Evidence attached", "Waiting for human approval"],
  },
];

export const TYPOLOGY_LABELS = {
  LAUNDERING_RING: "Laundering rings",
  STRUCTURING: "Structuring",
  RAPID_TRANSFERS: "Rapid transfers",
  IMPOSSIBLE_TRAVEL: "Impossible travel",
  MULE_ACCOUNT: "Mule accounts",
  NORMAL_CONTROL: "Normal accounts",
};
