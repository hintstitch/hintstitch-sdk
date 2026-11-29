import { useCallback, useEffect, useRef } from "react";
import { createFeedback, type Options } from "@hintstitch/browser";
export function useFeedback({ projectId, endpoint }: Options) {
  const widget = useRef<ReturnType<typeof createFeedback> | null>(null);
  useEffect(() => {
    widget.current = createFeedback({ projectId, endpoint });
    return () => {
      widget.current?.destroy();
      widget.current = null;
    };
  }, [projectId, endpoint]);
  return {
    open: useCallback(
      (trigger?: HTMLElement | { currentTarget: HTMLElement }) =>
        widget.current?.open(
          trigger instanceof HTMLElement ? trigger : trigger?.currentTarget,
        ),
      [],
    ),
    close: useCallback(() => widget.current?.close(), []),
  };
}
