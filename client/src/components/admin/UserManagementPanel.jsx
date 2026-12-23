import { motion, AnimatePresence } from "framer-motion";
import { Users, Trash2, Eye, Lock, Unlock } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/axios";

export default function UserManagementPanel({
  allUsers,
  showDeleteConfirm,
  setShowDeleteConfirm,
  confirmFreeze,
  fetchData,
  navigate,
  fadeUp,
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={17}
      variants={fadeUp}
      className="lg:col-span-3 rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div className="flex items-center justify-between mb-6">
        <h3
          className="font-bold flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          <Users size={18} style={{ color: "var(--brand-primary)" }} /> User
          Management Panel
        </h3>
        <span
          className="text-[10px] font-bold uppercase px-2 py-1 rounded-md border"
          style={{
            borderColor: "var(--border-default)",
            color: "var(--brand-primary)",
            background: "rgba(5,150,105,0.1)",
          }}
        >
          {allUsers.length} Entities
        </span>
      </div>

      {/* Delete Confirmation */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-4 p-4 rounded-xl border-2 border-rose-500/50 bg-rose-500/10"
          >
            <p className="text-sm font-bold text-rose-400 mb-3">
              Delete user{" "}
              <span className="font-mono">{showDeleteConfirm.email}</span> and
              all their data? This action is irreversible.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(null)}
                className="px-4 py-2 rounded-lg text-xs font-bold border"
                style={{
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    await api.delete(`/admin/user/${showDeleteConfirm.id}`);
                    toast.success(`User ${showDeleteConfirm.email} deleted`);
                    setShowDeleteConfirm(null);
                    fetchData();
                  } catch (err) {
                    toast.error(err.response?.data?.error || "Delete failed");
                  }
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-rose-600 flex items-center gap-1"
              >
                <Trash2 size={12} /> Confirm Delete
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr
              className="border-b"
              style={{ borderColor: "var(--border-default)" }}
            >
              <th
                className="text-left py-3 px-2 font-bold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)" }}
              >
                Email
              </th>
              <th
                className="text-left py-3 px-2 font-bold uppercase tracking-wider hidden sm:table-cell"
                style={{ color: "var(--text-secondary)" }}
              >
                Account
              </th>
              <th
                className="text-right py-3 px-2 font-bold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)" }}
              >
                Balance
              </th>
              <th
                className="text-center py-3 px-2 font-bold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)" }}
              >
                Status
              </th>
              <th
                className="text-center py-3 px-2 font-bold uppercase tracking-wider"
                style={{ color: "var(--text-secondary)" }}
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {allUsers.map((u, i) => (
              <tr
                key={i}
                className="border-b hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                style={{ borderColor: "var(--border-default)" }}
                onClick={() => navigate(`/admin/user/${u.id}`)}
              >
                <td className="py-3 px-2">
                  <p
                    className="font-bold truncate max-w-[180px]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {u.email}
                  </p>
                  <p
                    className="text-[10px] mt-0.5"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {u.role} • ID:{u.id}
                  </p>
                </td>
                <td
                  className="py-3 px-2 font-mono hidden sm:table-cell"
                  style={{ color: "var(--text-primary)" }}
                >
                  {u.account_no || "N/A"}
                </td>
                <td
                  className="py-3 px-2 text-right font-mono font-bold"
                  style={{ color: "var(--brand-primary)" }}
                >
                  ${u.balance ? parseFloat(u.balance).toFixed(2) : "0.00"}
                </td>
                <td className="py-3 px-2 text-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${u.status === "ACTIVE" ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" : u.status === "FROZEN" ? "bg-rose-500/10 text-rose-500 border-rose-500/30" : "bg-slate-500/10 text-slate-400 border-slate-500/30"}`}
                  >
                    {u.status || "NONE"}
                  </span>
                </td>
                <td className="py-3 px-2 text-center">
                  <div
                    className="flex items-center justify-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() => navigate(`/admin/user/${u.id}`)}
                      className="p-1.5 rounded-lg border hover:opacity-70 transition-all"
                      style={{
                        borderColor: "var(--border-default)",
                        color: "var(--brand-primary)",
                      }}
                      title="View Details"
                    >
                      <Eye size={12} />
                    </button>
                    {u.account_id && (
                      <button
                        onClick={() =>
                          confirmFreeze(u.account_id, u.account_no, u.status)
                        }
                        className="p-1.5 rounded-lg border hover:opacity-70 transition-all"
                        style={{
                          borderColor: "var(--border-default)",
                          color: u.status === "ACTIVE" ? "#e11d48" : "#10b981",
                        }}
                        title={u.status === "ACTIVE" ? "Freeze" : "Unfreeze"}
                      >
                        {u.status === "ACTIVE" ? (
                          <Lock size={12} />
                        ) : (
                          <Unlock size={12} />
                        )}
                      </button>
                    )}
                    {u.role !== "ADMIN" && (
                      <button
                        onClick={() => setShowDeleteConfirm(u)}
                        className="p-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/10 transition-all text-rose-500"
                        title="Delete User"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
