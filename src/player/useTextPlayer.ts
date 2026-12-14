// Text player: steps through a script line by line, holding each line for
// about as long as it would take to say it, and counting down each pause.
// When audio exists, this is replaced by (or synced to) the audio track.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type PlayerState = "idle" | "playing" | "paused" | "done";

const TICK_MS = 200;

export function useTextPlayer(durations: number[]) {
  const [state, setState] = useState<PlayerState>("idle");
  const [index, setIndex] = useState(0);
  const [stepElapsed, setStepElapsed] = useState(0);
  const last = useRef<number | null>(null);

  const offsets = useMemo(() => {
    const out: number[] = [];
    let sum = 0;
    for (const d of durations) {
      out.push(sum);
      sum += d;
    }
    return { starts: out, total: sum };
  }, [durations]);

  // New script (e.g. language switched): start over.
  useEffect(() => {
    setState("idle");
    setIndex(0);
    setStepElapsed(0);
  }, [durations]);

  useEffect(() => {
    if (state !== "playing") {
      last.current = null;
      return;
    }
    last.current = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const delta = now - (last.current ?? now);
      last.current = now;
      setStepElapsed((e) => e + delta);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [state]);

  // Move on when the current step's time is up.
  useEffect(() => {
    if (state !== "playing") return;
    const d = durations[index];
    if (d === undefined) return;
    if (stepElapsed >= d) {
      if (index + 1 >= durations.length) {
        setState("done");
        setStepElapsed(d);
      } else {
        setIndex(index + 1);
        setStepElapsed(stepElapsed - d);
      }
    }
  }, [stepElapsed, index, durations, state]);

  const play = useCallback(() => {
    if (state === "done") {
      setIndex(0);
      setStepElapsed(0);
    }
    setState("playing");
  }, [state]);

  const pause = useCallback(() => setState("paused"), []);

  const goTo = useCallback(
    (i: number) => {
      const clamped = Math.max(0, Math.min(durations.length - 1, i));
      setIndex(clamped);
      setStepElapsed(0);
      setState((s) => (s === "done" || s === "idle" ? "paused" : s));
    },
    [durations.length]
  );

  const restart = useCallback(() => {
    setIndex(0);
    setStepElapsed(0);
    setState("idle");
  }, []);

  const elapsed = (offsets.starts[index] ?? 0) + Math.min(stepElapsed, durations[index] ?? 0);

  return {
    state,
    index,
    stepElapsed,
    stepDuration: durations[index] ?? 0,
    elapsed,
    total: offsets.total,
    play,
    pause,
    restart,
    next: () => goTo(index + 1),
    prev: () => goTo(index - 1),
  };
}
