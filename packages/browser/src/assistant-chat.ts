type Message = { kind: "AI" | "Visitor"; body: string };

export function assistantChat(
  main: HTMLElement,
  receipt: string,
  send: (turn: number, body: string) => Promise<Response>,
  verify: () => void,
  finish: () => void,
) {
  let messages: Message[] = [];
  let pending: string | undefined = "";
  let busy = false,
    error = "",
    draft = "";
  function render() {
    main.innerHTML =
      '<div class="ai-chat"><h2>Feedback received</h2><div role="log" aria-label="AI conversation"></div><div role="status" class="ai-activity"></div><p role="alert"></p><form><label>Your reply<textarea rows="2" maxlength="4096" required></textarea></label><button type="submit">Reply to AI</button></form><button type="button" class="retry">Retry AI response</button><button type="button" class="another-code">New feedback</button><details class="ai-receipt"><summary>Receipt</summary><small></small></details></div>';
    main.querySelector("small")!.textContent = receipt;
    const log = main.querySelector("[role=log]")!;
    const append = (kind: string, body: string) => {
      const article = document.createElement("article"),
        by = document.createElement("strong"),
        text = document.createElement("p");
      by.textContent = kind === "AI" ? "Hintstitch AI" : "You";
      text.textContent = body;
      article.append(by, text);
      log.append(article);
    };
    for (const m of messages) append(m.kind, m.body);
    if (pending) append("Visitor", pending);
    const activity = main.querySelector<HTMLElement>(".ai-activity")!;
    activity.hidden = !busy;
    if (busy) {
      activity.innerHTML = `<div><strong>Hintstitch AI</strong><p>${messages.length ? "Preparing a reply" : "Reviewing your feedback"}</p></div>
        <span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;
    }
    main.querySelector("[role=alert]")!.textContent = error;
    const form = main.querySelector("form")!;
    form.hidden = pending !== undefined || messages.length >= 47;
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
    retry.hidden = !error;
    retry.onclick = () => void request();
    const next = main.querySelector<HTMLButtonElement>(".another-code")!;
    next.onclick = finish;
    next.hidden = busy;
    log.scrollTop = log.scrollHeight;
  }
  async function request() {
    if (busy || pending === undefined) return;
    busy = true;
    error = "";
    render();
    try {
      const response = await send(Math.ceil(messages.length / 2), pending);
      if (response.status === 401) {
        busy = false;
        verify();
        return;
      }
      if (!response.ok) throw Error();
      const result: unknown = await response.json();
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
      messages = result;
      pending = undefined;
    } catch {
      error = "Your feedback is saved. The AI could not reply. Try again.";
    }
    busy = false;
    render();
  }
  return { render, request };
}
