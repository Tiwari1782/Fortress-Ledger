import { ArrowRight } from "lucide-react";

export default function LiveTicker({ isSystemLocked, tickerData }) {
  return (
    <>
      <style>{`
                @keyframes scroll { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
                .ticker-track { display: flex; width: max-content; animation: scroll 45s linear infinite; padding-left: 180px; }
                .ticker-track:hover { animation-play-state: paused; }
                .ticker-track:hover .ticker-item { opacity: 0.3; filter: grayscale(80%); }
                .ticker-track .ticker-item:hover { opacity: 1; filter: grayscale(0%); transform: scale(1.05); border-color: var(--brand-primary); box-shadow: 0 4px 12px rgba(0,0,0,0.2); z-index: 10; }
                .ticker-item { transition: all 0.3s ease; }
            `}</style>

      <div
        className="mt-[72px] h-12 border-b flex items-center relative overflow-hidden shadow-inner"
        style={{
          background: "var(--bg-base)",
          borderColor: "var(--border-default)",
        }}
      >
        <div
          className="absolute left-0 top-0 bottom-0 z-20 flex items-center px-6 lg:px-12 border-r glass shadow-[4px_0_12px_rgba(0,0,0,0.1)]"
          style={{
            borderColor: "var(--border-default)",
            background: "var(--bg-base)",
          }}
        >
          <span
            className={`w-2 h-2 rounded-full mr-2.5 ${isSystemLocked ? "bg-rose-500 shadow-[0_0_8px_#e11d48]" : "bg-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]"}`}
          ></span>
          <span
            className="text-[10px] font-bold uppercase tracking-widest"
            style={{
              color: isSystemLocked ? "#e11d48" : "var(--text-primary)",
            }}
          >
            {isSystemLocked ? "NETWORK LOCKED" : "Live Ledger"}
          </span>
        </div>
        <div
          className="absolute left-[140px] w-24 h-full z-10 pointer-events-none"
          style={{
            background:
              "linear-gradient(to right, var(--bg-base), transparent)",
          }}
        ></div>
        <div
          className="absolute right-0 w-24 h-full z-10 pointer-events-none"
          style={{
            background: "linear-gradient(to left, var(--bg-base), transparent)",
          }}
        ></div>

        {tickerData.length > 0 ? (
          <div className="ticker-track">
            {[...tickerData, ...tickerData].map((tx, idx) => (
              <div
                key={idx}
                className={`ticker-item flex items-center gap-3 px-4 py-1.5 mx-2 rounded-md border ${isSystemLocked ? "opacity-30 grayscale" : ""}`}
                style={{
                  borderColor: "var(--border-default)",
                  background: "var(--bg-card)",
                }}
              >
                <span
                  className="text-[10px] font-mono tracking-wider"
                  style={{
                    color:
                      tx.sender === "CENTRAL MINT"
                        ? "#3b82f6"
                        : "var(--text-secondary)",
                  }}
                >
                  {tx.sender.length > 12 && tx.sender !== "CENTRAL MINT"
                    ? tx.sender.substring(0, 8) + "..."
                    : tx.sender}
                </span>
                <ArrowRight
                  size={10}
                  style={{ color: "var(--text-secondary)" }}
                  className="opacity-50"
                />
                <span
                  className="text-[10px] font-mono tracking-wider font-bold"
                  style={{ color: "var(--text-primary)" }}
                >
                  {tx.receiver.length > 12
                    ? tx.receiver.substring(0, 8) + "..."
                    : tx.receiver}
                </span>
                <span
                  className="px-2 py-0.5 rounded text-[11px] font-bold ml-1"
                  style={{
                    background: "rgba(16, 185, 129, 0.1)",
                    color: "#10b981",
                  }}
                >
                  +$
                  {parseFloat(tx.amount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div
            className="w-full text-center text-[10px] font-mono uppercase tracking-widest pl-[160px]"
            style={{ color: "var(--text-secondary)" }}
          >
            Awaiting network traffic...
          </div>
        )}
      </div>
    </>
  );
}
