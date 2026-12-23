import { motion } from "framer-motion";
import { Activity, BadgeDollarSign, ArrowRight } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";

const VolumeTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    return (
      <div
        className="glass p-3 rounded-xl border shadow-xl"
        style={{ borderColor: "var(--border-default)" }}
      >
        <p
          className="text-[10px] font-bold uppercase mb-1"
          style={{ color: "var(--text-secondary)" }}
        >
          Tx Volume
        </p>
        <p
          className="text-lg font-mono font-bold"
          style={{ color: "var(--brand-primary)" }}
        >
          ${Number(payload[0].value).toLocaleString()}
        </p>
      </div>
    );
  }
  return null;
};

export default function LiquidityAndMintRow({
  isSystemLocked,
  displayFlow,
  msg,
  supplyForm,
  setSupplyForm,
  handleSupplyCapital,
  fadeUp,
}) {
  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8 transition-opacity duration-700 ${isSystemLocked ? "opacity-50 pointer-events-none" : "opacity-100"}`}
    >
      <motion.div
        initial="hidden"
        animate="visible"
        custom={4}
        variants={fadeUp}
        className="lg:col-span-2 rounded-3xl border p-6 glass flex flex-col"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center justify-between mb-6">
          <h3
            className="font-bold flex items-center gap-2"
            style={{ color: "var(--text-primary)" }}
          >
            <Activity size={18} style={{ color: "var(--brand-primary)" }} />{" "}
            Network Volume (30 Days)
          </h3>
          <span
            className="text-[10px] uppercase font-bold border px-2 py-1 rounded-md"
            style={{
              borderColor: "var(--border-default)",
              color: "var(--brand-primary)",
              background: "rgba(5, 150, 105, 0.1)",
            }}
          >
            Live Sync
          </span>
        </div>
        <div className="flex-1 w-full h-[220px]">
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart
              data={displayFlow}
              margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="colorVolume" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--brand-primary)"
                    stopOpacity={0.4}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--brand-primary)"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--border-default)"
                opacity={0.5}
              />
              <XAxis
                dataKey="time"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                dy={10}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                tickFormatter={(val) =>
                  val >= 1000000
                    ? `$${(val / 1000000).toFixed(1)}M`
                    : `$${val / 1000}k`
                }
              />
              <RechartsTooltip content={<VolumeTooltip />} />
              <Area
                type="monotone"
                dataKey="volume"
                stroke="var(--brand-primary)"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorVolume)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <motion.div
        initial="hidden"
        animate="visible"
        custom={5}
        variants={fadeUp}
        className="rounded-3xl border p-6 glass flex flex-col justify-center"
        style={{ borderColor: "var(--border-default)" }}
      >
        <h3
          className="font-bold mb-6 flex items-center gap-2"
          style={{ color: "var(--text-primary)" }}
        >
          <BadgeDollarSign
            size={18}
            style={{ color: "var(--brand-primary)" }}
          />{" "}
          System Capital Injection
        </h3>
        {msg.text && (
          <div
            className="p-3 rounded-xl text-xs font-bold mb-4 border"
            style={{
              background:
                msg.type === "error"
                  ? "rgba(225,29,72,0.1)"
                  : "rgba(5,150,105,0.1)",
              color:
                msg.type === "error" ? "#e11d48" : "var(--brand-primary)",
              borderColor:
                msg.type === "error"
                  ? "rgba(225,29,72,0.3)"
                  : "rgba(5,150,105,0.3)",
            }}
          >
            {msg.text}
          </div>
        )}
        <form onSubmit={handleSupplyCapital} className="space-y-4">
          <div>
            <label
              className="block text-[10px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Target Account ID
            </label>
            <input
              required
              value={supplyForm.account_no}
              onChange={(e) =>
                setSupplyForm({ ...supplyForm, account_no: e.target.value })
              }
              type="text"
              placeholder="FLXXXXXXXXXX"
              className="w-full p-3 rounded-xl border focus:ring-2 font-mono text-sm transition-all"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
                outlineColor: "var(--brand-primary)",
              }}
            />
          </div>
          <div>
            <label
              className="block text-[10px] font-bold uppercase tracking-wider mb-1.5"
              style={{ color: "var(--text-secondary)" }}
            >
              Amount (USD)
            </label>
            <input
              required
              value={supplyForm.amount}
              onChange={(e) =>
                setSupplyForm({ ...supplyForm, amount: e.target.value })
              }
              type="number"
              step="0.01"
              min="1"
              placeholder="0.00"
              className="w-full p-3 rounded-xl border focus:ring-2 font-mono text-sm transition-all"
              style={{
                background: "var(--bg-base)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
                outlineColor: "var(--brand-primary)",
              }}
            />
          </div>
          <button
            type="submit"
            className="w-full py-3.5 rounded-xl text-sm font-bold text-white shadow-lg flex items-center justify-center gap-2 transition-all hover:opacity-90"
            style={{ background: "var(--brand-primary)" }}
          >
            Execute Mint <ArrowRight size={16} />
          </button>
        </form>
      </motion.div>
    </div>
  );
}
