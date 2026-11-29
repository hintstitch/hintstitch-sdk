import { widgetStyles } from "./styles.js";
import { mountVerificationCode } from "./verification-code.js";
import { captureViewport, encode } from "./capture.js";

export type Options = { projectId: string; endpoint?: string };
type Stage = "email" | "code" | "toolbar" | "review" | "receipt";
type Draft = { comment: string; path: string; image?: Blob; key: string };
export function createFeedback({
  projectId,
  endpoint = "/feedback/v1",
}: Options) {
  const base = new URL(endpoint, location.href);
  if (base.origin !== location.origin)
    throw new Error("Use a same-origin feedback endpoint.");
  const api =
    base.pathname.replace(/\/$/, "") +
    "/projects/" +
    encodeURIComponent(projectId);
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
  let canvas: HTMLCanvasElement | undefined,
    selecting: AbortController | undefined;
  let selected: Element | undefined;
  let capturePath = "";
  let drawing = false;
  let captureRemoved = false;
  let generation = 0;
  function leaveDrawing() {
    if (canvas?.classList.contains("viewport-ink")) {
      canvas.remove();
      canvas.classList.remove("viewport-ink");
    }
    drawing = false;
  }
  type Tool = "Pen" | "Box" | "Arrow";
  let tool: Tool = "Pen";
  let ink = "#ef651b";
  let previous: ImageData | undefined;
  function clearImage() {
    if (url) URL.revokeObjectURL(url);
    url = "";
    image = undefined;
    canvas = undefined;
    capturePath = "";
    previous = undefined;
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
    leaveDrawing();
    selecting?.abort();
    selecting = undefined;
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
  const fetchApi = (route: string, init?: RequestInit) =>
    fetch(api + route, {
      ...init,
      credentials: "same-origin",
      signal: abort.signal,
    });
  function showToolbar() {
    if (!dialog.open || destroyed) return;
    selecting?.abort();
    selecting = undefined;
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
    leaveDrawing();
    selecting?.abort();
    selecting = undefined;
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
        pick,
      ],
      [
        "Draw",
        "M4 20l4-1 12-12-3-3L5 16z M14 7l3 3",
        async () => {
          if (drawing) {
            leaveDrawing();
            draw();
            return;
          }
          selecting?.abort();
          selecting = undefined;
          if (!canvas && !(await capture())) return;
          if (!canvas || !dialog.open || stage !== "toolbar") return;
          drawing = true;
          tool = "Pen";
          canvas.classList.add("viewport-ink");
          canvas.setAttribute("aria-label", "Draw on screenshot");
          shadow.insertBefore(canvas, dialog);
          annotate(canvas);
          draw();
        },
      ],
      [
        "Comment",
        "M3 4h18v12H9l-6 5z",
        async () => {
          if (!image && !captureRemoved && !frozen && !(await capture()))
            return;
          if (dialog.open) showReview();
        },
      ],
      ["Close feedback", "M6 6l12 12m0-12L6 18", close],
    ] as const;
    for (const [label, path, action] of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.title = label;
      button.setAttribute("aria-label", label);
      if (label === "Select element")
        button.setAttribute("aria-pressed", String(!!selecting));
      if (label === "Draw")
        button.setAttribute("aria-pressed", String(drawing));
      button.disabled =
        busy || (!!frozen && (label === "Draw" || label === "Select element"));
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span>`;
      button.onclick = () => {
        if (!busy) void action();
      };
      bar.append(button);
      if (label === "Draw" && drawing) {
        const color = document.createElement("input");
        color.type = "color";
        color.value = ink;
        color.setAttribute("aria-label", "Pen color");
        color.oninput = () => {
          ink = color.value;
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
    const verifying = stage === "email" || stage === "code";
    main.innerHTML =
      stage === "receipt"
        ? "<h2>Feedback received</h2><p>Your private report link is on its way by email.</p><small></small>"
        : `<form>${
            verifying
              ? stage === "email"
                ? "<label>Email address<input required type=email autocomplete=email></label>"
                : "<fieldset class=otp><legend>Verification code</legend></fieldset>"
              : '<h2>Review feedback</h2><section></section><div class="tools"><button data-action=back type=button>Back to tools</button></div><label>Comment<textarea required rows=3 maxlength=16384></textarea></label>'
          }
      <p role=alert></p><button type=submit>${stage === "email" ? "Email me a code" : stage === "code" ? "Verify code" : frozen ? "Retry submission" : "Send feedback"}</button></form>`;
    if (stage === "receipt") {
      main.querySelector("small")!.textContent = "Receipt " + receipt;
      return;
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
      if (url) {
        const section = form.querySelector("section")!;
        section.innerHTML =
          '<div class=capture-head><b>Screenshot</b><button type=button data-action=remove>Remove screenshot</button></div><img alt="Screenshot preview" draggable=false><p class=mark>Annotate the preview</p>';
        const img = section.querySelector("img")!;
        img.src = url;
        if (!frozen && canvas) {
          const tools = document.createElement("div");
          tools.className = "tools";
          tools.setAttribute("aria-label", "Annotation tools");
          for (const name of ["Pen", "Box", "Arrow"] as const) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = name;
            button.setAttribute("aria-pressed", String(name === tool));
            button.onclick = () => {
              tool = name;
              draw();
            };
            tools.append(button);
          }
          const color = document.createElement("input");
          color.className = "ink";
          color.type = "color";
          color.value = ink;
          color.setAttribute("aria-label", "Annotation color");
          color.oninput = () => {
            ink = color.value;
          };
          tools.append(color);
          const undo = document.createElement("button");
          undo.type = "button";
          undo.textContent = "Undo";
          undo.disabled = !previous || busy;
          undo.onclick = async () => {
            if (!previous || !canvas || busy) return;
            busy = true;
            canvas.getContext("2d")!.putImageData(previous, 0, 0);
            previous = undefined;
            await updatePreview(canvas);
          };
          tools.append(undo);
          section.append(tools);
          annotate(img);
        }
      }
      form
        .querySelectorAll<HTMLButtonElement>("[data-action]")
        .forEach((button) => {
          button.disabled = !!frozen || busy;
          button.onclick = () => {
            if (button.dataset.action === "back") showToolbar();
            else if (button.dataset.action === "remove") {
              clearImage();
              selected = undefined;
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
          frozen ??= {
            comment,
            path: capturePath || location.pathname,
            image,
            key,
          };
          const body = new FormData();
          body.set("comment", frozen.comment);
          body.set("path", frozen.path);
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
                "Check the comment or remove the screenshot and try again.",
              );
            }
            throw Error(
              "Submission could not be confirmed. Retry to use the same draft.",
            );
          }
          receipt = (await response.json()).feedbackId;
          stage = "receipt";
          clearImage();
          frozen = undefined;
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
            busy = false;
            showToolbar();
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
  function pick() {
    leaveDrawing();
    if (selecting) {
      selecting.abort();
      selecting = undefined;
      draw();
      return;
    }
    selecting = new AbortController();
    const signal = selecting.signal;
    draw();
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          selecting?.abort();
          selecting = undefined;
          draw();
        }
      },
      { signal, capture: true },
    );
    document.addEventListener(
      "click",
      (e) => {
        if (e.composedPath().includes(host) || !(e.target instanceof Element))
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
        selected = e.target;
        showReview();
        void capture();
      },
      { signal, capture: true },
    );
  }
  async function capture() {
    if (busy || destroyed) return false;
    const current = generation;
    busy = true;
    draw();
    try {
      const path = location.pathname;
      const next = await captureViewport(selected?.getBoundingClientRect());
      const blob = await encode(next);
      if (destroyed || current !== generation) {
        busy = false;
        draw();
        return false;
      }
      if (blob.size > 4 * 1024 * 1024) throw Error();
      clearImage();
      capturePath = path;
      captureRemoved = false;
      canvas = next;
      image = blob;
      url = URL.createObjectURL(blob);
      busy = false;
      draw();
      return true;
    } catch {
      busy = false;
      if (destroyed || current !== generation || !dialog.open) return false;
      if (stage === "toolbar") showReview();
      else draw();
      message("Capture unavailable. You can still send a text report.");
      return false;
    }
  }
  async function updatePreview(source: HTMLCanvasElement) {
    try {
      const blob = await encode(source);
      if (destroyed) return;
      if (blob.size > 4 * 1024 * 1024) throw Error();
      URL.revokeObjectURL(url);
      image = blob;
      url = URL.createObjectURL(blob);
      busy = false;
      draw();
    } catch {
      leaveDrawing();
      if (stage === "toolbar" && dialog.open) showReview();
      clearImage();
      busy = false;
      draw();
      message("Could not save the annotation. Capture again or send text.");
    }
  }
  function annotate(img: HTMLImageElement | HTMLCanvasElement) {
    img.onpointerdown = (event) => {
      if (busy || !canvas || frozen) return;
      busy = true;
      if (drawing) draw();
      const surface = canvas,
        ctx = surface.getContext("2d")!;
      previous = ctx.getImageData(0, 0, surface.width, surface.height);
      const bounds = img.getBoundingClientRect();
      const point = (e: PointerEvent) => ({
        x: ((e.clientX - bounds.left) * surface.width) / bounds.width,
        y: ((e.clientY - bounds.top) * surface.height) / bounds.height,
      });
      const start = point(event);
      if (img !== surface) img.replaceWith(surface);
      surface.setPointerCapture(event.pointerId);
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(3, surface.width / 250);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      const paint = (e: PointerEvent) => {
        const end = point(e);
        if (tool === "Pen") {
          ctx.lineTo(end.x, end.y);
          ctx.stroke();
          return;
        }
        ctx.putImageData(previous!, 0, 0);
        if (tool === "Box") {
          ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
          return;
        }
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        for (const delta of [-0.55, 0.55]) {
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(
            end.x - 14 * Math.cos(angle + delta),
            end.y - 14 * Math.sin(angle + delta),
          );
        }
        ctx.stroke();
      };
      surface.onpointermove = paint;
      surface.onpointerup = surface.onpointercancel = async (e) => {
        paint(e);
        surface.onpointermove = null;
        surface.onpointerup = null;
        surface.onpointercancel = null;
        await updatePreview(surface);
      };
    };
  }
  async function open(source?: HTMLElement | Event) {
    if (destroyed || dialog.open) return;
    if (stage === "receipt") {
      comment = "";
      captureRemoved = false;
      selected = undefined;
      key = crypto.randomUUID();
      stage = "email";
    }
    const trigger = source instanceof Event ? source.currentTarget : source;
    if (trigger instanceof HTMLElement) anchorTo(trigger);
    dialog.classList.remove("bar");
    dialog.showModal();
    main.textContent = "Checking session…";
    try {
      const response = await fetchApi("/sessions");
      if (!response.ok && response.status !== 401) throw Error();
      if (response.ok) {
        showToolbar();
        return;
      }
      stage = stage === "code" ? "code" : "email";
      draw();
    } catch {
      main.textContent =
        "Could not check your session. Close and reopen to retry.";
    }
  }
  function destroy() {
    destroyed = true;
    abort.abort();
    close();
    clearImage();
    host.remove();
  }
  return { open, close, destroy };
}
