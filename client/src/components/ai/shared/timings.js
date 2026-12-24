/**
 * Single timing configuration for AI Command Center animations.
 * All views (SystemMap, Pipeline, ActivityFeed, Evals, Audit) read from here.
 * Real backend durations are always displayed separately; these control playback pacing only.
 */
export const AI_TIMINGS = {
  PACKET_TRAVEL_MS: 800, // Cable packet travel before node activates
  MIN_NODE_WORK_MS: 1500, // Minimum amber working state per step
  DONE_FADE_MS: 400, // Smooth green/red settle fade before next cable
  TRANSITION_CSS: "0.4s ease-in-out",
  EVAL_STEP_MS: 90,
  AUDIT_VERIFY_STEP_MS: 260,
  SPEEDS: [0.5, 1, 2],
  DEFAULT_SPEED: 1,
};

export const scaleMs = (ms, speed = 1) => {
  const safe = Number(speed) > 0 ? Number(speed) : 1;
  return Math.max(0, Math.round(ms / safe));
};

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
