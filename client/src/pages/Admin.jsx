import { useState, useEffect, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { motion } from "framer-motion";
import api from "../api/axios";
import toast from "react-hot-toast";
import Navbar from "../components/ui/Navbar";
import LockMatrix from "../components/LockMatrix";
import AdminModals from "../components/admin/AdminModals";
import LiveTicker from "../components/admin/LiveTicker";
import StatsRow from "../components/admin/StatsRow";
import LiquidityAndMintRow from "../components/admin/LiquidityAndMintRow";
import SecondaryAnalyticsRow from "../components/admin/SecondaryAnalyticsRow";
import InspectorAndLogsRow from "../components/admin/InspectorAndLogsRow";
import AuditChainPanel from "../components/admin/AuditChainPanel";
import LoanClearancePanel from "../components/admin/LoanClearancePanel";
import ExplainAndFraudPanels from "../components/admin/ExplainAndFraudPanels";
import LaunderingRingsPanel from "../components/admin/LaunderingRingsPanel";
import TimeMachinePanel from "../components/admin/TimeMachinePanel";
import SystemMonitorPanel from "../components/admin/SystemMonitorPanel";
import UserManagementPanel from "../components/admin/UserManagementPanel";
import WindowAnalyticsPanel from "../components/admin/WindowAnalyticsPanel";
import BackupPanel from "../components/admin/BackupPanel";
import MvccSandboxPanel from "../components/admin/MvccSandboxPanel";
import AdminSidebar from "../components/admin/AdminSidebar";
import AdminOverviewExtras from "../components/admin/AdminOverviewExtras";
import { Menu, Search, PowerOff } from "lucide-react";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.5 },
  }),
};

