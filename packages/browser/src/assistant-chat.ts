type Message = { kind: "AI" | "Visitor"; body: string };

async function readAnswer(
  response: Response,
  onText: (delta: string) => void,
): Promise<unknown> {
  if (!response.headers.get("content-type")?.startsWith("application/x-ndjson"))
    return response.json(); // Completed turns can be replayed as a single snapshot.
  if (!response.body) throw Error("Missing response stream");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw Error("Incomplete reply");
      buffer += value;
      let newline;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const event = JSON.parse(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (event.type === "done") return event.messages;
        if (event.type !== "delta" || typeof event.text !== "string")
          throw Error("Interrupted reply");
        onText(event.text);
      }
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

export function assistantChat(
  main: HTMLElement,
  receipt: string,
  send: (turn: number, body: string, signal: AbortSignal) => Promise<Response>,
  handoff: (turn: number, body: string) => Promise<Response>,
  verify: () => void,
  finish: () => void,
  finalized = false,
) {
  let messages: Message[] = [];
  let partial = "";
  let liveText: HTMLParagraphElement | undefined;
  let pending: string | undefined = "";
  let busy = false,
    error = "",
    draft = "";
  let finalNote: string | undefined;
  let handingOff = false;
  let inference: AbortController | undefined;
  let followLatest = true;
  let readingPosition = 0;
  let unreadBelow = false;
  function showUnreadBelow(show: boolean) {
    unreadBelow = show;
    const jump = main.querySelector<HTMLButtonElement>(".jump-latest")!;
    jump.toggleAttribute("data-unread", show);
    if (show) jump.setAttribute("aria-description", "Unread reply text below");
    else jump.removeAttribute("aria-description");
    jump.title = show ? "Unread reply text below" : "Jump to latest reply";
  }
  function rememberPosition(log: HTMLElement) {
    if (!log.clientHeight) return;
    readingPosition = log.scrollTop;
    // Scroll offsets can be fractional even though the viewport metrics are rounded.
    followLatest = log.scrollHeight - log.clientHeight - readingPosition <= 1;
  }
  function render() {
    if (finalized) {
      main.innerHTML =
        '<div class="ai-chat"><h2>Feedback handed to the team</h2><p>Your report and conversation are ready for the team. You can follow up through your private email link.</p><button type="button">New feedback</button><details class="ai-receipt"><summary>Receipt</summary><small></small></details></div>';
      main.querySelector("button")!.onclick = finish;
      main.querySelector("small")!.textContent = receipt;
      return;
    }
    const previous = main.querySelector<HTMLElement>("[role=log]");
    if (previous) rememberPosition(previous);
    main.innerHTML =
      '<div class="ai-chat"><h2>Feedback received</h2><div class="chat-history"><div role="log" tabindex="0" aria-label="AI conversation"></div><button type="button" class="jump-latest" aria-label="Jump to latest reply" title="Jump to latest reply" hidden><span aria-hidden="true">↓</span></button></div><div role="status" class="ai-activity"></div><p role="alert"></p><form><label>Your reply<textarea rows="2" maxlength="4096" required></textarea></label><button type="submit">Reply to AI</button></form><button type="button" class="retry">Retry AI response</button><button type="button" class="handoff">Finish &amp; send to team</button><details class="ai-receipt"><summary>Receipt</summary><small></small></details></div>';
    main.querySelector("small")!.textContent = receipt;
    const log = main.querySelector<HTMLElement>("[role=log]")!;
    const append = (kind: string, body: string) => {
      const article = document.createElement("article"),
        by = document.createElement("strong"),
        text = document.createElement("p");
      by.textContent = kind === "AI" ? "Hintstitch AI" : "You";
      text.textContent = body;
      article.append(by, text);
      log.append(article);
      return text;
    };
    for (const m of messages) append(m.kind, m.body);
    if (pending) append("Visitor", pending);
    liveText = partial.trim() ? append("AI", partial) : undefined;
    if (liveText) liveText.dataset.streaming = "";
    const activity = main.querySelector<HTMLElement>(".ai-activity")!;
    activity.hidden = !busy || !!liveText;
    if (busy) {
      activity.innerHTML = `<div><strong>Hintstitch AI</strong><p>${messages.length ? "Preparing a reply" : "Reviewing your feedback"}</p></div>
        <span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
    }
    main.querySelector("[role=alert]")!.textContent = error;
    const form = main.querySelector("form")!;
    form.hidden =
      finalNote !== undefined || pending !== undefined || messages.length >= 47;
    const field = form.querySelector("textarea")!;
    field.value = draft;
    field.oninput = () => {
      draft = field.value;
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!busy && draft.trim()) {
        pending = draft;
        draft = "";
        void request();
      }
    };
    const retry = main.querySelector<HTMLButtonElement>(".retry")!;
    retry.hidden = !error || finalNote !== undefined;
    retry.onclick = () => void request();
    const done = main.querySelector<HTMLButtonElement>(".handoff")!;
    done.disabled = handingOff;
    if (handingOff) done.textContent = "Sending to team…";
    else if (finalNote !== undefined) done.textContent = "Retry handoff";
    done.onclick = () => void finalize();
    log.scrollTop = followLatest ? log.scrollHeight : readingPosition;
    const jump = main.querySelector<HTMLButtonElement>(".jump-latest")!;
    const syncJump = () => {
      rememberPosition(log);
      jump.hidden = followLatest;
      showUnreadBelow(!followLatest && unreadBelow);
    };
    jump.onclick = () => {
      log.focus({ preventScroll: true });
      log.scrollTop = log.scrollHeight;
      syncJump();
    };
    log.onscroll = syncJump;
    syncJump();
  }
  async function finalize() {
    if (handingOff || finalized) return;
    handingOff = true;
    finalNote ??= pending || draft;
    inference?.abort();
    partial = "";
    busy = false;
    error = "";
    render();
    try {
      const response = await handoff(Math.ceil(messages.length / 2), finalNote);
      if (response.status === 401) {
        verify();
        return;
      }
      if (!response.ok) throw Error();
      finalized = true;
    } catch {
      error =
        "Your report is saved. The handoff could not be confirmed. Please retry.";
    } finally {
      handingOff = false;
    }
    render();
  }
  async function request() {
    if (finalNote !== undefined) {
      await finalize();
      return;
    }
    if (busy || pending === undefined) return;
    busy = true;
    error = "";
    partial = "";
    render();
    try {
      inference = new AbortController();
      const response = await send(
        Math.ceil(messages.length / 2),
        pending,
        inference.signal,
      );
      if (finalNote !== undefined) return;
      if (
        response.status === 409 &&
        (await response.json()).error === "feedback_finalized"
      ) {
        finalized = true;
        busy = false;
        render();
        return;
      }
      if (response.status === 401) {
        busy = false;
        verify();
        return;
      }
      if (!response.ok) throw Error();
      const result = await readAnswer(response, (delta) => {
        if (finalNote !== undefined) return;
        partial += delta;
        if (!liveText) {
          if (partial.trim()) {
            render();
            if (!followLatest) showUnreadBelow(true);
          }
          return;
        }
        const log = liveText.closest<HTMLElement>("[role=log]")!;
        rememberPosition(log);
        liveText.append(delta);
        if (followLatest) log.scrollTop = log.scrollHeight;
        else if (!unreadBelow && delta.trim()) showUnreadBelow(true);
      });
      if (
        !Array.isArray(result) ||
        !result.length ||
        !result.every(
          (m) =>
            m &&
            (m.kind === "AI" || m.kind === "Visitor") &&
            typeof m.body === "string",
        )
      )
        throw Error();
      if (finalNote !== undefined) return;
      messages = result;
      pending = undefined;
    } catch {
      if (finalNote !== undefined) return;
      error = "Your feedback is saved. The AI could not reply. Try again.";
    }
    partial = "";
    busy = false;
    render();
  }
  return { render, request, finalize };
}
