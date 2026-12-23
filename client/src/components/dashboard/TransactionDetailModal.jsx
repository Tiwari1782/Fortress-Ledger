import { motion, AnimatePresence } from 'framer-motion';
import { ScrollText, X } from 'lucide-react';

export default function TransactionDetailModal({ selectedTx, setSelectedTx, balanceData }) {
    return (
        <AnimatePresence>
            {selectedTx && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedTx(null)}>
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="w-full max-w-lg p-8 rounded-3xl border shadow-2xl"
                        style={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)' }}
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-xl font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                                <ScrollText size={20} style={{ color: 'var(--brand-primary)' }} /> Transaction Receipt
                            </h3>
                            <button onClick={() => setSelectedTx(null)} className="p-2 rounded-lg hover:opacity-70 transition-opacity" style={{ color: 'var(--text-secondary)' }}>
                                <X size={20} />
                            </button>
                        </div>
                        <div className="space-y-3">
                            {[
                                { label: 'Transaction ID', value: selectedTx.id },
                                { label: 'Type', value: selectedTx.type },
                                { label: 'Amount', value: `$${parseFloat(selectedTx.amount).toFixed(2)}`, highlight: true },
                                { label: 'Sender', value: selectedTx.sender_account || 'CENTRAL MINT' },
                                { label: 'Receiver', value: selectedTx.receiver_account },
                                { label: 'Timestamp', value: new Date(selectedTx.created_at).toLocaleString() },
                                { label: 'Direction', value: selectedTx.sender_account === balanceData.account_no ? 'OUTGOING' : 'INCOMING' },
                            ].map((item, i) => (
                                <div key={i} className="flex justify-between items-center p-3 rounded-xl border" style={{ background: 'var(--bg-base)', borderColor: 'var(--border-default)' }}>
                                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
                                    <span className="font-mono font-bold text-sm" style={{ color: item.highlight ? 'var(--brand-primary)' : 'var(--text-primary)', wordBreak: 'break-all', maxWidth: '60%', textAlign: 'right' }}>{item.value}</span>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
