import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Layers,
  LayoutDashboard,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { key: "overview", label: "Overview", Icon: LayoutDashboard },
  { key: "fraud", label: "Surveillance & Fraud", Icon: ShieldAlert },
  { key: "users", label: "Users & Approvals", Icon: Users },
  { key: "audit", label: "Database & Audit", Icon: Database },
  { key: "all", label: "All Panels", Icon: Layers },
];

export default function AdminSidebar({
  activeSection,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onOpenAi,
  badges = {},
}) {
  const renderNav = (isMobile = false) => (
    <div className="flex flex-col h-full gap-2 p-3">
      <div className="flex items-center justify-between px-2 py-2 mb-1">
        {(!collapsed || isMobile) && (
          <span
            className="text-[10px] font-bold uppercase tracking-wider"
            style={{ color: "var(--text-secondary)" }}
          >
            Console
          </span>
        )}
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="p-1.5 rounded-lg border"
            style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
          >
            <X size={15} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1.5 rounded-lg border hover:opacity-80 transition-opacity ml-auto"
            style={{ borderColor: "var(--border-default)", color: "var(--text-secondary)" }}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        )}
      </div>

      <nav className="space-y-1.5 flex-1" aria-label="Admin sections">
        {NAV_ITEMS.map(({ key, label, Icon }) => {
          const active = activeSection === key;
          const badge = badges[key] || 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                onSelect(key);
                if (isMobile) onCloseMobile();
              }}
              title={collapsed && !isMobile ? label : undefined}
              className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left text-xs font-bold transition-all active:scale-[0.98]"
              style={
                active
                  ? { background: "var(--brand-primary)", color: "#ffffff" }
                  : { color: "var(--text-secondary)" }
              }
            >
              <Icon size={16} className="shrink-0" />
              {(!collapsed || isMobile) && (
                <>
                  <span className="flex-1 truncate">{label}</span>
                  {badge > 0 && (
                    <span
                      className="font-mono text-[10px] px-1.5 py-0.5 rounded-md font-bold"
                      style={
                        active
                          ? { background: "rgba(255,255,255,0.22)", color: "#ffffff" }
                          : { background: "rgba(217,119,6,0.12)", color: "rgb(217,119,6)" }
                      }
                    >
                      {badge}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}

        <div className="my-3 border-t" style={{ borderColor: "var(--border-default)" }} />

        <button
          type="button"
          onClick={onOpenAi}
          title={collapsed && !isMobile ? "AI Command Center" : undefined}
          className="w-full px-3 py-2.5 rounded-xl border flex items-center gap-3 text-left text-xs font-bold transition-all hover:border-emerald-600/60 active:scale-[0.98]"
          style={{
            background: "var(--bg-base)",
            borderColor: "var(--border-default)",
            color: "var(--text-primary)",
          }}
        >
          <Cpu size={16} className="shrink-0" style={{ color: "var(--brand-primary)" }} />
          {(!collapsed || isMobile) && (
            <>
              <span className="flex-1 truncate">AI Command Center</span>
              {badges.ai > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-md font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  {badges.ai}
                </span>
              )}
            </>
          )}
        </button>
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r glass sticky top-20 h-[calc(100vh-5rem)] transition-all duration-200 ${
          collapsed ? "w-16" : "w-60"
        }`}
        style={{ borderColor: "var(--border-default)" }}
      >
        {renderNav(false)}
      </aside>

      {/* Mobile slide-in sidebar drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside
            className="relative w-64 max-w-[80vw] h-full border-r glass shadow-2xl"
            style={{ borderColor: "var(--border-default)" }}
          >
            {renderNav(true)}
          </aside>
        </div>
      )}
    </>
  );
}
