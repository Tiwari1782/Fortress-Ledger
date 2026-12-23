import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, ShieldCheck } from 'lucide-react';

export default function TransferConfirmModal({
    showConfirm,
    setShowConfirm,
    transferForm,
    balanceData,
    executeTransfer,
}) {
    return (
        <AnimatePresence>
            {showConfirm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="w-full max-w-md p-8 rounded-3xl border shadow-2xl"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                    >
                        <div className="flex items-center gap-3 mb-6" style={{ color: 'var(--brand-primary)' }}>
                            <AlertTriangle size={24} />
                            <h3 className="text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>Confirm Transfer</h3>
                        </div>
                        <div className="space-y-4 mb-8">
                            <div className="flex justify-between items-center p-4 rounded-xl border" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}>
                                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Recipient</span>
                                <span className="font-mono font-bold text-sm" style={{ color: 'var(--text-primary)' }}>{transferForm.receiver}</span>
                            </div>
                            <div className="flex justify-between items-center p-4 rounded-xl border" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}>
                                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>Amount</span>
                                <span className="font-mono font-bold text-lg" style={{ color: 'var(--brand-primary)' }}>${parseFloat(transferForm.amount || 0).toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between items-center p-4 rounded-xl border" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}>
                                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>From</span>
                                <span className="font-mono font-bold text-sm" style={{ color: 'var(--text-primary)' }}>{balanceData?.account_no}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <button onClick={() => setShowConfirm(false)} className="flex-1 py-3 rounded-xl text-sm font-bold border transition-all hover:opacity-80" style={{ borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}>Cancel</button>
                            <button onClick={executeTransfer} className="flex-1 py-3 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 flex items-center justify-center gap-2 shadow-lg bg-[var(--brand-primary)]">
                                <ShieldCheck size={16} /> Confirm & Execute
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
