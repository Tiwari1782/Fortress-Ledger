import { useCallback, useEffect, useState } from "react";
import api from "../../../api/axios";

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
    try {
      const [accRes, runsRes, evalRes, auditRes, appRes] = await Promise.all([
        api.get("/admin/ai/accounts"),
        api.get("/admin/ai/runs"),
        api.get("/admin/ai/evals"),
        api.get("/admin/ai/audit"),
        api.get("/admin/ai/approvals"),
      ]);
      setAccounts(accRes.data || []);
      setRuns(runsRes.data || []);
      setEvals(evalRes.data || { runs: [], results: [], failed_cases: [] });
      setAudit(auditRes.data || { anchor: {}, entries: [] });
      setApprovals(appRes.data || []);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          err.response?.data?.error ||
          "Could not load AI Command Center data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { accounts, runs, evals, audit, approvals, loading, error, refresh };
}
