import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search, User } from "lucide-react";

export default function AccountPicker({ accounts, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef(null);
  const searchRef = useRef(null);

  const selected = useMemo(
    () => accounts.find((a) => a.account_id === value) || accounts[0] || null,
    [accounts, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        (a.account_no || "").toLowerCase().includes(q) ||
        a.account_masked.toLowerCase().includes(q) ||
        a.email_masked.toLowerCase().includes(q) ||
        (a.status || "").toLowerCase().includes(q)
    );
  }, [accounts, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (open) searchRef.current?.focus();
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const choose = (acc) => {
    onChange(acc.account_id);
    setOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && filtered[activeIdx]) {
      e.preventDefault();
      choose(filtered[activeIdx]);
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select target masked account"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-left min-w-[260px] transition-all hover:border-emerald-600/60 ai-btn-press"
        style={{
          background: "var(--bg-card)",
          borderColor: open ? "var(--brand-primary)" : "var(--border-default)",
          color: "var(--text-primary)",
        }}
      >
        <span
          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: "rgba(5, 150, 105, 0.12)", color: "var(--brand-primary)" }}
        >
          <User size={14} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-mono text-xs font-bold leading-tight truncate">
            {selected?.account_no || selected?.account_masked || "Select account"}
          </span>
          <span
            className="block text-[10px] font-medium leading-tight truncate"
            style={{ color: "var(--text-secondary)" }}
          >
            {selected?.email_masked || "No accounts loaded"}
          </span>
        </span>
        <ChevronDown
          size={15}
          className={`shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
          style={{ color: "var(--text-secondary)" }}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-[310px] max-w-[90vw] rounded-2xl border glass shadow-xl z-40 overflow-hidden"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div className="p-2.5 border-b" style={{ borderColor: "var(--border-default)" }}>
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl border"
                style={{ background: "var(--bg-base)", borderColor: "var(--border-default)" }}
              >
                <Search size={14} style={{ color: "var(--text-secondary)" }} />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search account or status…"
                  className="w-full bg-transparent text-xs outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>
            </div>

            <ul role="listbox" className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {filtered.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs" style={{ color: "var(--text-secondary)" }}>
                  No matching accounts
                </li>
              ) : (
                filtered.map((acc, idx) => {
                  const isSel = selected?.account_id === acc.account_id;
                  const isActive = idx === activeIdx;
                  const isFrozen = acc.status === "FROZEN";
                  return (
                    <li key={acc.account_id} role="option" aria-selected={isSel}>
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => choose(acc)}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left transition-colors"
                        style={{
                          background: isSel
                            ? "rgba(5, 150, 105, 0.1)"
                            : isActive
                              ? "var(--bg-base)"
                              : "transparent",
                        }}
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isFrozen ? "bg-rose-500" : "bg-emerald-500"
                          }`}
                        />
                        <span className="flex-1 min-w-0">
                          <span
                            className="block font-mono text-xs font-bold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {acc.account_no || acc.account_masked}
                          </span>
                          <span
                            className="block text-[10px] truncate"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {acc.email_masked}
                          </span>
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border ${
                            isFrozen
                              ? "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {acc.status || "ACTIVE"}
                        </span>
                        {isSel && (
                          <Check size={14} style={{ color: "var(--brand-primary)" }} className="shrink-0" />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
