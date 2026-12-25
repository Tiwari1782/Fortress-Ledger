import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../../api/axios";
import { normalizeNode } from "../shared/constants";
import { AI_TIMINGS, prefersReducedMotion, scaleMs } from "../shared/timings";

const getAiWsUrl = () => {
  const base = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");
  return `${base.replace(/^http/i, "ws")}/ws/ai`;
};

const eventKey = (e) => `${e.run_id || "run"}:${e.seq ?? "0"}:${e.node || ""}:${e.status || ""}`;

/**
 * Shared queue-driven playback engine for /admin/ai.
 * Sequence per event: packet (0.8s) -> working amber (>=1.5s) -> settle green/red (0.4s) -> next.
 */
export default function useAiStream() {
  const [events, setEvents] = useState([]);
  const [index, setIndex] = useState(-1); // -1 = idle
  const [phase, setPhase] = useState("idle"); // idle | packet | working | settle | done
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(AI_TIMINGS.DEFAULT_SPEED);
  const [connected, setConnected] = useState(false);
  const [wsError, setWsError] = useState("");
  const seenKeysRef = useRef(new Set());

  const enqueue = useCallback((incoming) => {
    const list = Array.isArray(incoming) ? incoming : [incoming];
    const fresh = list.filter((ev) => {
      if (!ev) return false;
      const k = eventKey(ev);
      if (seenKeysRef.current.has(k)) return false;
      seenKeysRef.current.add(k);
      return true;
    });
    if (!fresh.length) return;
    setEvents((prev) => [...prev, ...fresh]);
    setIndex((cur) => (cur === -1 ? 0 : cur));
    setPhase((cur) => (cur === "idle" || cur === "done" ? "packet" : cur));
  }, []);

  useEffect(() => {
    let active = true;
    let ws = null;
    let reconnectTimer = null;
    let pingTimer = null;
    let attempt = 0;

    const connect = () => {
      if (!active) return;
      try {
        ws = new WebSocket(getAiWsUrl());
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (!active) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnected(true);
        setWsError("");
        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send("ping");
            } catch {
              // ignored; onclose handles reconnect
            }
          }
        }, 25000);
      };

      ws.onerror = () => {
        if (active) setWsError("Reconnecting live event stream…");
      };

      ws.onclose = () => {
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!active) return;
        setConnected(false);
        scheduleReconnect();
      };

      ws.onmessage = (evt) => {
        if (!active) return;
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.event === "ai_event" && payload.data) enqueue(payload.data);
        } catch {
          // ignore malformed frames
        }
      };
    };

    const scheduleReconnect = () => {
      if (!active || reconnectTimer) return;
      const delay = Math.min(1000 * 2 ** attempt, 12000);
      attempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (ws) {
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        if (ws.readyState === WebSocket.OPEN) ws.close();
        else if (ws.readyState === WebSocket.CONNECTING) ws.onopen = () => ws.close();
      }
    };
  }, [enqueue]);

  // Queue state machine (single timer, respects speed, pause, and reduced motion).
  useEffect(() => {
    if (paused || index < 0 || index >= events.length) return undefined;
    if (phase === "idle" || phase === "done") return undefined;

    const reduced = prefersReducedMotion();
    const curEv = events[index];
    const realMs = Number(curEv?.duration_ms) || 0;

    let delay = 0;
    let nextFn = null;

    if (phase === "packet") {
      delay = reduced ? 0 : scaleMs(AI_TIMINGS.PACKET_TRAVEL_MS, speed);
      nextFn = () => setPhase("working");
    } else if (phase === "working") {
      const workBase = Math.max(AI_TIMINGS.MIN_NODE_WORK_MS, Math.min(realMs, 4000));
      delay = reduced ? 0 : scaleMs(workBase, speed);
      nextFn = () => setPhase("settle");
    } else if (phase === "settle") {
      delay = reduced ? 0 : scaleMs(AI_TIMINGS.DONE_FADE_MS, speed);
      nextFn = () => {
        if (index + 1 < events.length) {
          setIndex(index + 1);
          setPhase("packet");
        } else {
          setPhase("done");
        }
      };
    }

    const timer = setTimeout(nextFn, delay);
    return () => clearTimeout(timer);
  }, [events, index, phase, paused, speed]);

  const reset = useCallback(() => {
    seenKeysRef.current = new Set();
    setEvents([]);
    setIndex(-1);
    setPhase("idle");
    setPaused(false);
  }, []);

  const loadRunEvents = useCallback(
    async (runId) => {
      const res = await api.get(`/admin/ai/runs/${runId}/events`);
      const list = res.data || [];
      enqueue(list);
      return list;
    },
    [enqueue]
  );

  const replay = useCallback(() => {
    if (!events.length) return;
    setPaused(false);
    setIndex(0);
    setPhase("packet");
  }, [events.length]);

  const seek = useCallback(
    (stepOneBased) => {
      if (!events.length) return;
      const clamped = Math.max(0, Math.min(events.length - 1, stepOneBased - 1));
      setPaused(true);
      setIndex(clamped);
      setPhase("settle");
    },
    [events.length]
  );

  const togglePause = useCallback(() => {
    setPaused((p) => !p);
  }, []);

  const displayedEvents = useMemo(
    () => (index < 0 ? [] : events.slice(0, index + 1)),
    [events, index]
  );
  const activeEvent = index >= 0 && index < events.length ? events[index] : null;
  const finished = events.length > 0 && phase === "done";

  // Single authoritative node state map shared by every view.
  const nodeStates = useMemo(() => {
    const map = {};
    displayedEvents.forEach((ev, i) => {
      const n = normalizeNode(ev.node);
      const via = ev.tool ? normalizeNode(ev.tool) : null;
      const isCurrent = i === index && phase !== "done";

      if (isCurrent) {
        if (phase === "packet") {
          map[n] = map[n] || "waiting";
        } else if (phase === "working") {
          map[n] = "working";
          if (via) map[via] = "working";
          if (via === "ledger") map.db = "working";
          map.audit = "working";
        } else {
          const finalSt = ev.status === "failed" ? "failed" : "done";
          map[n] = finalSt;
          if (via) map[via] = finalSt;
          if (via === "ledger") map.db = finalSt;
          map.audit = "done";
        }
      } else {
        const finalSt = ev.status === "failed" ? "failed" : "done";
        map[n] = finalSt;
        if (via) map[via] = finalSt;
        if (via === "ledger") map.db = finalSt;
        map.audit = "done";
      }
    });
    if (displayedEvents.length > 0) map.ui = "done";
    return map;
  }, [displayedEvents, index, phase]);

  return {
    events,
    visibleEvents: displayedEvents,
    activeEvent,
    activePhase: phase,
    nodeStates,
    cursor: index < 0 ? 0 : index + 1,
    paused,
    speed,
    setSpeed,
    connected,
    wsError,
    finished,
    reset,
    replay,
    seek,
    togglePause,
    loadRunEvents,
  };
}
