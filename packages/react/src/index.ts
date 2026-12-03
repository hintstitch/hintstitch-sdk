import { useCallback, useLayoutEffect, useRef } from "react";
import { createFeedback, type Options } from "@hintstitch/browser";
export function useFeedback({ projectId, buildId, serverUrl, context, identity }: Options) {
  const providers = useRef({ context, identity });
  useLayoutEffect(() => {
    providers.current = { context, identity };
  }, [context, identity]);

  const email = identity?.email;
  const widget = useRef<ReturnType<typeof createFeedback> | null>(null);
  useLayoutEffect(() => {
    widget.current = createFeedback({
      projectId,
      buildId,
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
  }, [projectId, buildId, serverUrl, email]);
  return {
    open: useCallback(
      (trigger?: HTMLElement | { currentTarget: HTMLElement }) =>
        widget.current?.open(
          trigger instanceof HTMLElement ? trigger : trigger?.currentTarget,
        ),
      [],
    ),
    openFeedbackList: useCallback((trigger?: HTMLElement | { currentTarget: HTMLElement }) =>
      widget.current?.openFeedbackList(trigger instanceof HTMLElement ? trigger : trigger?.currentTarget), []),
    close: useCallback(() => widget.current?.close(), []),
  };
}
