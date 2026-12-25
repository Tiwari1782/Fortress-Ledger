import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

export function LoadingWell({ message = "Loading data…" }) {
  return (
    <div
      className="p-8 rounded-3xl border glass flex flex-col items-center justify-center gap-3 text-center"
      style={{ borderColor: "var(--border-default)" }}
    >
      <Loader2 size={24} className="animate-spin" style={{ color: "var(--brand-primary)" }} />
      <p className="text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
        {message}
      </p>
    </div>
  );
}

export function EmptyWell({ title = "No data yet", description, action }) {
  return (
    <div
      className="p-8 rounded-3xl border glass flex flex-col items-center justify-center gap-2 text-center"
      style={{ borderColor: "var(--border-default)" }}
    >
      <Inbox size={28} style={{ color: "var(--text-secondary)" }} />
      <p className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{title}</p>
      {description && (
        <p className="text-xs max-w-md" style={{ color: "var(--text-secondary)" }}>
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorWell({ message = "Failed to load data.", onRetry }) {
  return (
    <div
      className="p-6 rounded-3xl border glass flex flex-wrap items-center justify-between gap-3"
      style={{ borderColor: "rgba(225, 29, 72, 0.35)" }}
      role="alert"
    >
      <div className="flex items-center gap-3">
        <AlertTriangle size={20} className="text-rose-600" />
        <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          {message}
        </p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-xl border text-xs font-bold ai-btn-press"
          style={{
            background: "var(--bg-card)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        >
          Retry
        </button>
      )}
    </div>
  );
}
