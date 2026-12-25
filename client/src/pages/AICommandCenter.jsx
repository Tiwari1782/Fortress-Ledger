import { useState } from "react";
import { motion } from "framer-motion";
import { Cpu, Play, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import api from "../api/axios";
import Navbar from "../components/ui/Navbar";
import "../styles/aiCommandCenter.css";
import useAiData from "../components/ai/hooks/useAiData";
import useAiStream from "../components/ai/hooks/useAiStream";
import { ErrorWell, LoadingWell } from "../components/ai/shared/StateViews";
import AccountPicker from "../components/ai/shared/AccountPicker";
import SystemMap from "../components/ai/live/SystemMap";
import ReplayBar from "../components/ai/live/ReplayBar";
import ActivityFeed from "../components/ai/live/ActivityFeed";
import CaseFile from "../components/ai/live/CaseFile";
import PipelineTrack from "../components/ai/pipeline/PipelineTrack";
import EvalsView from "../components/ai/evals/EvalsView";
import AuditChainView from "../components/ai/audit/AuditChainView";
import ApprovalsView from "../components/ai/approvals/ApprovalsView";

const TABS = ["Live", "Pipeline", "Evals", "Audit", "Approvals"];

export default function AICommandCenter() {
  const { accounts, evals, audit, approvals, loading, error, refresh, selectEvalRun } = useAiData();
  const stream = useAiStream();

  const [tab, setTab] = useState("Live");
  const [selectedAccount, setSelectedAccount] = useState("");
  const [running, setRunning] = useState(false);
  const [caseFile, setCaseFile] = useState(null);

  const activeAccountId = selectedAccount || accounts[0]?.account_id || "";
  const activeAccountLabel =
    accounts.find((a) => a.account_id === activeAccountId)?.account_no ||
    accounts.find((a) => a.account_id === activeAccountId)?.account_masked ||
    "account";
  const pendingCount = approvals.filter(
    (a) => a.status === "PENDING" && !a.outdated && !a.superseded
  ).length;
  const isDemoRun = Boolean(
    caseFile?.demo ||
      (stream.visibleEvents.length > 0 && stream.visibleEvents.every((e) => e.demo))
  );
  const isDevMode = Boolean(import.meta.env.DEV);

  const startRun = async (simulateFail = false) => {
    if (!activeAccountId) {
      toast.error("No target account available.");
      return;
    }
    setRunning(true);
    setCaseFile(null);
    stream.reset();
    try {
      const res = await api.post("/admin/ai/runs", {
        account_id: activeAccountId,
        simulate_fail: simulateFail,
        mode: simulateFail ? "stub" : "real",
      });
      setCaseFile(res.data);
      if (res.data?.id) {
        await stream.loadRunEvents(res.data.id);
      }
      refresh();
      toast.success(
        simulateFail
          ? "Simulated failure logged."
          : res.data?.fell_back
            ? `Complete via fallback (${res.data.model_used}).`
            : `Investigation complete (${res.data?.model_used || "real agent"}).`
      );
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to start investigation.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col pt-20 overflow-x-hidden" style={{ background: "var(--bg-base)" }}>
      <Navbar />

      <div className="flex-1 w-full max-w-none px-4 sm:px-6 lg:px-12 py-8 sm:py-12 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1
              className="text-3xl font-extrabold flex items-center gap-3"
              style={{ color: "var(--text-primary)" }}
            >
              <Cpu style={{ color: "var(--brand-primary)" }} /> AI Command Center
            </h1>
            <p className="text-sm mt-2 font-medium" style={{ color: "var(--text-secondary)" }}>
              Watch the agents investigate, inspect their work, and approve proposed actions.
            </p>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5">
            {isDemoRun && (
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 whitespace-nowrap">
                Demo data
              </span>
            )}
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-full border glass whitespace-nowrap"
              style={{ borderColor: "var(--border-default)" }}
              title={stream.wsError || (stream.connected ? "Connected to /ws/ai" : "Attempting auto-reconnect")}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  stream.connected ? "bg-emerald-500 animate-pulse" : "bg-amber-500 animate-pulse"
                }`}
              />
              <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-primary)" }}>
                {stream.connected ? "WS Live" : "Reconnecting"}
              </span>
            </div>
            {accounts.length > 0 && (
              <AccountPicker
                accounts={accounts}
                value={activeAccountId}
                onChange={setSelectedAccount}
              />
            )}
            <button
              type="button"
              disabled={running || !activeAccountId}
              onClick={() => startRun(false)}
              className="px-4 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider text-white shadow-lg flex items-center gap-2 hover:opacity-90 ai-btn-press disabled:opacity-50 whitespace-nowrap"
              style={{ background: "var(--brand-primary)" }}
            >
              {stream.finished ? <RotateCcw size={14} /> : <Play size={14} />}
              {running ? "Investigating…" : stream.finished ? "Run Again" : `Investigate ${activeAccountLabel}`}
            </button>
            {isDevMode && (
              <button
                type="button"
                disabled={running || !activeAccountId}
                onClick={() => startRun(true)}
                className="px-3.5 py-2.5 rounded-xl border font-bold text-xs uppercase tracking-wider ai-btn-press disabled:opacity-50 whitespace-nowrap"
                style={{
                  background: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                Simulate Fail
              </button>
            )}
          </div>
        </div>

        {(tab === "Live" || tab === "Pipeline") && (
          <ReplayBar
            total={stream.events.length}
            cursor={stream.cursor}
            paused={stream.paused}
            speed={stream.speed}
            activePhase={stream.activePhase}
            finished={stream.finished}
            onTogglePause={stream.togglePause}
            onSeek={stream.seek}
            onReplay={stream.replay}
            onSpeedChange={stream.setSpeed}
          />
        )}

        <nav
          className="sticky top-20 z-30 p-1.5 rounded-2xl border glass flex gap-1.5 overflow-x-auto backdrop-blur-md"
          style={{ borderColor: "var(--border-default)" }}
          role="tablist"
          aria-label="AI Command Center tabs"
        >
          {TABS.map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t)}
                className="flex-1 py-2.5 px-4 text-xs font-bold uppercase tracking-wider rounded-xl whitespace-nowrap ai-btn-press outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                style={
                  active
                    ? { background: "var(--brand-primary)", color: "#ffffff" }
                    : { color: "var(--text-secondary)" }
                }
              >
                {t}
                {t === "Approvals" && pendingCount > 0 && ` (${pendingCount})`}
              </button>
            );
          })}
        </nav>

        {error && <ErrorWell message={error} onRetry={refresh} />}
        {loading ? (
          <LoadingWell message="Loading AI Command Center…" />
        ) : (
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="space-y-6"
          >
            {tab === "Live" && (
              <>
                <SystemMap
                  events={stream.visibleEvents}
                  nodeStates={stream.nodeStates}
                  activeEvent={stream.activeEvent}
                  activePhase={stream.activePhase}
                  speed={stream.speed}
                />
                <ActivityFeed
                  events={stream.visibleEvents}
                  accounts={accounts}
                  activePhase={stream.activePhase}
                  finished={stream.finished}
                />
                {stream.finished && caseFile && (
                  <CaseFile runResult={caseFile} onDecided={refresh} />
                )}
              </>
            )}
            {tab === "Pipeline" && (
              <PipelineTrack
                events={stream.visibleEvents}
                nodeStates={stream.nodeStates}
                hasEvents={stream.visibleEvents.length > 0}
                finished={stream.finished}
                paused={stream.paused}
                speed={stream.speed}
                onTogglePause={stream.togglePause}
                onReplay={stream.replay}
                onSpeedChange={stream.setSpeed}
              />
            )}
            {tab === "Evals" && (
              <EvalsView
                evals={evals}
                onRefresh={refresh}
                onOpenAudit={() => setTab("Audit")}
                onSelectRun={selectEvalRun}
              />
            )}
            {tab === "Audit" && (
              <AuditChainView
                audit={audit}
                onRefresh={refresh}
                onViewCase={() => setTab("Approvals")}
              />
            )}
            {tab === "Approvals" && (
              <ApprovalsView
                approvals={approvals}
                loading={loading}
                error={error}
                onRefresh={refresh}
                onViewRun={() => setTab("Audit")}
              />
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
