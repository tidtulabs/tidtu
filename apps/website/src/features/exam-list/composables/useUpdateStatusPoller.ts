import { onUnmounted } from "vue";
import { checkExamListUpdate, type UpdateStatusResponse } from "../api/getExamList";

const POLL_DELAYS_MS = [60000, 120000, 180000, 240000, 300000];

let pollTimer: ReturnType<typeof setTimeout> | null = null;
let pollCount = 0;
let activeHandlers: {
  onReady?: () => void | Promise<void>;
  onFailed?: (res: UpdateStatusResponse) => void;
} | null = null;

function stop() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
  pollCount = 0;
}

function scheduleNextPoll() {
  const delay = POLL_DELAYS_MS[pollCount];
  if (delay == null) {
    stop();
    return;
  }
  pollTimer = setTimeout(() => void poll(), delay);
}

async function poll() {
  pollCount++;

  try {
    const res = await checkExamListUpdate();
    if (res.overallStatus === "ready" || res.isFresh) {
      const handlers = activeHandlers;
      stop();
      try {
        await handlers?.onReady?.();
      } catch {
        // ignore handler errors to avoid unhandled rejection
      }
      return;
    }

    if (res.overallStatus === "failed") {
      const handlers = activeHandlers;
      stop();
      try {
        handlers?.onFailed?.(res);
      } catch {
        // ignore handler errors
      }
      return;
    }
  } catch {
    // retry on next scheduled interval
  }

  scheduleNextPoll();
}

export function useUpdateStatusPoller() {
  function start(handlers?: {
    onReady?: () => void | Promise<void>;
    onFailed?: (res: UpdateStatusResponse) => void;
  }) {
    if (pollTimer) return;
    activeHandlers = handlers ?? null;
    pollCount = 0;
    scheduleNextPoll();
  }

  onUnmounted(() => {
    stop();
  });

  return { start, stop };
}
