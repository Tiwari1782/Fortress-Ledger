import { motion } from 'framer-motion';
import { BarChart2, ScrollText, Activity, FileDown } from 'lucide-react';

export default function AnalyticsTab({
    analyticsData,
    statementYear,
    setStatementYear,
    statementMonth,
    setStatementMonth,
    handleGenerateStatement,
    stmtLoading,
    statement,
    exportStatementPDF,
}) {
    return (
        <motion.div key="analytics" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="rounded-3xl p-6 sm:p-8 border bg-[var(--bg-card)] border-[var(--border-default)]">
                    <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-[var(--text-primary)]"><BarChart2 size={20} className="text-[var(--brand-primary)]" /> SQL Window Functions</h3>
                    <p className="text-sm mb-6 text-[var(--text-secondary)] leading-relaxed">
                        These analytics are generated directly by the database engine in a single query using <span className="font-mono text-[var(--brand-primary)]">RANK() OVER()</span> and <span className="font-mono text-[var(--brand-primary)]">SUM() OVER(PARTITION BY type)</span>, demonstrating advanced analytical queries without needing a materialized view.
                    </p>
                    {analyticsData.length > 0 ? (
                        <div className="space-y-4">
                            {analyticsData.map((row, i) => (
                                <div key={i} className="p-4 rounded-xl border bg-[var(--bg-base)] border-[var(--border-default)] flex justify-between items-center">
                                    <div>
                                        <p className="font-bold text-sm text-[var(--text-primary)]">${parseFloat(row.amount).toFixed(2)} <span className="text-[10px] px-2 py-0.5 rounded-full border border-[var(--border-default)] ml-2">{row.type}</span></p>
                                        <p className="text-[11px] font-mono mt-1 text-[var(--text-secondary)]">Partition Avg: ${parseFloat(row.avg_by_type).toFixed(2)}</p>
                                    </div>
                                    <div className="text-right text-xs">
                                        <p className="text-[var(--text-secondary)]">Velocity Rank</p>
                                        <p className="font-bold font-mono text-[var(--brand-primary)]">#{row.largest_tx_rank}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : <p className="text-[var(--text-secondary)]">Generate transactions to see analytical window functions in action.</p>}
                </div>
                <div className="rounded-3xl p-6 sm:p-8 border bg-[var(--bg-card)] border-[var(--border-default)]">
                    <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-[var(--text-primary)]"><ScrollText size={20} className="text-[var(--brand-primary)]" /> Monthly Statement Builder</h3>
                    <p className="text-xs mb-4 leading-relaxed text-[var(--text-secondary)]">
                        Generate a cursor-based running balance ledger using <span className="font-mono font-bold text-[var(--brand-primary)]">sp_generate_monthly_statement</span>.
                    </p>
                    <div className="flex flex-wrap gap-3 mb-4">
                        <div className="flex-1 min-w-[80px]">
                            <select value={statementYear} onChange={e => setStatementYear(parseInt(e.target.value))} className="w-full p-3 rounded-xl border text-sm font-mono bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)]">
                                {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
                            </select>
                        </div>
                        <div className="flex-1 min-w-[80px]">
                            <select value={statementMonth} onChange={e => setStatementMonth(parseInt(e.target.value))} className="w-full p-3 rounded-xl border text-sm font-mono bg-[var(--bg-base)] border-[var(--border-default)] text-[var(--text-primary)]">
                                {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{String(i + 1).padStart(2, '0')}</option>)}
                            </select>
                        </div>
                        <button onClick={handleGenerateStatement} disabled={stmtLoading} className="px-6 rounded-xl font-bold text-white shadow-lg flex items-center justify-center transition-all disabled:opacity-50 bg-[var(--brand-primary)]">
                            {stmtLoading ? <Activity size={16} className="animate-spin" /> : 'Generate'}
                        </button>
                    </div>

                    {statement && statement.length > 0 && (
                        <>
                            <div className="flex justify-end mb-3">
                                <button onClick={exportStatementPDF} className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold border transition-all hover:opacity-80" style={{ borderColor: 'var(--border-default)', color: 'var(--brand-primary)' }}>
                                    <FileDown size={14} /> Export PDF
                                </button>
                            </div>
                            <div className="max-h-[400px] overflow-auto border border-[var(--border-default)] rounded-xl">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b border-[var(--border-default)] bg-[var(--bg-base)]">
                                            <th className="text-left py-2 px-2 text-[var(--text-secondary)]">Date</th>
                                            <th className="text-left py-2 px-2 text-[var(--text-secondary)]">Desc</th>
                                            <th className="text-right py-2 px-2 text-[var(--brand-primary)]">Balance</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {statement.map((row, i) => (
                                            <tr key={i} className="border-b border-[var(--border-default)] last:border-0 hover:bg-[var(--bg-hover)]">
                                                <td className="py-2 px-2 font-mono text-[10px] text-[var(--text-secondary)]">{row.tx_date ? new Date(row.tx_date).toLocaleDateString() : '-'}</td>
                                                <td className="py-2 px-2 font-medium text-[var(--text-primary)]">{row.description}</td>
                                                <td className="py-2 px-2 text-right font-mono font-bold text-[var(--text-primary)]">${parseFloat(row.running_balance).toFixed(2)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </motion.div>
    );
}
