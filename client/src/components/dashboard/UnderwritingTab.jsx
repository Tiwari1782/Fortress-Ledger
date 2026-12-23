import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/axios';

export default function UnderwritingTab({ fetchBalance, fetchHistory }) {
    return (
        <motion.div key="underwriting" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="rounded-3xl p-6 sm:p-8 border bg-[var(--bg-card)] border-[var(--border-default)]">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-[var(--text-primary)]"><ShieldCheck size={20} className="text-[var(--brand-primary)]" /> Algorithmic Underwriting</h3>
                <p className="text-sm mb-6 text-[var(--text-secondary)] leading-relaxed">
                    Instead of human analysts, this system utilizes a Stored Procedure (<span className="font-mono text-[var(--brand-primary)]">sp_request_loan</span>) to dynamically gauge your average daily liquidity, calculate transaction frequency over the past 90 days, and instantly render a lending decision.
                </p>
                <div className="space-y-4">
                    <input id="loanAmount" type="number" placeholder="Requested Loan Capital ($)" className="w-full p-4 rounded-xl border focus:ring-2 font-mono text-sm bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)] outline-emerald-500" />
                    <button onClick={async () => {
                        const amt = document.getElementById('loanAmount').value;
                        if (!amt) return toast.error('Enter a loan amount');
                        const loading = toast.loading('Executing Underwriting Sp...');
                        try {
                            const res = await api.post('/banking/loan', { amount: parseFloat(amt) });
                            toast.dismiss(loading);
                            if (res.data.status === 'PENDING') {
                                toast.success(`SCORE: ${res.data.score}. ${res.data.message}`, { duration: 6000 });
                            } else if (res.data.status === 'APPROVED') {
                                toast.success(`LOAN AUTO-APPROVED! Score: ${res.data.score}.`, { duration: 6000 });
                                fetchBalance();
                                fetchHistory(1);
                            } else {
                                toast.error(`LOAN DENIED BY ALGORITHM. Score: ${res.data.score}. ${res.data.message}`, { duration: 6000 });
                            }
                        } catch (e) {
                            toast.dismiss(loading);
                            toast.error(e.response?.data?.error || 'Database computation failed');
                        }
                    }} className="w-full py-4 rounded-xl font-bold text-white shadow-lg bg-[var(--brand-primary)] transition-all hover:opacity-90">
                        Execute Loan Request
                    </button>
                </div>
            </div>
        </motion.div>
    );
}
