import { motion } from "framer-motion";
import { Network } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function LaunderingRingsPanel({ launderingRings, fadeUp }) {
  const navigate = useNavigate();
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      custom={14}
      variants={fadeUp}
      className="rounded-3xl border p-6 glass"
      style={{ borderColor: "var(--border-default)" }}
    >
      <div
        className="flex items-center gap-2 mb-4 font-bold"
        style={{ color: "var(--text-primary)" }}
      >
        <Network size={18} style={{ color: "var(--brand-primary)" }} />{" "}
        Recursive CTE (Laundering)
      </div>
      <p className="text-xs mb-4 text-[var(--text-secondary)] leading-relaxed">
        Traces infinite depths using{" "}
        <span className="font-mono text-[var(--brand-primary)]">
          WITH RECURSIVE
        </span>{" "}
        to find closed transfer loops (Money Laundering rings).
      </p>
      <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
        {launderingRings.length === 0 ? (
          <p className="text-[10px] uppercase font-bold text-[var(--text-secondary)]">
            No Suspicious Chains Detected
          </p>
        ) : (
          launderingRings.map((ring, i) => {
            const pathStr = ring.path || "SYSTEM_NODE";
            const nodes = pathStr.split("->");
            const openChainDetail = () => {
              const query = ring.path ? `?path=${encodeURIComponent(ring.path)}` : "";
              navigate(`/admin/chain/${ring.tx_id}${query}`);
            };
            return (
              <div
                key={i}
                role="button"
                tabIndex={0}
                onClick={openChainDetail}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openChainDetail();
                  }
                }}
                title="Click to inspect full transfer path"
                className="p-4 bg-[var(--bg-base)] border border-[var(--border-default)] rounded-2xl cursor-pointer hover:border-[var(--brand-primary)] hover:shadow-[0_0_15px_rgba(5,150,105,0.1)] transition-all duration-300"
              >
                <div className="flex justify-between items-center mb-4">
                  <span className="inline-flex items-center gap-1.5 text-rose-500 font-bold uppercase tracking-wider text-[10px] bg-rose-500/10 px-2 py-0.5 rounded">
                    <Network size={12} /> Suspicious Chain (Depth: {ring.depth})
                  </span>
                  <span
                    className="text-[10px] font-mono font-bold"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Tx: #{ring.tx_id} • ${parseFloat(ring.amount).toLocaleString()}
                  </span>
                </div>

                {/* Visual Graph Flow */}
                <div className="flex flex-wrap items-center gap-y-3">
                  {nodes.map((nodeId, nIdx) => (
                    <div key={nIdx} className="flex items-center">
                      {/* Node */}
                      <div
                        className={`relative w-8 h-8 rounded-full flex items-center justify-center font-mono text-[10px] font-bold border-2 transition-transform duration-300 hover:scale-110 ${nIdx === 0 ? "bg-indigo-500/10 border-indigo-500 text-indigo-400 z-10" : nIdx === nodes.length - 1 ? "bg-amber-500/10 border-amber-500 text-amber-400 z-10" : "bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)] z-10"}`}
                      >
                        {nodeId.substring(0, 3)}
                        {/* Tooltip-like label */}
                        <div className="absolute -bottom-4 text-[8px] uppercase tracking-wider font-sans opacity-70 whitespace-nowrap">
                          {nIdx === 0
                            ? "Origin"
                            : nIdx === nodes.length - 1
                              ? "Terminal"
                              : "Interim"}
                        </div>
                      </div>

                      {/* Connecting Arrow */}
                      {nIdx < nodes.length - 1 && (
                        <div className="flex items-center px-1">
                          <div className="w-4 h-[2px] bg-[var(--border-default)]"></div>
                          <div className="w-0 h-0 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent border-l-[6px] border-l-[var(--border-default)]"></div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </motion.div>
  );
}
