import { useCallback, useEffect, useState } from "react";
import api from "../../../api/axios";

const ENDPOINTS = [
  { key: "accounts", path: "/admin/ai/accounts" },
  { key: "runs", path: "/admin/ai/runs" },
  { key: "evals", path: "/admin/ai/evals" },
  { key: "audit", path: "/admin/ai/audit" },
  { key: "approvals", path: "/admin/ai/approvals" },
];

export default function useAiData() {
  const [accounts, setAccounts] = useState([]);
  const [runs, setRuns] = useState([]);
  const [evals, setEvals] = useState({ runs: [], results: [], failed_cases: [] });
  const [audit, setAudit] = useState({ anchor: {}, entries: [] });
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    const settled = await Promise.allSettled(ENDPOINTS.map((e) => api.get(e.path)));
    const failures = [];

    settled.forEach((res, i) => {
      const ep = ENDPOINTS[i];
      if (res.status === "fulfilled") {
        const data = res.value.data;
        if (ep.key === "accounts") setAccounts(data || []);
        else if (ep.key === "runs") setRuns(data || []);
        else if (ep.key === "evals") setEvals(data || { runs: [], results: [], failed_cases: [] });
        else if (ep.key === "audit") setAudit(data || { anchor: {}, entries: [] });
        else if (ep.key === "approvals") setApprovals(data || []);
      } else {
        const status = res.reason?.response?.status;
        const detail = res.reason?.response?.data?.detail || res.reason?.response?.data?.error || res.reason?.message;
        failures.push(`GET /api${ep.path}${status ? ` (${status})` : ""}${detail ? `: ${detail}` : ""}`);
      }
    });

    if (failures.length > 0) {
      setError(`Failed request(s): ${failures.join(" · ")}`);
    }
    setLoading(false);
  }, []);

  const selectEvalRun = useCallback(async (runId) => {
    if (!runId) return;
    try {
      const res = await api.get(`/admin/ai/evals?run_id=${encodeURIComponent(runId)}`);
      if (res.data) setEvals(res.data);
    } catch (err) {
      const status = err?.response?.status;
      setError(`Failed request(s): GET /api/admin/ai/evals?run_id=${runId}${status ? ` (${status})` : ""}`);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { accounts, runs, evals, audit, approvals, loading, error, refresh, selectEvalRun };
}
