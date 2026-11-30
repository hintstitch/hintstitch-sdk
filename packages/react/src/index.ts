import { useCallback, useLayoutEffect, useRef } from "react";
import { createFeedback, type Options } from "@hintstitch/browser";
export function useFeedback({ projectId, serverUrl, context, identity }: Options) {
  const providers = useRef({ context, identity });
  useLayoutEffect(() => {
    providers.current = { context, identity };
  }, [context, identity]);

  const email = identity?.email;
  const widget = useRef<ReturnType<typeof createFeedback> | null>(null);
  useLayoutEffect(() => {
    widget.current = createFeedback({
      projectId,
      serverUrl,
      context: () => providers.current.context?.(),
      identity: email === undefined ? undefined : {
        email,
        getToken: () => providers.current.identity!.getToken(),
      },
    });
    return () => {
      widget.current?.destroy();
      widget.current = null;
    };
  }, [projectId, serverUrl, email]);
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
