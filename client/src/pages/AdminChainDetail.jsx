import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Globe,
  Network,
  Repeat,
  ShieldAlert,
  User,
} from "lucide-react";
import api from "../api/axios";

const fmtMoney = (val) =>
  Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const fmtTime = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
};

export default function AdminChainDetail() {
  const { txId } = useParams();
  const [searchParams] = useSearchParams();
  const pathParam = searchParams.get("path") || "";
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    const query = pathParam ? `?path=${encodeURIComponent(pathParam)}` : "";
    api
      .get(`/admin/laundering-rings/${txId}${query}`)
      .then((res) => setDetail(res.data))
      .catch((err) => {
        setError(err.response?.data?.detail || err.response?.data?.error || "Failed to load chain details");
      })
      .finally(() => setLoading(false));
  }, [txId, pathParam]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-sm font-mono font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Tracing transfer chain...
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4">
        <div
          className="rounded-3xl border p-8 glass max-w-lg w-full text-center"
          style={{ borderColor: "var(--border-default)" }}
        >
          <AlertTriangle size={32} className="text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold mb-2" style={{ color: "var(--text-primary)" }}>
            Chain Not Available
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mb-6">{error || "No data returned."}</p>
          <button
            onClick={() => navigate("/admin")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold hover:border-[var(--brand-primary)] transition-colors"
            style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
          >
            <ArrowLeft size={14} /> Back to Admin
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <button
            onClick={() => navigate("/admin")}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--brand-primary)] transition-colors"
          >
            <ArrowLeft size={14} /> Back to Admin Console
          </button>
          <h1
            className="text-2xl sm:text-3xl font-extrabold flex items-center gap-3"
            style={{ color: "var(--text-primary)" }}
          >
            <Network size={26} style={{ color: "var(--brand-primary)" }} />
            Suspicious Chain Investigation
          </h1>
          <p className="text-xs font-mono text-[var(--text-secondary)] break-all">
            Target Tx: #{detail.tx_id}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
            <ShieldAlert size={14} /> Depth: {detail.depth}
          </span>
          {detail.is_closed_loop && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Repeat size={14} /> Closed Loop Detected
            </span>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border p-5 glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <p className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-secondary)] mb-1">
            Total Traced Volume
          </p>
          <p className="text-2xl font-extrabold font-mono" style={{ color: "var(--text-primary)" }}>
            ${fmtMoney(detail.total_volume)}
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="rounded-3xl border p-5 glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <p className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-secondary)] mb-1">
            Accounts Involved
          </p>
          <p className="text-2xl font-extrabold font-mono" style={{ color: "var(--text-primary)" }}>
            {detail.nodes.length}
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="rounded-3xl border p-5 glass"
          style={{ borderColor: "var(--border-default)" }}
        >
          <p className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-secondary)] mb-1">
            Target Hop Amount
          </p>
          <p className="text-2xl font-extrabold font-mono text-rose-500">
            ${fmtMoney(detail.target_amount)}
          </p>
        </motion.div>
      </div>

      {/* Full Path Visual Flow */}
      <div
        className="rounded-3xl border p-6 glass"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h2 className="text-sm font-bold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
          <Network size={16} style={{ color: "var(--brand-primary)" }} /> Full Transfer Path
        </h2>
        <div className="flex flex-wrap items-center gap-y-4 gap-x-2">
          {detail.nodes.map((node, idx) => {
            const hop = detail.hops[idx];
            const ringClass =
              node.position_role === "ORIGIN"
                ? "border-indigo-500 bg-indigo-500/10"
                : node.position_role === "TERMINAL"
                  ? "border-amber-500 bg-amber-500/10"
                  : "border-[var(--border-default)] bg-[var(--bg-base)]";

            return (
              <div key={`${node.account_id}-${idx}`} className="flex items-center gap-2">
                <button
                  onClick={() => node.user_id && navigate(`/admin/user/${node.user_id}`)}
                  disabled={!node.user_id}
                  className={`text-left p-4 rounded-2xl border-2 min-w-[180px] transition-all hover:scale-[1.02] disabled:opacity-70 ${ringClass}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      #{node.step} {node.position_role}
                    </span>
                    <span
                      className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        node.status === "ACTIVE"
                          ? "bg-emerald-500/10 text-emerald-500"
                          : "bg-rose-500/10 text-rose-500"
                      }`}
                    >
                      {node.status}
                    </span>
                  </div>
                  <p className="text-xs font-mono font-bold" style={{ color: "var(--text-primary)" }}>
                    {node.account_no}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate max-w-[165px]">
                    {node.email}
                  </p>
                  <p className="text-[11px] font-mono font-semibold mt-1 text-[var(--brand-primary)]">
                    Bal: ${fmtMoney(node.balance)}
                  </p>
                </button>

                {hop && (
                  <div className="flex flex-col items-center px-1">
                    <span className="text-[10px] font-mono font-bold text-rose-500 whitespace-nowrap">
                      ${fmtMoney(hop.amount)}
                    </span>
                    <ArrowRight size={18} className="text-[var(--text-secondary)]" />
                    <span className="text-[9px] uppercase text-[var(--text-secondary)]">
                      Hop {hop.hop}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Step-by-Step Hop Ledger */}
      <div
        className="rounded-3xl border p-6 glass overflow-x-auto"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h2 className="text-sm font-bold mb-4" style={{ color: "var(--text-primary)" }}>
          Hop-by-Hop Transaction Ledger
        </h2>
        <table className="w-full text-left text-xs min-w-[760px]">
          <thead>
            <tr className="border-b text-[10px] uppercase tracking-wider text-[var(--text-secondary)]" style={{ borderColor: "var(--border-default)" }}>
              <th className="py-2 pr-3">Hop</th>
              <th className="py-2 pr-3">From</th>
              <th className="py-2 pr-3">To</th>
              <th className="py-2 pr-3">Amount</th>
              <th className="py-2 pr-3">Merchant / Category</th>
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Tx ID</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
            {detail.hops.map((hop) => (
              <tr
                key={`${hop.hop}-${hop.tx_id || "missing"}`}
                className={hop.is_target ? "bg-rose-500/5" : ""}
              >
                <td className="py-3 pr-3 font-mono font-bold" style={{ color: "var(--text-primary)" }}>
                  #{hop.hop} {hop.is_target && <span className="ml-1 text-[9px] text-rose-500 uppercase">Target</span>}
                </td>
                <td className="py-3 pr-3">
                  <div className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>{hop.from_account_no}</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">{hop.from_email}</div>
                </td>
                <td className="py-3 pr-3">
                  <div className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>{hop.to_account_no}</div>
                  <div className="text-[10px] text-[var(--text-secondary)]">{hop.to_email}</div>
                </td>
                <td className="py-3 pr-3 font-mono font-bold text-rose-500">
                  ${fmtMoney(hop.amount)}
                </td>
                <td className="py-3 pr-3 text-[var(--text-secondary)]">
                  <div>{hop.merchant || hop.type}</div>
                  <div className="text-[10px]">{hop.description || hop.category || "—"}</div>
                </td>
                <td className="py-3 pr-3 text-[10px] font-mono text-[var(--text-secondary)]">
                  {fmtTime(hop.created_at)}
                </td>
                <td className="py-3 pr-3 text-[10px] font-mono text-[var(--text-secondary)] break-all max-w-[180px]">
                  {hop.tx_id || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Related Risk Signals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl border p-6 glass" style={{ borderColor: "var(--border-default)" }}>
          <h2 className="text-sm font-bold mb-3 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <User size={16} style={{ color: "var(--brand-primary)" }} /> Velocity / Fraud Summary Hits
          </h2>
          {detail.fraud_signals.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No fraud summary entries for accounts in this chain.</p>
          ) : (
            <div className="space-y-2">
              {detail.fraud_signals.map((sig, i) => (
                <div
                  key={`${sig.account_no}-${i}`}
                  className="p-3 rounded-xl border bg-[var(--bg-base)] flex justify-between items-center text-xs"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div>
                    <div className="font-mono font-bold" style={{ color: "var(--text-primary)" }}>{sig.account_no}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">{sig.tx_count} flagged tx</div>
                  </div>
                  <div className="font-mono font-bold text-rose-500">${fmtMoney(sig.total_volume)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border p-6 glass" style={{ borderColor: "var(--border-default)" }}>
          <h2 className="text-sm font-bold mb-3 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <Globe size={16} style={{ color: "var(--brand-primary)" }} /> Impossible Travel Logs
          </h2>
          {detail.spatial_logs.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">No spatial anomaly logs for users in this chain.</p>
          ) : (
            <div className="space-y-2">
              {detail.spatial_logs.map((sp, i) => (
                <div
                  key={`${sp.user_id}-${i}`}
                  className="p-3 rounded-xl border bg-[var(--bg-base)] flex justify-between items-center text-xs"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <div>
                    <div className="font-semibold" style={{ color: "var(--text-primary)" }}>{sp.email || sp.user_id}</div>
                    <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                      {sp.previous_coords} → {sp.attempted_coords}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-amber-500">
                    {Number(sp.calculated_speed_kmh).toLocaleString()} km/h
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
