import { motion } from "framer-motion";
import { PieChart as PieIcon, BarChart2 } from "lucide-react";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const VelocityTooltip = ({ active, payload }) => {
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
          Throughput
        </p>
        <p
          className="text-lg font-mono font-bold"
          style={{ color: "var(--text-primary)" }}
        >
          {payload[0].value} <span className="text-xs">TXs</span>
        </p>
      </div>
    );
  }
  return null;
};

const PIE_COLORS = {
  ACTIVE: "#10b981",
  FROZEN: "#e11d48",
  SYSTEM: "#3b82f6",
};

export default function SecondaryAnalyticsRow({
  isSystemLocked,
  displayDist,
  displayFlow,
  fadeUp,
}) {
  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8 transition-opacity duration-700 ${isSystemLocked ? "opacity-50" : "opacity-100"}`}
    >
      <motion.div
        initial="hidden"
        animate="visible"
        custom={6}
        variants={fadeUp}
        className="rounded-3xl border p-6 glass flex flex-col"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center justify-between mb-2">
          <h3
            className="font-bold flex items-center gap-2"
            style={{ color: "var(--text-primary)" }}
          >
            <PieIcon size={18} style={{ color: "var(--brand-primary)" }} />{" "}
            Liquidity Distribution
          </h3>
        </div>
        <div className="flex-1 w-full h-[180px] flex items-center justify-center relative">
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={displayDist}
                innerRadius={55}
                outerRadius={80}
                paddingAngle={5}
                dataKey="value"
                stroke="none"
              >
                {displayDist.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={PIE_COLORS[entry.name] || "#8884d8"}
                  />
                ))}
              </Pie>
              <RechartsTooltip
                formatter={(value) => `$${Number(value).toLocaleString()}`}
                contentStyle={{
                  background: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                  borderRadius: "12px",
                }}
                itemStyle={{
                  color: "var(--text-primary)",
                  fontWeight: "bold",
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      <motion.div
        initial="hidden"
        animate="visible"
        custom={7}
        variants={fadeUp}
        className="lg:col-span-2 rounded-3xl border p-6 glass flex flex-col"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center justify-between mb-6">
          <h3
            className="font-bold flex items-center gap-2"
            style={{ color: "var(--text-primary)" }}
          >
            <BarChart2 size={18} style={{ color: "var(--brand-primary)" }} />{" "}
            Transaction Velocity
          </h3>
        </div>
        <div className="flex-1 w-full h-[180px]">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart
              data={displayFlow}
              margin={{ top: 0, right: 0, left: 0, bottom: 0 }}
            >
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
                allowDecimals={false}
              />
              <RechartsTooltip
                content={<VelocityTooltip />}
                cursor={{ fill: "var(--border-default)", opacity: 0.4 }}
              />
              <Bar
                dataKey="tx_count"
                fill="var(--text-primary)"
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </motion.div>
    </div>
  );
}
