import { motion } from "framer-motion";
import {
  HardDrive,
  Database,
  Eye,
  Activity,
  Server,
  History,
  Layers,
  Download,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/axios";

export default function BackupPanel({
  backupInfo,
  backupLoading,
  setBackupLoading,
  fadeUp,
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={19}
      variants={fadeUp}
      className="rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div
        className="flex items-center gap-2 mb-4 font-bold"
        style={{ color: "var(--text-primary)" }}
      >
        <HardDrive size={18} style={{ color: "var(--brand-primary)" }} />{" "}
        Database Backup
      </div>
      <p
        className="text-xs mb-5 leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        Export a complete SQL dump including all tables, views, triggers, stored
        procedures, and events.
      </p>

      {/* Backup Info Stats */}
      {backupInfo && (
        <div className="space-y-3 mb-5">
          <div className="grid grid-cols-2 gap-2">
            {[
              {
                label: "Tables",
                value: backupInfo.summary.table_count,
                icon: <Database size={12} />,
              },
              {
                label: "Views",
                value: backupInfo.summary.view_count,
                icon: <Eye size={12} />,
              },
              {
                label: "Triggers",
                value: backupInfo.summary.trigger_count,
                icon: <Activity size={12} />,
              },
              {
                label: "Procedures",
                value: backupInfo.summary.procedure_count,
                icon: <Server size={12} />,
              },
              {
                label: "Events",
                value: backupInfo.summary.event_count,
                icon: <History size={12} />,
              },
              {
                label: "Functions",
                value: backupInfo.summary.function_count,
                icon: <Layers size={12} />,
              },
            ].map((item, i) => (
              <div
                key={i}
                className="flex items-center gap-2 p-2 rounded-lg border"
                style={{
                  borderColor: "var(--border-default)",
                  background: "var(--bg-base)",
                }}
              >
                <span style={{ color: "var(--brand-primary)" }}>
                  {item.icon}
                </span>
                <div>
                  <p
                    className="text-[10px] font-bold uppercase"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {item.label}
                  </p>
                  <p
                    className="text-sm font-extrabold font-mono"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {item.value}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div
            className="p-3 rounded-xl border"
            style={{
              borderColor: "var(--border-default)",
              background: "var(--bg-base)",
            }}
          >
            <div
              className="flex justify-between text-[10px] font-bold"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>Total Rows</span>
              <span
                className="font-mono"
                style={{ color: "var(--text-primary)" }}
              >
                {backupInfo.summary.total_rows?.toLocaleString()}
              </span>
            </div>
            <div
              className="flex justify-between text-[10px] font-bold mt-1"
              style={{ color: "var(--text-secondary)" }}
            >
              <span>Database Size</span>
              <span
                className="font-mono"
                style={{ color: "var(--brand-primary)" }}
              >
                {backupInfo.summary.total_size_mb} MB
              </span>
            </div>
          </div>

          {/* Table List */}
          <div className="max-h-[120px] overflow-y-auto space-y-1">
            {backupInfo.tables.map((t, i) => (
              <div
                key={i}
                className="flex justify-between items-center px-2 py-1 rounded text-[10px] font-mono"
                style={{ background: "var(--bg-base)" }}
              >
                <span style={{ color: "var(--text-primary)" }}>{t.name}</span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {t.rows} rows
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Download Button */}
      <button
        onClick={async () => {
          setBackupLoading(true);
          try {
            const res = await api.get("/admin/backup", { responseType: "blob" });
            const blob = new Blob([res.data], { type: "application/sql" });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `fortress_ledger_backup_${new Date().toISOString().slice(0, 10)}.sql`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            toast.success("Database backup downloaded successfully");
          } catch (e) {
            toast.error("Backup generation failed");
          } finally {
            setBackupLoading(false);
          }
        }}
        disabled={backupLoading}
        className="w-full py-3.5 rounded-xl text-sm font-bold text-white shadow-lg flex items-center justify-center gap-2 transition-all hover:opacity-90 disabled:opacity-50"
        style={{ background: "var(--brand-primary)" }}
      >
        {backupLoading ? (
          <Activity size={14} className="animate-spin" />
        ) : (
          <Download size={14} />
        )}
        {backupLoading ? "Generating Backup..." : "Export SQL Dump"}
      </button>
    </motion.div>
  );
}
