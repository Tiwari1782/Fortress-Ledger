import { useRef } from 'react';
import { motion } from 'framer-motion';
import {
    Vault,
    ArrowRight,
    ArrowDownLeft,
    ArrowUpRight,
    ShieldCheck,
    Activity,
    Search,
    ChevronLeft,
    ChevronRight,
    Users,
} from 'lucide-react';

const TiltCard = ({ children, className = '' }) => {
    const ref = useRef(null);
    const handleMove = (e) => {
        const el = ref.current; if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        el.style.transform = `perspective(1000px) rotateX(${-y * 4}deg) rotateY(${x * 4}deg) scale3d(1.01,1.01,1.01)`;
    };
    const handleLeave = () => { if (ref.current) ref.current.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1,1,1)'; };
    return (
        <div ref={ref} onMouseMove={handleMove} onMouseLeave={handleLeave} className={`will-change-transform ${className}`} style={{ transformStyle: 'preserve-3d', transition: 'transform 0.15s ease-out' }}>
            {children}
        </div>
    );
};

export default function OverviewTab({
    balanceData,
    setShowBatchModal,
    transferForm,
    setTransferForm,
    handleTransferSubmit,
    isTransferring,
    searchQuery,
    setSearchQuery,
    filterType,
    setFilterType,
    history,
    openTxDetail,
    pagination,
    fetchHistory,
}) {
    return (
        <motion.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="col-span-1 space-y-8">
                <TiltCard className="rounded-3xl p-6 sm:p-8 border glow-emerald" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}>
                    <div className="flex items-center justify-between mb-6">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white shadow-lg bg-[var(--brand-primary)]">
                            <Vault size={24} />
                        </div>
                        <div className={`px-3 py-1 rounded-full text-xs font-bold border ${balanceData.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' : 'bg-rose-500/10 text-rose-500 border-rose-500/30'}`}>
                            {balanceData.status}
                        </div>
                    </div>
                    <p className="text-sm font-bold uppercase tracking-wider mb-1 text-[var(--text-secondary)]">Available Liquidity</p>
                    <h2 className="text-3xl sm:text-4xl font-extrabold font-mono mb-4 shimmer-text">${parseFloat(balanceData.balance).toFixed(2)}</h2>
                    <div className="pt-4 border-t border-[var(--border-default)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span>Account ID:</span>
                        <span className="font-mono font-bold text-[var(--text-primary)]">{balanceData.account_no}</span>
                    </div>
                </TiltCard>

                <div className="rounded-3xl p-6 sm:p-8 border bg-[var(--bg-card)] border-[var(--border-default)]">
                    <div className="flex items-center justify-between mb-6">
                        <h3 className="text-xl font-bold flex items-center gap-2 text-[var(--text-primary)]"><Activity size={20} className="text-[var(--brand-primary)]" /> Execute Transfer</h3>
                        <button onClick={() => setShowBatchModal(true)} className="px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-2 transition-all hover:bg-[var(--bg-base)] text-[var(--brand-primary)] border-[var(--border-default)]">
                            <Users size={14} /> Batch Payouts
                        </button>
                    </div>

                    <form onSubmit={handleTransferSubmit} className="space-y-4">
                        <div>
                            <input required value={transferForm.receiver} onChange={e => setTransferForm({ ...transferForm, receiver: e.target.value })} type="text" placeholder="Destination FLXXXXXXXXXX" className="w-full p-4 rounded-xl border focus:ring-2 font-mono text-sm bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)] outline-emerald-500" />
                        </div>
                        <div>
                            <input required value={transferForm.amount} onChange={e => setTransferForm({ ...transferForm, amount: e.target.value })} type="number" step="0.01" min="1" placeholder="Amount USD ($)" className="w-full p-4 rounded-xl border focus:ring-2 font-mono text-sm bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)] outline-emerald-500" />
                        </div>
                        <div>
                            <select value={transferForm.location} onChange={e => setTransferForm({ ...transferForm, location: e.target.value })} className="w-full p-4 rounded-xl border focus:ring-2 font-mono text-xs bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-secondary)] outline-emerald-500">
                                <option value="">Spoof Geographic Node (Optional)</option>
                                <option value="40.7128,-74.0060">New York, USA</option>
                                <option value="51.5074,-0.1278">London, UK</option>
                                <option value="35.6762,139.6503">Tokyo, JP</option>
                            </select>
                        </div>

                        <button type="submit" disabled={isTransferring} className="w-full py-4 rounded-xl font-bold text-white shadow-lg flex items-center justify-center gap-2 group transition-all hover:opacity-90 bg-[var(--brand-primary)] disabled:opacity-50 disabled:cursor-not-allowed">
                            {isTransferring ? <Activity size={18} className="animate-spin" /> : <>Initiate Protocol <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" /></>}
                        </button>
                    </form>
                </div>
            </div>

            <div className="lg:col-span-2 space-y-8">
                <div className="rounded-3xl p-6 sm:p-8 border bg-[var(--bg-card)] border-[var(--border-default)]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 pb-4 border-b border-[var(--border-default)] gap-4">
                        <h3 className="text-xl font-bold flex items-center gap-2 text-[var(--text-primary)]"><ShieldCheck size={20} className="text-[var(--brand-primary)]" /> Audit Trail</h3>
                        <div className="flex items-center gap-2">
                            {/* Search */}
                            <div className="relative flex-1 sm:w-48">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-secondary)' }} />
                                <input
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Search TxID, account..."
                                    className="w-full pl-9 pr-3 py-2 rounded-lg border text-xs font-mono bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)]"
                                />
                            </div>
                            {/* Filter */}
                            <select
                                value={filterType}
                                onChange={e => setFilterType(e.target.value)}
                                className="py-2 px-3 rounded-lg border text-xs font-bold bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)]"
                            >
                                <option value="all">All</option>
                                <option value="sent">Sent</option>
                                <option value="received">Received</option>
                            </select>
                        </div>
                    </div>
                    {history.length === 0 ? (
                        <div className="text-center py-12 text-[var(--text-secondary)]">
                            {searchQuery ? 'No transactions match your search.' : 'No executions found on the ledger.'}
                        </div>
                    ) : (
                        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-2">
                            {history.map((tx) => {
                                const isSender = tx.sender_account === balanceData.account_no;
                                return (
                                    <div
                                        key={tx.id}
                                        onClick={() => openTxDetail(tx.id)}
                                        className="flex items-center justify-between p-4 rounded-2xl border bg-[var(--bg-base)] border-[var(--border-default)] hover:-translate-y-0.5 transition-all cursor-pointer hover:shadow-md"
                                    >
                                        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                            <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center flex-shrink-0 ${isSender ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'}`}>
                                                {isSender ? <ArrowUpRight size={16} /> : <ArrowDownLeft size={16} />}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-bold text-sm text-[var(--text-primary)] truncate">
                                                    {isSender ? `To ${tx.receiver_account}` : `From ${tx.sender_account || 'System'}`}
                                                </p>
                                                <p className="text-[10px] font-mono mt-0.5 text-[var(--text-secondary)] truncate">TxID: {tx.id.substring(0, 8)}... • {new Date(tx.created_at).toLocaleDateString()}</p>
                                            </div>
                                        </div>
                                        <div className="text-right flex-shrink-0 ml-2">
                                            <p className={`font-bold font-mono text-sm ${isSender ? 'text-rose-500' : 'text-[var(--brand-primary)]'}`}>
                                                {isSender ? '-' : '+'}${parseFloat(tx.amount).toFixed(2)}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Pagination */}
                    {pagination.totalPages > 1 && (
                        <div className="flex items-center justify-between mt-6 pt-4 border-t border-[var(--border-default)]">
                            <p className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                                Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
                            </p>
                            <div className="flex items-center gap-2">
                                <button
                                    disabled={!pagination.hasPrev}
                                    onClick={() => fetchHistory(pagination.page - 1)}
                                    className="p-2 rounded-lg border transition-all disabled:opacity-30"
                                    style={{ borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <button
                                    disabled={!pagination.hasNext}
                                    onClick={() => fetchHistory(pagination.page + 1)}
                                    className="p-2 rounded-lg border transition-all disabled:opacity-30"
                                    style={{ borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
}
