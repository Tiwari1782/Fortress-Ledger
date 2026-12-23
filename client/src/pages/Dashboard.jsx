import { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { AnimatePresence } from 'framer-motion';
import api from '../api/axios';
import toast from 'react-hot-toast';
import Navbar from '../components/ui/Navbar';
import BatchTransferModal from '../components/BatchTransferModal';
import TransferConfirmModal from '../components/dashboard/TransferConfirmModal';
import TransactionDetailModal from '../components/dashboard/TransactionDetailModal';
import OverviewTab from '../components/dashboard/OverviewTab';
import AnalyticsTab from '../components/dashboard/AnalyticsTab';
import ScheduledTab from '../components/dashboard/ScheduledTab';
import UnderwritingTab from '../components/dashboard/UnderwritingTab';
import { exportStatementPDF as generateStatementPDF } from '../components/dashboard/statementPdf';

export default function Dashboard() {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();

    // Core State
    const [balanceData, setBalanceData] = useState(null);
    const [history, setHistory] = useState([]);
    const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

    // UI State
    const [activeTab, setActiveTab] = useState('overview');

    // Transfer State
    const [transferForm, setTransferForm] = useState({ receiver: '', amount: '', location: '' });
    const [showConfirm, setShowConfirm] = useState(false);
    const [isTransferring, setIsTransferring] = useState(false);
    const [showBatchModal, setShowBatchModal] = useState(false);

    // Search & Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [filterType, setFilterType] = useState('all');

    // Transaction Detail Modal
    const [selectedTx, setSelectedTx] = useState(null);
    const [txDetailLoading, setTxDetailLoading] = useState(false);

    // Phase 2: Monthly Statements
    const [statementYear, setStatementYear] = useState(new Date().getFullYear());
    const [statementMonth, setStatementMonth] = useState(new Date().getMonth() + 1);
    const [statement, setStatement] = useState(null);
    const [stmtLoading, setStmtLoading] = useState(false);

    // Phase 2: Window Analytics & Scheduled
    const [analyticsData, setAnalyticsData] = useState([]);
    const [scheduledData, setScheduledData] = useState([]);
    const [scheduleForm, setScheduleForm] = useState({ receiver: '', amount: '', interval: 30 });

    useEffect(() => {
        if (!user) navigate('/login');
        else {
            fetchBalance();
            fetchHistory(1);
        }
    }, [user, navigate]);

    useEffect(() => {
        if (activeTab === 'analytics') fetchAnalytics();
        if (activeTab === 'scheduled') fetchScheduled();
    }, [activeTab]);

    // Debounced search
    useEffect(() => {
        const timeout = setTimeout(() => fetchHistory(1), 400);
        return () => clearTimeout(timeout);
    }, [searchQuery, filterType]);

    const fetchBalance = async () => {
        try {
            const balRes = await api.get('/banking/balance');
            setBalanceData(balRes.data);
        } catch (err) {
            if (err.response && (err.response.status === 401 || err.response.status === 403)) logout();
        }
    };

    const fetchHistory = async (page = 1) => {
        try {
            const res = await api.get(`/banking/history?page=${page}&limit=15&search=${searchQuery}&type=${filterType}`);
            setHistory(res.data.transactions);
            setPagination(res.data.pagination);
        } catch (err) {
            if (err.response && (err.response.status === 401 || err.response.status === 403)) logout();
        }
    };

    const fetchAnalytics = async () => {
        try {
            const res = await api.get('/banking/analytics');
            setAnalyticsData(res.data);
        } catch (e) {
            console.error('Failed to load analytics');
        }
    };

    const fetchScheduled = async () => {
        try {
            const res = await api.get('/banking/scheduled');
            setScheduledData(res.data);
        } catch (e) {
            console.error('Failed to load scheduled transfers');
        }
    };

    const handleTransferSubmit = (e) => {
        e.preventDefault();
        setShowConfirm(true);
    };

    const executeTransfer = async () => {
        setShowConfirm(false);
        setIsTransferring(true);
        const loadingToast = toast.loading('Acquiring row locks & executing...');
        try {
            const payload = {
                receiver_account_no: transferForm.receiver,
                amount: parseFloat(transferForm.amount)
            };
            if (transferForm.location) {
                const [lat, lng] = transferForm.location.split(',');
                payload.lat = parseFloat(lat);
                payload.lng = parseFloat(lng);
            }
            const res = await api.post('/banking/transfer', payload);
            toast.dismiss(loadingToast);
            toast.success(`Transfer successful! TxID: ${res.data.transaction_id?.substring(0, 8)}...`);
            setTransferForm({ receiver: '', amount: '', location: '' });
            fetchBalance();
            fetchHistory(1);
        } catch (err) {
            toast.dismiss(loadingToast);
            const errorMsg = err.response?.data?.error || 'Transfer failed';
            if (err.response?.data?.details) {
                err.response.data.details.forEach(d => toast.error(d.message));
            } else {
                toast.error(errorMsg);
            }
        } finally {
            setIsTransferring(false);
        }
    };

    const handleScheduleTransfer = async (e) => {
        e.preventDefault();
        try {
            await api.post('/banking/scheduled', {
                receiver_account_no: scheduleForm.receiver,
                amount: parseFloat(scheduleForm.amount),
                interval_days: parseInt(scheduleForm.interval)
            });
            toast.success('Scheduled transfer registered in MySQL Event scheduler');
            setScheduleForm({ receiver: '', amount: '', interval: 30 });
            fetchScheduled();
        } catch (e) {
            toast.error('Scheduling failed: ' + (e.response?.data?.error || 'Unknown error'));
        }
    };

    const handleGenerateStatement = async () => {
        setStmtLoading(true);
        try {
            const res = await api.get(`/banking/statement/${statementYear}/${statementMonth}`);
            setStatement(res.data);
        } catch (err) {} finally { setStmtLoading(false); }
    };

    const openTxDetail = async (txId) => {
        setTxDetailLoading(true);
        try {
            const res = await api.get(`/banking/transaction/${txId}`);
            setSelectedTx(res.data);
        } catch (err) {
            toast.error('Failed to load transaction details');
        } finally {
            setTxDetailLoading(false);
        }
    };

    const exportStatementPDF = () => {
        generateStatementPDF({ statement, balanceData, statementMonth, statementYear });
    };

    if (!balanceData) return (
        <div className="min-h-screen pt-24 bg-transparent">
            <Navbar />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="space-y-8">
                        <div className="rounded-3xl p-8 border bg-[var(--bg-card)] border-[var(--border-default)] animate-pulse">
                            <div className="h-12 w-12 rounded-xl bg-[var(--bg-hover)] mb-6"></div>
                            <div className="h-4 w-32 rounded bg-[var(--bg-hover)] mb-3"></div>
                            <div className="h-10 w-48 rounded bg-[var(--bg-hover)] mb-4"></div>
                            <div className="h-3 w-full rounded bg-[var(--bg-hover)]"></div>
                        </div>
                        <div className="rounded-3xl p-8 border bg-[var(--bg-card)] border-[var(--border-default)] animate-pulse">
                            <div className="h-6 w-40 rounded bg-[var(--bg-hover)] mb-6"></div>
                            <div className="h-12 w-full rounded-xl bg-[var(--bg-hover)] mb-4"></div>
                            <div className="h-12 w-full rounded-xl bg-[var(--bg-hover)] mb-4"></div>
                            <div className="h-12 w-full rounded-xl bg-[var(--bg-hover)]"></div>
                        </div>
                    </div>
                    <div className="lg:col-span-2 rounded-3xl p-8 border bg-[var(--bg-card)] border-[var(--border-default)] animate-pulse">
                        <div className="h-6 w-48 rounded bg-[var(--bg-hover)] mb-8"></div>
                        {[1, 2, 3, 4].map(i => (
                            <div key={i} className="flex items-center justify-between p-4 rounded-2xl bg-[var(--bg-base)] mb-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-10 h-10 rounded-full bg-[var(--bg-hover)]"></div>
                                    <div>
                                        <div className="h-4 w-40 rounded bg-[var(--bg-hover)] mb-2"></div>
                                        <div className="h-3 w-28 rounded bg-[var(--bg-hover)]"></div>
                                    </div>
                                </div>
                                <div className="h-5 w-20 rounded bg-[var(--bg-hover)]"></div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <div className="w-full bg-transparent pt-24 pb-20">
            <Navbar />

            <TransferConfirmModal
                showConfirm={showConfirm}
                setShowConfirm={setShowConfirm}
                transferForm={transferForm}
                balanceData={balanceData}
                executeTransfer={executeTransfer}
            />

            <BatchTransferModal
                isOpen={showBatchModal}
                onClose={() => setShowBatchModal(false)}
                currentBalance={balanceData?.balance}
                onSuccess={() => {
                    fetchBalance();
                    fetchHistory(1);
                }}
            />

            <TransactionDetailModal
                selectedTx={selectedTx}
                setSelectedTx={setSelectedTx}
                balanceData={balanceData}
            />

            <style>{`
                @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
                .shimmer-text { background: linear-gradient(90deg, var(--brand-primary) 0%, #34d399 50%, var(--brand-primary) 100%); background-size: 200% auto; -webkit-background-clip: text; -webkit-text-fill-color: transparent; animation: shimmer 3s linear infinite; }
            `}</style>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-8 flex gap-4 border-b border-[var(--border-default)] overflow-x-auto">
                {['overview', 'analytics', 'scheduled', 'underwriting'].map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className="pb-4 px-2 font-bold text-sm uppercase tracking-wider transition-colors border-b-2 whitespace-nowrap"
                        style={{
                            color: activeTab === tab ? 'var(--brand-primary)' : 'var(--text-secondary)',
                            borderColor: activeTab === tab ? 'var(--brand-primary)' : 'transparent'
                        }}
                    >
                        {tab}
                    </button>
                ))}
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-[600px]">
                <AnimatePresence mode="wait">
                    {activeTab === 'overview' && (
                        <OverviewTab
                            balanceData={balanceData}
                            setShowBatchModal={setShowBatchModal}
                            transferForm={transferForm}
                            setTransferForm={setTransferForm}
                            handleTransferSubmit={handleTransferSubmit}
                            isTransferring={isTransferring}
                            searchQuery={searchQuery}
                            setSearchQuery={setSearchQuery}
                            filterType={filterType}
                            setFilterType={setFilterType}
                            history={history}
                            openTxDetail={openTxDetail}
                            pagination={pagination}
                            fetchHistory={fetchHistory}
                        />
                    )}
                    {activeTab === 'analytics' && (
                        <AnalyticsTab
                            analyticsData={analyticsData}
                            statementYear={statementYear}
                            setStatementYear={setStatementYear}
                            statementMonth={statementMonth}
                            setStatementMonth={setStatementMonth}
                            handleGenerateStatement={handleGenerateStatement}
                            stmtLoading={stmtLoading}
                            statement={statement}
                            exportStatementPDF={exportStatementPDF}
                        />
                    )}
                    {activeTab === 'scheduled' && (
                        <ScheduledTab
                            scheduleForm={scheduleForm}
                            setScheduleForm={setScheduleForm}
                            handleScheduleTransfer={handleScheduleTransfer}
                            scheduledData={scheduledData}
                        />
                    )}
                    {activeTab === 'underwriting' && (
                        <UnderwritingTab
                            fetchBalance={fetchBalance}
                            fetchHistory={fetchHistory}
                        />
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
