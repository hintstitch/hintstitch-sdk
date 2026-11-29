import { mountVerificationCode } from "./verification-code.js";
import { captureViewport, encode } from "./capture.js";

export type Options = { projectId: string; endpoint?: string };
type Stage = "email" | "code" | "review" | "receipt";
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
  shadow.innerHTML = `<style>
  :host{all:initial}dialog{box-sizing:border-box;position:fixed;margin:auto 20px 20px auto;width:min(420px,calc(100vw - 32px));max-height:90dvh;padding:0;border:1px solid #dcdce8;border-radius:16px;box-shadow:0 18px 60px #15132e38;color:#19182b;font:15px/1.5 system-ui;background:white}dialog::backdrop{background:#17152d33}dialog[open]{display:flex;flex-direction:column;overflow:hidden}main{overflow:auto;min-height:0}header{flex:none;position:sticky;top:0;z-index:1;background:white;padding:12px 16px;border-bottom:1px solid #e3e3eb;display:flex;justify-content:space-between;align-items:center}strong{font-size:18px}main{padding:12px 16px}h2{font-size:16px;margin:0 0 10px}section:empty{display:none}section{border:1px solid #dddde6;border-radius:9px;padding:8px;background:#f6f6fa;margin-bottom:8px}.capture-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:7px;font-size:12px}.capture-head button,.tools button{font-size:12px}.capture-head button{padding:3px 7px}.mark{color:#4936ca;font-size:12px}label{display:grid;gap:5px;font-weight:600;margin:12px 0}input,textarea{font:inherit;padding:9px;border:1px solid #cacbd8;border-radius:7px;resize:vertical}button{font:inherit;font-weight:550;color:inherit;background:white;border:1px solid #d8d8e0;border-radius:7px;padding:6px 12px;cursor:pointer}button:disabled{opacity:.5}button[type=submit]{background:#4935cd;color:white;width:100%;margin-top:10px}button[aria-pressed=true]{color:#4936ca;border-color:#8275df;background:#f3f1ff}.ink{width:28px;height:28px;padding:2px}.tools{align-items:center;margin:5px 0}p:empty{display:none}p[role=alert]{color:#922b32}img,canvas{width:auto;height:auto;max-width:100%;max-height:27dvh;display:block;margin:auto;touch-action:none;border:1px solid #d8d8e0;border-radius:8px;cursor:crosshair}.tools{display:flex;gap:6px;flex-wrap:wrap}.muted{color:#58596b;font-size:13px}
  .otp{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;min-width:0;border:0;padding:0;margin:12px 0}
  .otp legend{padding:0;margin-bottom:6px;font-weight:600}
  .otp input{box-sizing:border-box;width:100%;min-width:0;height:44px;text-align:center;padding:0;font:600 20px/1 system-ui;font-variant-numeric:tabular-nums}
  .another-code{display:block;margin:8px auto 0;border:0;background:transparent;color:#4935cd}
  .another-code:hover{text-decoration:underline}.another-code:focus-visible,.otp input:focus-visible{outline:2px solid #6251d7;outline-offset:2px}
  </style>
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
  function close() {
    selecting?.abort();
    dialog.close();
  }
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
  function draw() {
    if (destroyed) return;
    const verifying = stage === "email" || stage === "code";
    main.innerHTML =
      stage === "receipt"
        ? "<h2>Feedback received</h2><p>Your private report link is on its way by email.</p><small></small>"
        : `<form>${
            verifying
              ? stage === "email"
                ? "<label>Email address<input required type=email autocomplete=email></label>"
                : "<fieldset class=otp><legend>Verification code</legend></fieldset>"
              : '<h2>Review feedback</h2><section></section><div class="tools"><button data-action=capture type=button>Capture viewport</button><button data-action=select type=button>Select element</button></div><label>Comment<textarea required rows=3 maxlength=16384></textarea></label>'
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
            if (button.dataset.action === "select") pick();
            else if (button.dataset.action === "remove") {
              clearImage();
              selected = undefined;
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
          } else stage = "review";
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
    close();
    selecting = new AbortController();
    const cancel = () => {
      selecting?.abort();
      if (!destroyed && !dialog.open) dialog.showModal();
    };
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") cancel();
      },
      { signal: selecting.signal },
    );
    document.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.target instanceof Element) selected = e.target;
        cancel();
        void capture();
      },
      { once: true, capture: true, signal: selecting.signal },
    );
  }
  async function capture() {
    if (busy || destroyed) return;
    busy = true;
    draw();
    try {
      const path = location.pathname;
      const next = await captureViewport(selected?.getBoundingClientRect());
      const blob = await encode(next);
      if (destroyed) return;
      if (blob.size > 4 * 1024 * 1024) throw Error();
      clearImage();
      capturePath = path;
      canvas = next;
      image = blob;
      url = URL.createObjectURL(blob);
      busy = false;
      draw();
    } catch {
      busy = false;
      draw();
      message("Capture unavailable. You can still send a text report.");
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
      // Keep the last confirmed preview and upload together if encoding fails.
      clearImage();
      busy = false;
      draw();
      message("Could not save the annotation. Capture again or send text.");
    }
  }
  function annotate(img: HTMLImageElement) {
    img.onpointerdown = (event) => {
      if (busy || !canvas || frozen) return;
      busy = true;
      const surface = canvas,
        ctx = surface.getContext("2d")!;
      previous = ctx.getImageData(0, 0, surface.width, surface.height);
      const bounds = img.getBoundingClientRect();
      const point = (e: PointerEvent) => ({
        x: ((e.clientX - bounds.left) * surface.width) / bounds.width,
        y: ((e.clientY - bounds.top) * surface.height) / bounds.height,
      });
      const start = point(event);
      img.replaceWith(surface);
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
  async function open() {
    if (destroyed || dialog.open) return;
    if (stage === "receipt") {
      comment = "";
      selected = undefined;
      key = crypto.randomUUID();
      stage = "email";
    }
    dialog.showModal();
    main.textContent = "Checking session…";
    try {
      const response = await fetchApi("/sessions");
      if (!response.ok && response.status !== 401) throw Error();
      stage = response.ok ? "review" : stage === "code" ? "code" : "email";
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
