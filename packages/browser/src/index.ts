import { feedbackList } from "./feedback-list.js";
import { attachmentTypes, attachmentHint, selectionError } from "./attachments.js";
import { assistantChat } from "./assistant-chat.js";
import { pageTools } from "./page-tools.js";
import { widgetStyles } from "./styles.js";
import { mountVerificationCode } from "./verification-code.js";
import { captureViewport, encode } from "./capture.js";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type AppContext = { [key: string]: JsonValue };
export type Options = {
  projectId: string;
  buildId?: string;
  serverUrl: string;
  identity?: { email: string; getToken: () => Promise<string> };
  context?: () => AppContext | undefined;
};
type Stage = "email" | "code" | "toolbar" | "review" | "receipt";
type Draft = {
  comment: string;
  path: string;
  image?: Blob;
  files: File[];
  metadata: string;
  key: string;
};
export function createFeedback({ projectId, buildId, serverUrl, context: readAppContext, identity }: Options) {
  const server = new URL(serverUrl);
  const localHttp = server.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(server.hostname);
  if ((!localHttp && server.protocol !== "https:") || server.href !== server.origin + "/")
    throw Error("serverUrl must be an HTTPS origin or a local HTTP loopback origin.");
  const api = server.origin + "/feedback/v1/projects/" + encodeURIComponent(projectId);
  const storageKey = "hintstitch:visitor:" + api;
  let sessionToken: string | null = null;
  try {
    if (identity) sessionStorage.removeItem(storageKey);
    else sessionToken = sessionStorage.getItem(storageKey);
  } catch { /* Storage may be disabled. Keep the session in memory. */ }
  function setSession(token: string | null) {
    sessionToken = token;
    try {
      if (token) sessionStorage.setItem(storageKey, token);
      else sessionStorage.removeItem(storageKey);
    } catch { /* In-memory sessions still work for this page. */ }
  }
  const host = document.createElement("div");
  host.setAttribute("data-hintstitch-widget", "");
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>${widgetStyles}</style>
  <dialog aria-label="Hintstitch feedback"><header><strong>Hintstitch</strong><button aria-label="Close feedback">×</button></header><main></main></dialog>`;
  document.body.append(host);
  const dialog = shadow.querySelector("dialog")!,
    main = shadow.querySelector("main")!;
  const abort = new AbortController();
  let stage: Stage = "email",
    challenge = "",
    comment = "",
    email = "",
    receipt = "",
    key = crypto.randomUUID();
  let image: Blob | undefined,
    url = "",
    frozen: Draft | undefined,
    busy = false,
    destroyed = false;
  const tools = pageTools(shadow, () => {
    captureRemoved = false;
    draw();
  });
  let context: (ReturnType<typeof tools.snapshot>["metadata"] & { app?: AppContext }) | undefined;
  let chat: ReturnType<typeof assistantChat> | undefined;
  let selectedFiles: File[] = [];
  let supportsFiles = false;
  let aiEnabled = false;
  let supportsAnnotationGeometry = false;
  function readCapabilities(response: Response) {
    supportsFiles = response.headers.get("Hintstitch-Attachment-Version") === "1";
    aiEnabled = response.headers.get("Hintstitch-AI-Enabled") !== "false";
    supportsAnnotationGeometry = response.headers.get("Hintstitch-Annotation-Version") === "1";
  }
  let capturePath = "";
  let captureRemoved = false;
  let generation = 0;
  let wantsList = false;
  function showList() {
    if (!dialog.open || destroyed) return;
    wantsList = true;
    tools.hide();
    dialog.close();
    dialog.classList.remove("bar");
    dialog.showModal();
    feedbackList(main, fetchApi, () => { stage = "email"; draw(); });
  }
  function clearImage() {
    if (url) URL.revokeObjectURL(url);
    url = "";
    image = undefined;
  }
  let releaseTrigger: (() => void) | undefined;
  function anchorTo(trigger: HTMLElement) {
    const style = trigger.style;
    const visibility = style.getPropertyValue("visibility");
    const priority = style.getPropertyPriority("visibility");
    // Preserve the button's layout box as the anchor throughout the session.
    style.setProperty("visibility", "hidden", "important");
    const place = () => {
      const anchor = trigger.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      const bounds = dialog.getBoundingClientRect();
      const right = Math.max(
        0,
        Math.min(width - anchor.right, width - bounds.width - 8),
      );
      const bottom = Math.max(
        0,
        Math.min(height - anchor.bottom, height - bounds.height - 8),
      );
      dialog.style.setProperty("--anchor-right", right + "px");
      dialog.style.setProperty("--anchor-bottom", bottom + "px");
    };
    const observer = new ResizeObserver(place);
    observer.observe(trigger);
    observer.observe(dialog);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    dialog.classList.add("anchored");
    place();
    releaseTrigger = () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      dialog.classList.remove("anchored");
      style.setProperty("visibility", visibility, priority);
      if (trigger.isConnected && !destroyed)
        trigger.focus({ preventScroll: true });
    };
  }
  function close() {
    generation++;
    if (wantsList) main.replaceChildren();
    wantsList = false;
    tools.hide();
    dialog.close();
    releaseTrigger?.();
    releaseTrigger = undefined;
  }
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  shadow.querySelector("header button")!.addEventListener("click", close);
  function message(text: string) {
    const p = main.querySelector("[role=alert]");
    if (p) p.textContent = text;
  }
  async function fetchApi(route: string, init?: RequestInit) {
    const headers = new Headers(init?.headers);
    let token = sessionToken;
    if (identity) {
      try {
        token = await identity.getToken();
        const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), c => c.charCodeAt(0))));
        if (claims.sub !== identity.email) throw Error();
      } catch {
        throw Error("Could not confirm your app account. Please retry.");
      }
    }
    if (token) headers.set("Authorization", "Bearer " + token);
    const response = await fetch(api + route, {
      ...init, headers,
      mode: "cors",
      credentials: "omit",
      redirect: "error",
      signal: init?.signal
        ? AbortSignal.any([abort.signal, init.signal])
        : abort.signal,
    });
    if (response.status === 401) {
      if (identity) throw Error("Could not confirm your app account. Please retry.");
      if (sessionToken === token) setSession(null);
    }
    return response;
  }
  function showToolbar() {
    if (!dialog.open || destroyed) return;
    tools.show(!!frozen);
    dialog.close();
    stage = "toolbar";
    dialog.classList.add("bar");
    dialog.show();
    draw();
    (main.querySelector("button:not(:disabled)") as HTMLButtonElement)?.focus({
      preventScroll: true,
    });
  }
  function showReview() {
    tools.hide();
    if (dialog.open) dialog.close();
    dialog.classList.remove("bar");
    stage = "review";
    dialog.showModal();
    draw();
  }
  function renderToolbar() {
    const bar = document.createElement("div");
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "Feedback tools");
    // SquareDashedMousePointer geometry from Lucide (see LICENSE.lucide).
    const actions = [
      [
        "Select element",
        "M12.034 12.681a.498.498 0 0 1 .647-.647l9 3.5a.5.5 0 0 1-.033.943l-3.444 1.068a1 1 0 0 0-.66.66l-1.067 3.443a.5.5 0 0 1-.943.033z M5 3a2 2 0 0 0-2 2 M19 3a2 2 0 0 1 2 2 M5 21a2 2 0 0 1-2-2 M9 3h1 M9 21h2 M14 3h1 M3 9v1 M21 9v2 M3 14v1",
        () => tools.start("Select element"),
      ],
      [
        "Draw",
        "M4 20l4-1 12-12-3-3L5 16z M14 7l3 3",
        () => tools.start("Draw"),
      ],
      ["Comment", "M3 4h18v12H9l-6 5z", () => tools.start("Comment")],
      ["Move drawing", "M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3", () => tools.start("Move drawing")],
      ["Remove annotation", "M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7", () => tools.start("Remove annotation")],
      [
        aiEnabled ? "Send & chat with AI" : "Review feedback",
        "M4 12h15m-6-6 6 6-6 6",
        async () => {
          if (frozen || captureRemoved) {
            showReview();
            return;
          }
          await capture();
        },
      ],
      ["My feedback", "M4 5h16M4 12h16M4 19h16", showList],
      ["Close feedback", "M6 6l12 12m0-12L6 18", close],
    ] as const;
    for (const [label, path, action] of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.title =
        label === "Send & chat with AI"
          ? "Review your feedback and start a chat with Hintstitch AI"
          : label;
      if (label === "Send & chat with AI")
        button.setAttribute("aria-description", button.title);
      button.setAttribute("aria-label", label);
      const isTool =
        label === "Select element" || label === "Draw" || label === "Comment" || label === "Move drawing" || label === "Remove annotation";
      if (isTool)
        button.setAttribute("aria-pressed", String(tools.mode === label));
      button.disabled = busy || (!!frozen && isTool);
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span>`;
      button.onclick = () => {
        if (!busy) void action();
      };
      bar.append(button);
      if (label === "Draw" && tools.mode === "Draw") {
        const color = document.createElement("input");
        color.type = "color";
        color.value = tools.color;
        color.setAttribute("aria-label", "Pen color");
        color.oninput = () => {
          tools.color = color.value;
        };
        bar.append(color);
      }
    }
    bar.onkeydown = (e) => {
      if (e.key === "Escape") {
        close();
        e.preventDefault();
      }
    };
    main.replaceChildren(bar);
  }
  function draw() {
    if (destroyed) return;
    if (stage === "toolbar") {
      renderToolbar();
      return;
    }
    if (stage === "review") {
      main.innerHTML = `<form class="review">
        <div class="review-content"><h2>Send feedback</h2><div class="metadata"></div><section></section>
        <label>General comment<textarea rows=3 maxlength=16384></textarea></label></div>
        <footer><p id="ai-reply-hint">${aiEnabled ? "Your comment, annotations and any screenshot will be shared with the configured AI service for follow-up questions." : "Your feedback will go directly to the team."}</p>
        <p role=alert></p><div class="review-actions"><button data-action=back type=button>Back to tools</button>
        <button type=submit aria-describedby="ai-reply-hint">${frozen ? "Retry submission" : aiEnabled ? "Send feedback" : "Send to team"}</button></div></footer></form>`;
    } else if (stage === "receipt") {
      chat?.render();
      return;
    } else {
      main.innerHTML = `<form>${
        stage === "email"
          ? "<label>Email address<input required type=email autocomplete=email></label>"
          : "<fieldset class=otp><legend>Verification code</legend></fieldset>"
      }
        <p role=alert></p><button type=submit>${stage === "email" ? "Email me a code" : "Verify code"}</button></form>`;
    }
    const form = main.querySelector("form")!;
    const readCode =
      stage === "code"
        ? mountVerificationCode(form.querySelector("fieldset")!)
        : undefined;
    if (stage === "code") {
      const reset = document.createElement("button");
      reset.type = "button";
      reset.className = "another-code";
      reset.textContent = "Use another code";
      reset.onclick = () => {
        stage = "email";
        draw();
      };
      form.append(reset);
    }
    if (stage === "email") form.querySelector("input")!.value = email;
    if (stage === "review") {
      const field = form.querySelector("textarea")!;
      field.value = comment;
      field.readOnly = !!frozen;
      field.oninput = () => {
        comment = field.value;
      };
      field.required = !image && !context?.elements.length && !selectedFiles.length;
      if (supportsFiles || selectedFiles.length) {
        const label = document.createElement("label");
        label.textContent = "Attach files";
        const picker = document.createElement("input");
        picker.type = "file";
        picker.accept = attachmentTypes;
        picker.multiple = true;
        picker.disabled = !!frozen || !supportsFiles;
        picker.onchange = () => {
          const next = [...selectedFiles, ...Array.from(picker.files ?? [])];
          const error = selectionError(next);
          if (!error) selectedFiles = next;
          draw();
          if (error) message(error);
        };
        label.append(picker, attachmentHint);
        field.parentElement!.after(label);
        selectedFiles.forEach((file, i) => {
          const row = document.createElement("div");
          row.textContent = file.name + " (" + file.size + " bytes) ";
          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Remove";
          remove.disabled = !!frozen;
          remove.onclick = () => { selectedFiles.splice(i, 1); draw(); };
          row.append(remove);
          label.append(row);
        });
      }
      const metadata = form.querySelector(".metadata")!;
      metadata.textContent = [
        projectId,
        capturePath,
        context && context.width + " × " + context.height + " px",
      ]
        .filter(Boolean)
        .join(" · ");
      if (context?.elements.length) {
        const list = document.createElement("ol");
        for (const entry of context.elements) {
          const row = document.createElement("li");
          row.textContent = entry.tag + (entry.note ? " · " + entry.note : "");
          list.append(row);
        }
        metadata.append(list);
      }
      if (context?.app) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = "App context";
        const values = document.createElement("pre");
        values.textContent = JSON.stringify(context.app, null, 2);
        details.append(summary, values);
        metadata.append(details);
      }
      if (url) {
        const section = form.querySelector("section")!;
        section.innerHTML =
          '<div class=capture-head><b>Screenshot</b><button type=button data-action=remove>Remove screenshot</button></div><img alt="Screenshot preview" draggable=false>';
        section.querySelector("img")!.src = url;
      }
      form
        .querySelectorAll<HTMLButtonElement>("[data-action]")
        .forEach((button) => {
          button.disabled = !!frozen || busy;
          button.onclick = () => {
            if (button.dataset.action === "back") showToolbar();
            else if (button.dataset.action === "remove") {
              clearImage();

              captureRemoved = true;
              draw();
            } else void capture();
          };
        });
    }
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      form.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        if (stage === "review") {
          if (selectedFiles.length && !supportsFiles)
            throw Error("This server currently cannot accept your selected files.");
          frozen ??= {
            files: selectedFiles.slice(),
            comment,
            path: capturePath || location.pathname,
            image,
            metadata: JSON.stringify(context && !supportsAnnotationGeometry ? {
              ...context,
              elements: context.elements.map(({ tag, note, bounds }) => ({ tag, note, bounds })),
            } : context),
            key,
          };
          const body = new FormData();
          body.set("comment", frozen.comment);
          body.set("path", frozen.path);
          if (buildId) body.set("buildId", buildId);
          if (frozen.metadata) body.set("context", frozen.metadata);
          for (const file of frozen.files) body.append("attachments", file);
          if (frozen.image)
            body.set("screenshot", frozen.image, "viewport.png");
          const response = await fetchApi("/feedback", {
            method: "POST",
            headers: { "Idempotency-Key": frozen.key },
            body,
          });
          if (response.status === 401) {
            stage = "email";
            draw();
            return;
          }
          if (!response.ok) {
            if ([400, 413, 422].includes(response.status)) {
              frozen = undefined;
              throw Error(
                "Check the comment, screenshot and selected files, then try again.",
              );
            }
            throw Error(
              "Submission could not be confirmed. Retry to use the same draft.",
            );
          }
          const accepted = await response.json();
          selectedFiles = [];
          receipt = accepted.feedbackId;
          stage = "receipt";
          clearImage();
          frozen = undefined;
          chat = assistantChat(
            main,
            receipt,
            (turn, body, signal) =>
              fetchApi(
                "/feedback/" + encodeURIComponent(receipt) + "/assistant",
                {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Accept: "application/x-ndjson",
                  },
                  signal,
                  body: JSON.stringify({
                    turn,
                    body,
                    locale: navigator.language,
                  }),
                },
              ),
            (turn, body) =>
              fetchApi(
                "/feedback/" + encodeURIComponent(receipt) + "/handoff",
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ turn, body }),
                },
              ),
            () => {
              stage = "email";
              draw();
            },
            () => {
              chat = undefined;
              receipt = "";
              comment = "";
              captureRemoved = false;
              tools.reset();
              context = undefined;
              key = crypto.randomUUID();
              showToolbar();
            },
            accepted.finalized === true,
          );
          if (!accepted.finalized) {
            // Honor the direct handoff shown in the preview even if the server
            // enabled AI after this visitor opened the widget.
            if (aiEnabled) void chat.request();
            else void chat.finalize();
          }
        } else {
          const input = readCode
            ? readCode()
            : form.querySelector("input")!.value;
          if (stage === "email") email = input;
          const response = await fetchApi(
            stage === "email" ? "/challenges" : "/sessions",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(
                stage === "email"
                  ? { email }
                  : { challengeId: challenge, code: input },
              ),
            },
          );
          if (!response.ok)
            throw Error(
              response.status === 429
                ? "Too many attempts. Try again later."
                : "Check your email address or code and try again.",
            );
          if (stage === "email") {
            challenge = (await response.json()).challengeId;
            stage = "code";
          } else {
            const { accessToken } = await response.json();
            if (typeof accessToken !== "string" || !accessToken)
              throw Error("Verification did not establish a session.");
            setSession(accessToken);
            readCapabilities(response);
            busy = false;
            if (wantsList) showList();
            else if (chat) {
              stage = "receipt";
              void chat.request();
            } else showToolbar();
            return;
          }
        }
        busy = false;
        draw();
      } catch (e) {
        busy = false;
        draw();
        message(e instanceof Error ? e.message : "Request failed. Try again.");
      } finally {
        busy = false;
      }
    };
  }
  async function capture() {
    if (busy || destroyed) return;
    const current = generation;
    const snapshot = tools.snapshot();
    context = snapshot.metadata;
    capturePath = location.pathname;
    tools.hide();
    busy = true;
    draw();
    clearImage();
    const warnings: string[] = [];
    try {
      const app = readAppContext?.();
      if (app !== undefined) {
        const metadata = JSON.stringify({ ...snapshot.metadata, app });
        if (new TextEncoder().encode(metadata).length > 512 * 1024) throw Error();
        const copy = JSON.parse(metadata).app;
        if (!copy || typeof copy !== "object" || Array.isArray(copy)) throw Error();
        context.app = copy;
      }
    } catch {
      warnings.push("App context unavailable. You can still send feedback.");
    }
    try {
      const canvas = await captureViewport();
      snapshot.paint(canvas);
      const blob = await encode(canvas);
      if (destroyed || current !== generation) return;
      if (blob.size > 4 * 1024 * 1024) throw Error();
      image = blob;
      url = URL.createObjectURL(blob);
    } catch {
      warnings.push("Capture unavailable. You can still send a text report.");
    } finally {
      busy = false;
      if (!destroyed && current === generation && dialog.open) {
        showReview();
        message(warnings.join(" "));
      }
    }
  }
  async function open(source?: HTMLElement | Event, list = false) {
    if (destroyed || dialog.open) return;
    wantsList = list;
    const current = generation;
    const trigger = source instanceof Event ? source.currentTarget : source;
    if (trigger instanceof HTMLElement) anchorTo(trigger);
    dialog.classList.remove("bar");
    dialog.showModal();
    if (!list && stage === "receipt" && chat) {
      chat.render();
      return;
    }
    main.textContent = "Checking session…";
    try {
      const response = await fetchApi("/sessions");
      if (current !== generation) return;
      if (!response.ok && response.status !== 401) throw Error();
      if (response.ok) {
        readCapabilities(response);
        if (list) { showList(); return; }
        if (chat) {
          stage = "receipt";
          void chat.request();
          return;
        }
        showToolbar();
        return;
      }
      stage = stage === "code" ? "code" : "email";
      draw();
    } catch {
      main.textContent =
        identity ? "Could not confirm your app account. Close and reopen to retry."
          : "Could not check your session. Close and reopen to retry.";
    }
  }
  function destroy() {
    destroyed = true;
    abort.abort();
    close();
    clearImage();
    host.remove();
  }
  return { open, openFeedbackList: (source?: HTMLElement | Event) => open(source, true), close, destroy };
}