export default function Admin() {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();

  const [stats, setStats] = useState({ total_liquidity: 0, active_accounts: 0 });
  const [alerts, setAlerts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [chartData, setChartData] = useState({ flow: [], distribution: [] });
  const [tickerData, setTickerData] = useState([]);
  const [supplyForm, setSupplyForm] = useState({ account_no: "", amount: "" });
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectedAccount, setInspectedAccount] = useState(null);
  const [inspectError, setInspectError] = useState("");
  const [freezeTarget, setFreezeTarget] = useState(null);
  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiPendingCount, setAiPendingCount] = useState(0);
  const [anchorStatus, setAnchorStatus] = useState("");
  const [isSystemLocked, setIsSystemLocked] = useState(false);
  const [showDefconModal, setShowDefconModal] = useState(false);
  const [auditChainResult, setAuditChainResult] = useState(null);
  const [chainLoading, setChainLoading] = useState(false);
  const [explainData, setExplainData] = useState(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [fraudSummary, setFraudSummary] = useState([]);
  const [launderingRings, setLaunderingRings] = useState([]);
  const [threads, setThreads] = useState([]);
  const [timeMachineForm, setTimeMachineForm] = useState({ account_no: "", target_time: "" });
  const [timeMachineResult, setTimeMachineResult] = useState(null);
  const [tmLoading, setTmLoading] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(null);
  const [windowData, setWindowData] = useState(null);
  const [backupInfo, setBackupInfo] = useState(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const [pendingLoans, setPendingLoans] = useState([]);
  const [loanLoading, setLoanLoading] = useState(false);
  const [mvccIsolationLevel, setMvccIsolationLevel] = useState("READ UNCOMMITTED");
  const [mvccLogs, setMvccLogs] = useState(null);
  const [mvccLoading, setMvccLoading] = useState(false);
  const [mvccDropdownOpen, setMvccDropdownOpen] = useState(false);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") navigate("/dashboard");
    else fetchData();
  }, [user, navigate]);

  const fetchData = async () => {
    try {
      api.get("/admin/dashboard").then((res) => setStats(res.data)).catch((e) => console.error("Stats Error:", e));
      api.get("/admin/fraud-alerts").then((res) => setAlerts(res.data)).catch((e) => console.error("Alerts Error:", e));
      api.get("/admin/audit-trail").then((res) => setLogs(res.data)).catch((e) => console.error("Logs Error:", e));
      api.get("/admin/chart").then((res) => setChartData(res.data)).catch((e) => console.error("Chart Error:", e));
      api.get("/admin/ticker").then((res) => setTickerData(res.data)).catch((e) => console.error("Ticker Error:", e));
      api.get("/admin/system-status").then((res) => setIsSystemLocked(res.data.lockdown)).catch((e) => console.error("System Status Error:", e));
      api.get("/admin/fraud-summary").then((res) => setFraudSummary(res.data)).catch((e) => console.error("System Status Error:", e));
      api.get("/admin/laundering-rings").then((res) => setLaunderingRings(res.data)).catch((e) => console.error("Rings Error:", e));
      api.get("/admin/system-monitor").then((res) => setThreads(res.data.threads)).catch((e) => console.error("Monitor Error:", e));
      api.get("/admin/users").then((res) => setAllUsers(res.data)).catch((e) => console.error("Users Error:", e));
      api.get("/admin/backup/info").then((res) => setBackupInfo(res.data)).catch((e) => console.error("Backup Info Error:", e));
      fetchPendingLoans();
      api.get("/admin/window-analytics").then((res) => setWindowData(res.data)).catch((e) => console.error("Window Analytics Error:", e));
      api.get("/admin/ai/approvals").then((res) => setAiPendingCount((res.data || []).filter((a) => a.status === "PENDING").length)).catch(() => {});
      api.get("/admin/ai/audit").then((res) => setAnchorStatus(res.data?.anchor?.status || "")).catch(() => {});
    } catch (err) {
      if (err.response && (err.response.status === 401 || err.response.status === 403)) logout();
    }
  };

  const fetchPendingLoans = async () => {
    try {
      const res = await api.get("/admin/pending-loans");
      setPendingLoans(res.data);
    } catch (e) {
      console.error("Error fetching pending loans:", e);
    }
  };

  const processLoan = async (loanId, action) => {
    setLoanLoading(true);
    const load = toast.loading(`${action === "approve" ? "Approving" : "Rejecting"} loan...`);
    try {
      const res = await api.post(`/admin/loan/${loanId}/${action}`);
      toast.success(res.data.message);
      fetchPendingLoans();
      api.get("/admin/dashboard").then((res) => setStats(res.data));
    } catch (e) {
      toast.error(e.response?.data?.error || "Error processing loan");
    } finally {
      toast.dismiss(load);
      setLoanLoading(false);
    }
  };

  const executeDefconProtocol = async () => {
    try {
      const res = await api.post("/admin/system-lockdown");
      setIsSystemLocked(res.data.lockdown);
      setShowDefconModal(false);
      toast.success(res.data.lockdown ? "System locked down" : "System restored");
      fetchData();
    } catch (error) {
      toast.error("Failed to communicate with central core.");
    }
  };

  const verifyAuditChain = async () => {
    setChainLoading(true);
    try {
      const res = await api.get("/admin/audit-chain-verify");
      setAuditChainResult(res.data);
    } catch (err) {
      setAuditChainResult({ summary: { chain_status: "ERROR", total_checked: 0 }, entries: [] });
    } finally {
      setChainLoading(false);
    }
  };

  const fetchExplainPlan = async () => {
    setExplainLoading(true);
    try {
      const res = await api.get("/admin/explain-fraud");
      setExplainData(res.data);
    } catch (err) {
      console.error("EXPLAIN Error:", err);
    } finally {
      setExplainLoading(false);
    }
  };

  const handleTimeMachine = async (e) => {
    e.preventDefault();
    setTmLoading(true);
    try {
      const res = await api.post("/admin/point-in-time", timeMachineForm);
      setTimeMachineResult(res.data);
    } catch (err) {
      alert("Temporal rebuild failed: " + (err.response?.data?.error || ""));
    } finally {
      setTmLoading(false);
    }
  };

  const handleRunMvcc = async () => {
    setMvccLoading(true);
    setMvccLogs(null);
    try {
      const res = await api.post("/admin/isolation-test", { isolationLevel: mvccIsolationLevel });
      setMvccLogs(res.data.logs);
      toast.success("MVCC Engine test completed.", { position: "bottom-center" });
    } catch (err) {
      toast.error(err.response?.data?.error || "MVCC Simulation failed", { position: "bottom-center" });
    } finally {
      setMvccLoading(false);
    }
  };

  const confirmFreeze = (id, account_no, status) => setFreezeTarget({ id, account_no, status });

  const executeFreezeAccount = async () => {
    if (!freezeTarget) return;
    try {
      await api.patch(`/admin/freeze/${freezeTarget.id}`);
      fetchData();
      if (inspectedAccount && inspectedAccount.id === freezeTarget.id) {
        setInspectedAccount({
          ...inspectedAccount,
          status: inspectedAccount.status === "ACTIVE" ? "FROZEN" : "ACTIVE",
        });
      }
      setFreezeTarget(null);
    } catch (err) {
      toast.error("Failed to update status.");
      setFreezeTarget(null);
    }
  };

  const handleSupplyCapital = async (e) => {
    e.preventDefault();
    setMsg({ text: "Minting capital...", type: "info" });
    try {
      await api.post("/admin/supply", {
        account_no: supplyForm.account_no,
        amount: parseFloat(supplyForm.amount),
      });
      toast.success(`Successfully injected capital into ${supplyForm.account_no}`);
      setMsg({ text: `Successfully injected capital into ${supplyForm.account_no}`, type: "success" });
      setSupplyForm({ account_no: "", amount: "" });
      fetchData();
      if (inspectedAccount && inspectedAccount.account_no === supplyForm.account_no) {
        handleInspect(null, supplyForm.account_no);
      }
    } catch (err) {
      toast.error(err.response?.data?.error || "Injection failed");
      setMsg({ text: err.response?.data?.error || "Injection failed", type: "error" });
    }
  };

  const handleInspect = async (e, forceId = null) => {
    if (e) e.preventDefault();
    setInspectError("");
    setInspectedAccount(null);
    const target = forceId || searchQuery;
    if (!target) return;
    try {
      const res = await api.get(`/admin/account/${target}`);
      setInspectedAccount(res.data);
    } catch (err) {
      setInspectError(err.response?.data?.error || "Entity not found");
    }
  };

  const displayFlow = chartData.flow?.length > 0 ? chartData.flow : [{ time: "Now", volume: 0, tx_count: 0 }];
  const displayDist =
    chartData.distribution?.length > 0
      ? chartData.distribution.map((d) => ({ ...d, value: Number(d.value) }))
      : [{ name: "ACTIVE", value: 1 }];

  return (
    <div className="w-full bg-transparent min-h-screen flex flex-col relative">
      <Navbar />
      <AdminModals
        freezeTarget={freezeTarget}
        setFreezeTarget={setFreezeTarget}
        executeFreezeAccount={executeFreezeAccount}
        showDefconModal={showDefconModal}
        setShowDefconModal={setShowDefconModal}
        isSystemLocked={isSystemLocked}
        executeDefconProtocol={executeDefconProtocol}
      />
      <LiveTicker isSystemLocked={isSystemLocked} tickerData={tickerData} />

      <div className="flex flex-1 w-full">
        <AdminSidebar
          activeSection={activeSection}
          onSelect={setActiveSection}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onOpenAi={() => navigate("/admin/ai")}
          badges={{
            fraud: (fraudSummary?.length || 0) + (alerts?.length || 0),
            users: pendingLoans?.length || 0,
            ai: aiPendingCount,
          }}
        />

      <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-8 lg:py-10">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden mt-1 p-2.5 rounded-xl border glass"
              style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="text-3xl font-extrabold flex items-center gap-3" style={{ color: "var(--text-primary)" }}>
                <Search style={{ color: "var(--brand-primary)" }} /> Central Command
              </h1>
              <p className="text-sm mt-2 font-medium" style={{ color: "var(--text-secondary)" }}>
                Live network surveillance and core ledger management.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {anchorStatus && (
              <div
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-full border glass"
                style={{ borderColor: anchorStatus === "DRIFT" ? "rgba(225,29,72,0.5)" : "var(--border-default)" }}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    anchorStatus === "DRIFT" ? "bg-rose-500" : anchorStatus.startsWith("MATCH") ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                  Anchor: {anchorStatus}
                </span>
              </div>
            )}
            <button
              onClick={() => setShowDefconModal(true)}
              className={`px-5 py-2.5 rounded-xl font-bold text-[11px] uppercase tracking-wider text-white shadow-lg flex items-center gap-2 transition-all ${isSystemLocked ? "bg-emerald-600 hover:bg-emerald-500" : "bg-rose-600 hover:bg-rose-500 hover:scale-105"}`}
            >
              <PowerOff size={14} />
              {isSystemLocked ? "RESTORE SYSTEM" : "ENGAGE LOCKDOWN"}
            </button>
            <div
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full border glass transition-colors ${isSystemLocked ? "border-rose-500/50 bg-rose-500/10" : "border-emerald-500/20"}`}
            >
              <span className={`w-2 h-2 rounded-full ${isSystemLocked ? "bg-rose-500 animate-ping" : "bg-emerald-500 animate-pulse"}`}></span>
              <span
                className="text-[10px] font-bold uppercase tracking-wider transition-colors"
                style={{ color: isSystemLocked ? "#e11d48" : "var(--text-primary)" }}
              >
                {isSystemLocked ? "SYSTEM LOCKDOWN" : "System Online"}
              </span>
            </div>
          </div>
        </motion.div>

        {(activeSection === "overview" || activeSection === "all") && (
          <>
            <StatsRow stats={stats} isSystemLocked={isSystemLocked} fadeUp={fadeUp} />
            <AdminOverviewExtras
              frozenCount={(allUsers || []).filter((u) => u.status === "FROZEN").length}
              totalAccounts={stats.active_accounts || (allUsers || []).length}
              amlSignals={(fraudSummary?.length || 0) + (alerts?.length || 0)}
              pendingLoans={pendingLoans?.length || 0}
              aiPendingCount={aiPendingCount}
              anchorStatus={anchorStatus}
              flowData={displayFlow}
              onJump={setActiveSection}
            />
            <LiquidityAndMintRow
              isSystemLocked={isSystemLocked}
              displayFlow={displayFlow}
              msg={msg}
              supplyForm={supplyForm}
              setSupplyForm={setSupplyForm}
              handleSupplyCapital={handleSupplyCapital}
              fadeUp={fadeUp}
            />
            <SecondaryAnalyticsRow
              isSystemLocked={isSystemLocked}
              displayDist={displayDist}
              displayFlow={displayFlow}
              fadeUp={fadeUp}
            />
          </>
        )}

        {(activeSection === "users" || activeSection === "all") && (
          <div className="space-y-8">
            <InspectorAndLogsRow
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              handleInspect={handleInspect}
              inspectError={inspectError}
              inspectedAccount={inspectedAccount}
              confirmFreeze={confirmFreeze}
              alerts={alerts}
              logs={logs}
              isSystemLocked={isSystemLocked}
              fadeUp={fadeUp}
            />
            <div className="grid grid-cols-1 gap-8">
              <LoanClearancePanel
                pendingLoans={pendingLoans}
                fetchPendingLoans={fetchPendingLoans}
                processLoan={processLoan}
                loanLoading={loanLoading}
                fadeUp={fadeUp}
              />
            </div>
            <div className="grid grid-cols-1 gap-8">
              <UserManagementPanel
                allUsers={allUsers}
                showDeleteConfirm={showDeleteConfirm}
                setShowDeleteConfirm={setShowDeleteConfirm}
                confirmFreeze={confirmFreeze}
                fetchData={fetchData}
                navigate={navigate}
                fadeUp={fadeUp}
              />
            </div>
          </div>
        )}

        {(activeSection === "fraud" || activeSection === "all") && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              <div className="lg:col-span-1 space-y-8">
                <LaunderingRingsPanel launderingRings={launderingRings} fadeUp={fadeUp} />
                <TimeMachinePanel
                  timeMachineForm={timeMachineForm}
                  setTimeMachineForm={setTimeMachineForm}
                  handleTimeMachine={handleTimeMachine}
                  tmLoading={tmLoading}
                  timeMachineResult={timeMachineResult}
                  fadeUp={fadeUp}
                />
              </div>
              <WindowAnalyticsPanel windowData={windowData} fadeUp={fadeUp} />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <ExplainAndFraudPanels
                fetchExplainPlan={fetchExplainPlan}
                explainLoading={explainLoading}
                explainData={explainData}
                fraudSummary={fraudSummary}
                fadeUp={fadeUp}
              />
            </div>
          </div>
        )}

        {(activeSection === "audit" || activeSection === "all") && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <AuditChainPanel
                verifyAuditChain={verifyAuditChain}
                chainLoading={chainLoading}
                auditChainResult={auditChainResult}
                fadeUp={fadeUp}
              />
              <SystemMonitorPanel threads={threads} fadeUp={fadeUp} />
              <BackupPanel
                backupInfo={backupInfo}
                backupLoading={backupLoading}
                setBackupLoading={setBackupLoading}
                fadeUp={fadeUp}
              />
            </div>

            <div className="grid grid-cols-1 mt-8">
              <LockMatrix />
            </div>

            <div className="grid grid-cols-1 mt-8">
              <MvccSandboxPanel
                mvccIsolationLevel={mvccIsolationLevel}
                setMvccIsolationLevel={setMvccIsolationLevel}
                mvccDropdownOpen={mvccDropdownOpen}
                setMvccDropdownOpen={setMvccDropdownOpen}
                handleRunMvcc={handleRunMvcc}
                mvccLoading={mvccLoading}
                mvccLogs={mvccLogs}
                fadeUp={fadeUp}
              />
            </div>
          </>
        )}
      </div>
      </div>
    </div>
  );
}
