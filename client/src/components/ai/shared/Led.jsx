import { STATUS_COLOR } from "./constants";

export default function Led({ status = "waiting", label }) {
  const color = STATUS_COLOR[status] || STATUS_COLOR.waiting;
  const active = status === "working" || status === "thinking";
  return (
    <span
      className={`ai-led ${active ? "ai-on" : ""}`}
      style={{ background: color }}
      aria-label={label || status}
      title={label || status}
    />
  );
}
