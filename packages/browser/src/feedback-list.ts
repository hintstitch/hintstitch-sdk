import { attachmentHint, attachmentTypes, selectionError } from "./attachments.js";

type RequestApi = (route: string, init?: RequestInit) => Promise<Response>;
type Item = { id?: string; title?: string; summary: string; status: string; updated?: number };
type Detail = {
  report: { comment: string; status: string; image: boolean };
  context?: { elements: { note: string }[] };
  messages: { id: number; kind: string; body: string }[];
  attachments: { id: string; name: string; message: number | null }[];
};

export function feedbackList(main: HTMLElement, fetchApi: RequestApi, verify: () => void) {
  function page(title: string) {
    const section = document.createElement("section");
    const heading = document.createElement("h2");
    heading.textContent = title;
    section.className = "feedback-list";
    section.append(heading);
    main.replaceChildren(section);
    return section;
  }
  function text(parent: HTMLElement, value: string) {
    const line = document.createElement("p");
    line.textContent = value;
    parent.append(line);
  }
  function button(parent: HTMLElement, label: string, action: () => void) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.onclick = action;
    parent.append(element);
    return element;
  }
  async function request(view: HTMLElement, route: string, init?: RequestInit) {
    const response = await fetchApi(route, init);
    if (!view.isConnected) throw Error();
    if (response.status === 401) verify();
    if (!response.ok) throw Error();
    return response;
  }
  async function list(board = false, number = 0) {
    const view = page(board ? "Feedback board" : "My feedback");
    button(view, board ? "My feedback" : "Feedback board", () => void list(!board));
    const status = document.createElement("p");
    status.textContent = "Loading…";
    view.append(status);
    try {
      const response = await request(view, (board ? "/board" : "/history") + "?page=" + number);
      const items: Item[] = await response.json();
      status.textContent = items.length ? "" : "No feedback on this page.";
      for (const item of items) {
        if (board) {
          const heading = document.createElement("h3");
          heading.textContent = item.title!;
          view.append(heading);
          text(view, item.summary);
        } else button(view, item.summary || "Feedback", () => void detail(item.id!, number));
        text(view, [item.status, item.updated && new Date(item.updated * 1000).toLocaleString()].filter(Boolean).join(" · "));
      }
      if (number) button(view, "Previous", () => void list(board, number - 1));
      if (items.length === 50) button(view, "Next", () => void list(board, number + 1));
    } catch {
      status.textContent = "Could not load feedback.";
      button(view, "Retry", () => void list(board, number));
    }
  }
  async function detail(id: string, number: number) {
    const route = "/history/" + encodeURIComponent(id);
    const view = page("Feedback details");
    button(view, "Back to my feedback", () => void list(false, number));
    try {
      const data: Detail = await (await request(view, route)).json();
      text(view, data.report.status);
      text(view, data.report.comment);
      for (const element of data.context?.elements ?? []) text(view, element.note);
      function download(label: string, suffix: string) {
        button(view, label, async () => {
          try {
            const blob = await (await request(view, route + suffix)).blob();
            if (!view.isConnected) return;
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = label;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          } catch { text(view, "Download failed. Select the file to retry."); }
        });
      }
      function files(message: number | null) {
        for (const f of data.attachments.filter(f => f.message === message))
          download(f.name, "/files/" + encodeURIComponent(f.id));
      }
      if (data.report.image) download("Screenshot.png", "/image");
      files(null);
      for (const message of data.messages) {
        text(view, message.kind);
        text(view, message.body);
        files(message.id);
      }
      const body = document.createElement("textarea");
      body.setAttribute("aria-label", "Your reply");
      body.maxLength = 16384;
      const attachments = document.createElement("input");
      attachments.type = "file";
      attachments.setAttribute("aria-label", "Attach files");
      attachments.multiple = true;
      attachments.accept = attachmentTypes;
      view.append(body, attachments);
      text(view, attachmentHint);
      const alert = document.createElement("p");
      alert.setAttribute("role", "alert");
      view.append(alert);
      let draft = crypto.randomUUID();
      body.oninput = attachments.onchange = () => { draft = crypto.randomUUID(); };
      const send = button(view, "Send reply", async () => {
        const selected = Array.from(attachments.files ?? []);
        const error = selectionError(selected);
        if (error || (!body.value.trim() && !selected.length)) {
          alert.textContent = error || "Enter a reply or select a file.";
          return;
        }
        const form = new FormData();
        form.set("draft", draft);
        form.set("body", body.value);
        for (const f of selected) form.append("attachments", f);
        send.disabled = body.disabled = attachments.disabled = true;
        try {
          await request(view, route + "/messages", { method: "POST", body: form });
          await detail(id, number);
        } catch { alert.textContent = "Could not send your reply. Try again."; }
        finally { send.disabled = body.disabled = attachments.disabled = false; }
      });
    } catch {
      text(view, "Could not load this conversation.");
      button(view, "Retry", () => void detail(id, number));
    }
  }
  void list();
}
