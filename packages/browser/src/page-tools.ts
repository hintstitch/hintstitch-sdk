// All marks live in the widget's shadow root. The host page is never restyled.
type Mode = "Select element" | "Comment" | "Draw";
type Point = { x: number; y: number };
// For element notes the point is a fraction of the element box. Free pins use page coordinates.
type Mark = {
  target?: Element;
  point: Point;
  note: string;
  pin: HTMLButtonElement;
};
export const annotationBlue = "#4936ca";
function position(mark: Mark) {
  const rect = mark.target?.getBoundingClientRect();
  return rect
    ? {
        x: rect.left + mark.point.x * rect.width,
        y: rect.top + mark.point.y * rect.height,
      }
    : { x: mark.point.x - scrollX, y: mark.point.y - scrollY };
}
type Stroke = { points: Point[]; color: string };

export function pageTools(shadow: ShadowRoot, changed: () => void) {
  const ns = "http://www.w3.org/2000/svg";
  const layer = document.createElementNS(ns, "svg");
  layer.setAttribute("class", "page-marks");
  layer.setAttribute("aria-hidden", "true");
  shadow.prepend(layer);
  const marks: Mark[] = [];
  const strokes: Stroke[] = [];
  let active: Mode | undefined, handlers: AbortController | undefined;
  let hover: Element | undefined, editor: HTMLFormElement | undefined;
  let editing: Mark | undefined, stroke: Stroke | undefined;
  let visible = false;
  let color = annotationBlue;
  let readOnly = false;

  function shape(tag: string, attrs: Record<string, string | number>) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    layer.append(el);
    return el;
  }
  function render() {
    layer.replaceChildren();
    for (const mark of marks) {
      const { x, y } = position(mark);
      mark.pin.hidden =
        !visible || active === "Draw" || mark.target?.isConnected === false;
      mark.pin.disabled = readOnly;
      mark.pin.style.left = x + "px";
      mark.pin.style.top = y + "px";
    }
    if (!visible) return;
    for (const s of strokes) {
      shape("polyline", {
        points: s.points
          .map((p) => p.x - scrollX + "," + (p.y - scrollY))
          .join(" "),
        fill: "none",
        stroke: s.color,
        "stroke-width": 4,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
    }
    for (const target of new Set([
      ...marks.map((m) => m.target),
      ...(hover ? [hover] : []),
    ])) {
      if (!target?.isConnected) continue;
      const r = target.getBoundingClientRect();
      shape("rect", {
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        rx: 5,
        fill: annotationBlue + "08",
        stroke: annotationBlue,
        "stroke-width": 2,
      });
    }
    if (editor && editing) {
      const { x, y } = position(editing);
      const w = editor.offsetWidth,
        h = editor.offsetHeight;
      const left = x + 30 + w <= innerWidth - 4 ? x + 30 : x - w - 8;
      editor.style.left =
        Math.max(4, Math.min(innerWidth - w - 4, left)) + "px";
      const top = left < 4 ? y + 30 : y + 12 - h / 2;
      editor.style.top = Math.max(4, Math.min(innerHeight - h - 4, top)) + "px";
    }
  }
  function stop() {
    handlers?.abort();
    handlers = undefined;
    active = undefined;
    hover = undefined;
    stroke = undefined;
    editor?.remove();
    editor = undefined;
    editing = undefined;
    layer.classList.remove("drawing");
    layer.removeAttribute("aria-label");
    render();
  }
  function edit(mark: Mark) {
    stop();
    editing = mark;
    const form = document.createElement("form");
    form.className = "pin-editor";
    form.innerHTML =
      '<input aria-label="Comment text" placeholder="Add a comment…" maxlength="1024" autocomplete="off"><button type="submit" aria-label="Done" title="Done">✓</button>';
    editor = form;
    shadow.append(form);
    const field = form.querySelector("input")!;
    field.value = mark.note;
    field.oninput = () => {
      mark.note = field.value;
    };
    field.onkeydown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stop();
        mark.pin.focus({ preventScroll: true });
      }
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      stop();
      changed();
      mark.pin.focus({ preventScroll: true });
    };
    render();
    field.focus({ preventScroll: true });
  }
  function start(mode: Mode) {
    const toggle = active === mode;
    stop();
    if (toggle) {
      changed();
      return;
    }
    active = mode;
    handlers = new AbortController();
    const opts = { capture: true, signal: handlers.signal };
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          stop();
          changed();
        }
      },
      opts,
    );
    if (mode === "Draw") {
      layer.classList.add("drawing");
      layer.setAttribute("aria-label", "Draw on screenshot");
      const point = (e: PointerEvent) => ({ x: e.pageX, y: e.pageY });
      layer.addEventListener(
        "pointerdown",
        (e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.preventDefault();
          layer.setPointerCapture(e.pointerId);
          stroke = { color, points: [point(e), point(e)] };
          strokes.push(stroke);
          render();
        },
        opts,
      );
      layer.addEventListener(
        "pointermove",
        (e) => {
          if (stroke && e.isPrimary) {
            stroke.points.push(point(e));
            render();
          }
        },
        opts,
      );
      layer.addEventListener(
        "pointerup",
        () => {
          stroke = undefined;
        },
        opts,
      );
      layer.addEventListener(
        "pointercancel",
        () => {
          stroke = undefined;
        },
        opts,
      );
    } else {
      const eventTarget = (e: Event) =>
        e.composedPath().includes(shadow.host)
          ? undefined
          : e.composedPath().find((n): n is Element => n instanceof Element);
      if (mode === "Select element")
        window.addEventListener(
          "pointermove",
          (e) => {
            const next = eventTarget(e);
            if (hover !== next) {
              hover = next;
              render();
            }
          },
          opts,
        );
      // Suppress host controls that act on press before the selection click.
      for (const type of [
        "pointerdown",
        "mousedown",
        "pointerup",
        "mouseup",
      ] as const) {
        window.addEventListener(
          type,
          (e) => {
            if (e.button === 0 && eventTarget(e)) {
              e.preventDefault();
              e.stopImmediatePropagation();
            }
          },
          opts,
        );
      }
      window.addEventListener(
        "click",
        (e) => {
          const el = eventTarget(e);
          if (!el) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          const target = mode === "Select element" ? el : undefined;
          let mark = target
            ? marks.find((m) => m.target === target)
            : undefined;
          if (!mark && marks.length >= 64) return;
          if (!mark) {
            const rect = target?.getBoundingClientRect();
            const point = rect
              ? {
                  x: (e.clientX - rect.x) / Math.max(1, rect.width),
                  y: (e.clientY - rect.y) / Math.max(1, rect.height),
                }
              : { x: e.pageX, y: e.pageY };
            const pin = document.createElement("button");
            pin.className = "comment-pin";
            pin.type = "button";
            const number = String(marks.length + 1);
            pin.textContent = number;
            pin.setAttribute("aria-label", "Edit comment " + number);
            const added = { target, point, note: "", pin };
            pin.onclick = () => {
              if (!readOnly) {
                edit(added);
                changed();
              }
            };
            marks.push(added);
            shadow.append(pin);
            mark = added;
          }
          edit(mark);
          changed();
        },
        opts,
      );
    }
    render();
    changed();
  }
  function snapshot() {
    const width = innerWidth,
      height = innerHeight,
      x = scrollX,
      y = scrollY;
    const pins = marks.map(position);
    const elements = marks.map((mark, i) => {
      const rect = mark.target?.getBoundingClientRect();
      return {
        tag: mark.target?.localName.slice(0, 64) ?? "Page note",
        note: mark.note,
        bounds: (rect
          ? [rect.left, rect.top, rect.width, rect.height]
          : [pins[i].x, pins[i].y, 0, 0]
        ).map(Math.round),
      };
    });
    const paths = strokes.map((s) => ({ ...s, points: s.points.slice() }));
    return {
      metadata: { width, height, elements },
      paint(canvas: HTMLCanvasElement) {
        const ctx = canvas.getContext("2d")!;
        ctx.save();
        ctx.scale(canvas.width / width, canvas.height / height);
        for (const s of paths) {
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          for (const [i, p] of s.points.entries()) {
            if (i === 0) ctx.moveTo(p.x - x, p.y - y);
            else ctx.lineTo(p.x - x, p.y - y);
          }
          ctx.stroke();
        }
        elements.forEach(({ bounds: [left, top, w, h] }, i) => {
          if (w || h) {
            ctx.strokeStyle = annotationBlue;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(left, top, w, h, 5);
            ctx.stroke();
          }
          const { x, y } = pins[i];
          ctx.fillStyle = annotationBlue;
          ctx.beginPath();
          ctx.roundRect(x, y, 24, 24, [12, 12, 12, 3]);
          ctx.fill();
          ctx.fillStyle = "white";
          ctx.textAlign = "center";
          ctx.font = "12px system-ui";
          ctx.fillText(String(i + 1), x + 12, y + 16);
        });
        ctx.restore();
      },
    };
  }
  return {
    start,
    snapshot,
    get mode() {
      return active;
    },
    get color() {
      return color;
    },
    set color(v: string) {
      color = v;
    },
    show(locked = false) {
      readOnly = locked;
      visible = true;
      window.addEventListener("scroll", render, true);
      window.addEventListener("resize", render);
      render();
    },
    hide() {
      visible = false;
      stop();
      window.removeEventListener("scroll", render, true);
      window.removeEventListener("resize", render);
    },
    reset() {
      for (const mark of marks) mark.pin.remove();
      marks.length = 0;
      strokes.length = 0;
      stop();
    },
  };
}
