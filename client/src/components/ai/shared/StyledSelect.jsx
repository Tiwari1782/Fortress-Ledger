import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";

/**
 * Reusable theme-matched custom dropdown (replaces native boxy <select>).
 * Supports click-outside close, Escape close, optional color dots, and Framer Motion transitions.
 */
export default function StyledSelect({
  value,
  onChange,
  options = [],
  ariaLabel,
  prefixIcon: PrefixIcon = null,
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const active = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold tracking-wide transition-all ai-btn-press focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        style={{
          background: "var(--bg-card)",
          borderColor: open ? "var(--brand-primary)" : "var(--border-default)",
          color: "var(--text-primary)",
          boxShadow: open
            ? "0 0 0 3px rgba(5, 150, 105, 0.12)"
            : "0 1px 2px rgba(15, 23, 42, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.2)",
        }}
      >
        {PrefixIcon && <PrefixIcon size={12} style={{ color: "var(--text-secondary)" }} />}
        {active?.dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${active.dot}`} />}
        <span className="whitespace-nowrap">{active?.label}</span>
        <ChevronDown
          size={12}
          className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          style={{ color: "var(--text-secondary)" }}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="absolute left-0 mt-1.5 min-w-[152px] z-40 rounded-xl border p-1.5 space-y-0.5 backdrop-blur-md"
            style={{
              background: "var(--bg-card)",
              borderColor: "var(--border-default)",
              boxShadow: "0 14px 32px -12px rgba(15, 23, 42, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.18)",
            }}
          >
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-medium tracking-wide transition-colors ${
                      isSelected
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold"
                        : "hover:bg-slate-500/10"
                    }`}
                    style={isSelected ? undefined : { color: "var(--text-primary)" }}
                  >
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      {opt.dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dot}`} />}
                      {opt.label}
                    </span>
                    {isSelected && <Check size={12} style={{ color: "var(--brand-primary)" }} />}
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
