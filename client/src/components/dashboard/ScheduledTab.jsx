import { motion } from 'framer-motion';
import { Calendar, ArrowRight, Clock } from 'lucide-react';

export default function ScheduledTab({
    scheduleForm,
    setScheduleForm,
    handleScheduleTransfer,
    scheduledData,
}) {
    return (
        <motion.div key="scheduled" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="col-span-1 border rounded-3xl p-6 sm:p-8 bg-[var(--bg-card)] border-[var(--border-default)]">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-[var(--text-primary)]"><Calendar size={20} className="text-[var(--brand-primary)]" /> Automate Transfers</h3>
                <p className="text-xs mb-6 text-[var(--text-secondary)] leading-relaxed">
                    Schedules are executed automatically by the <span className="font-mono text-[var(--brand-primary)]">evt_process_scheduled_transfers</span> MySQL Event running in the background.
                </p>
                <form onSubmit={handleScheduleTransfer} className="space-y-4">
                    <div>
                        <input required value={scheduleForm.receiver} onChange={e => setScheduleForm({ ...scheduleForm, receiver: e.target.value })} type="text" placeholder="Destination FLXXXXXXXXXX" className="w-full p-4 rounded-xl border focus:ring-2 font-mono text-sm bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)] outline-emerald-500" />
                    </div>
                    <div>
                        <input required value={scheduleForm.amount} onChange={e => setScheduleForm({ ...scheduleForm, amount: e.target.value })} type="number" step="0.01" min="1" placeholder="Amount USD ($)" className="w-full p-4 rounded-xl border focus:ring-2 font-mono text-sm bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)] outline-emerald-500" />
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider mb-2 mt-2 text-[var(--text-secondary)]">Frequency (Days)</label>
                        <input required value={scheduleForm.interval} onChange={e => setScheduleForm({ ...scheduleForm, interval: e.target.value })} type="number" min="1" placeholder="30" className="w-full p-3 rounded-xl border font-mono text-sm bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)]" />
                    </div>
                    <button type="submit" className="w-full py-4 mt-2 rounded-xl font-bold text-white shadow-lg flex items-center justify-center gap-2 group transition-all bg-[var(--brand-primary)]">
                        Inject MySQL Event <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                </form>
            </div>
            <div className="lg:col-span-2 border rounded-3xl p-6 sm:p-8 bg-[var(--bg-card)] border-[var(--border-default)]">
                <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-[var(--text-primary)]"><Clock size={20} className="text-[var(--brand-primary)]" /> Active Events Queue</h3>
                {scheduledData.length === 0 ? (
                    <p className="text-[var(--text-secondary)]">No scheduled events active in the MySQL scheduler queue.</p>
                ) : (
                    <div className="space-y-4">
                        {scheduledData.map(st => (
                            <div key={st.id} className="p-5 border rounded-2xl bg-[var(--bg-base)] border-[var(--border-default)] flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                                <div>
                                    <p className="font-bold text-[var(--text-primary)] flex items-center gap-2">
                                        <span className="font-mono">${parseFloat(st.amount).toFixed(2)}</span>
                                        <ArrowRight size={14} className="text-[var(--text-secondary)]" />
                                        <span className="font-mono text-sm">{st.receiver_account}</span>
                                    </p>
                                    <p className="text-xs mt-1 text-[var(--text-secondary)]">Frequency: Every {st.interval_days} days</p>
                                </div>
                                <div className="text-right">
                                    <div className={`text-[10px] font-bold uppercase px-3 py-1 rounded-full border inline-block mb-1 ${st.status === 'ACTIVE' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' : 'bg-rose-500/10 text-rose-500 border-rose-500/30'}`}>
                                        {st.status}
                                    </div>
                                    <p className="text-[10px] font-mono text-[var(--text-secondary)]">Next: {new Date(st.next_execution).toLocaleString()}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </motion.div>
    );
}
