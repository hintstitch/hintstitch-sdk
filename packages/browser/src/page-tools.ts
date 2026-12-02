// All marks live in the widget's shadow root. The host page is never restyled.
type Mode = "Select element" | "Comment" | "Draw" | "Move drawing" | "Remove annotation";
type Point = { x: number; y: number };
// For element notes the point is a fraction of the element box. Free pins use page coordinates.
type Mark = {
  target?: Element;
  stroke?: Stroke;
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

function closestPoint(points: Point[], x: number, y: number): Point {
  let nearest = points[0];
  let distance = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? Math.max(0, Math.min(1,
      ((x - a.x) * dx + (y - a.y) * dy) / lengthSquared)) : 0;
    const px = a.x + t * dx, py = a.y + t * dy;
    const squared = (px - x) ** 2 + (py - y) ** 2;
    if (squared < distance) {
      nearest = { x: px, y: py };
      distance = squared;
    }
  }
  return nearest;
}

function toolCursor(mode: Mode) {
  const [badge, fallback] = {
    "Select element": ["M17 15h5v7h-7v-4", "crosshair"],
    "Draw": ["M13 22l1-4 6-6 3 3-6 6z", "crosshair"],
    "Comment": ["M14 14h8v6h-4l-3 3v-3h-1z", "crosshair"],
    "Move drawing": ["M14 18h8m-3-3 3 3-3 3", "move"],
    "Remove annotation": ["M15 15l7 7m0-7-7 7", "pointer"],
  }[mode];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#302c44" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2l6 16 2-6 6-2z ${badge}"/></svg>`;
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '") 3 2, ' + fallback;
}

export function pageTools(shadow: ShadowRoot, changed: () => void) {
  const ns = "http://www.w3.org/2000/svg";
  const layer = document.createElementNS(ns, "svg");
  layer.setAttribute("class", "page-marks");
  layer.setAttribute("aria-hidden", "true");
  shadow.prepend(layer);
  const marks: Mark[] = [];
  let active: Mode | undefined, handlers: AbortController | undefined;
  let hover: Element | undefined, editor: HTMLFormElement | undefined;
  let editing: Mark | undefined, stroke: Stroke | undefined;
  let visible = false;
  let color = annotationBlue;
  let readOnly = false;

  const preview = document.createElement("span");
  preview.className = "comment-pin drawing-pin pin-preview";
  preview.setAttribute("aria-hidden", "true");
  let highlighted: Element | undefined;
  function clearPreview() {
    highlighted?.classList.remove("stroke-preview");
    highlighted = undefined;
    preview.remove();
  }
  function shape(tag: string, attrs: Record<string, string | number>) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    layer.append(el);
    return el;
  }
  function addMark(point: Point, target?: Element, stroke?: Stroke) {
    const pin = document.createElement("button");
    pin.className = stroke ? "comment-pin drawing-pin" : "comment-pin";
    pin.type = "button";
    const added: Mark = { target, point, stroke, note: "", pin };
    pin.onclick = () => {
      if (readOnly) return;
      if (active === "Remove annotation") removeMark(added);
      else {
        edit(added);
        changed();
      }
    };
    marks.push(added);
    shadow.append(pin);
    return added;
  }
  function removeMark(mark: Mark) {
    marks.splice(marks.indexOf(mark), 1);
    mark.pin.remove();
    render();
    changed();
  }
  function moveDrawing(event: PointerEvent, mark: Mark, drawing: Stroke) {
    if (!event.isPrimary || event.button !== 0 || !handlers || layer.hasPointerCapture(event.pointerId)) return;
    event.preventDefault();
    const points = drawing.points;
    const pin = mark.point;
    const drag = new AbortController();
    const modeSignal = handlers.signal;
    const id = event.pointerId;
    layer.setPointerCapture(id);
    function finish() {
      drag.abort();
      modeSignal.removeEventListener("abort", cancel);
      if (layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
    }
    function cancel() {
      finish();
      drawing.points = points;
      mark.point = pin;
      render();
    }
    function translate(e: PointerEvent) {
      const dx = e.pageX - event.pageX, dy = e.pageY - event.pageY;
      drawing.points = points.map(p => ({ x: p.x + dx, y: p.y + dy }));
      mark.point = { x: pin.x + dx, y: pin.y + dy };
      render();
    }
    const opts = { signal: drag.signal };
    modeSignal.addEventListener("abort", cancel, { once: true });
    layer.addEventListener("pointermove", e => {
      if (e.pointerId === id) translate(e);
    }, opts);
    layer.addEventListener("pointerup", e => {
      if (e.pointerId !== id) return;
      translate(e);
      finish();
      changed();
    }, opts);
    for (const type of ["pointercancel", "lostpointercapture"] as const)
      layer.addEventListener(type, e => { if (e.pointerId === id) cancel(); }, opts);
  }
  function render() {
    clearPreview();
    layer.replaceChildren();
    for (const [i, mark] of marks.entries()) {
      const { x, y } = position(mark);
      mark.pin.hidden =
        !visible || active === "Draw" || mark.target?.isConnected === false;
      mark.pin.textContent = String(i + 1);
      const action = active === "Remove annotation" ? "Remove" : "Edit";
      mark.pin.setAttribute("aria-label", action + " comment " + (i + 1));
      const note = editing === mark ? "" : mark.note.trim();
      mark.pin.dataset.note = note;
      mark.pin.classList.toggle("note-left", x > innerWidth / 2);
      if (note) mark.pin.setAttribute("aria-label", action + " comment " + (i + 1) + ": " + note);
      mark.pin.disabled = readOnly;
      mark.pin.classList.toggle("tip-at-top", !!mark.stroke && y < 24);
      mark.pin.style.left = x + "px";
      mark.pin.style.top = y + "px";
    }
    if (!visible) return;
    for (const mark of marks) {
      const s = mark.stroke;
      if (!s) continue;
      const line = shape("polyline", {
        points: s.points
          .map((p) => p.x - scrollX + "," + (p.y - scrollY))
          .join(" "),
        fill: "none",
        stroke: s.color,
        "stroke-width": 4,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      if (active === "Move drawing") {
        line.addEventListener("pointerdown", e => moveDrawing(e as PointerEvent, mark, s));
      } else if (active === "Remove annotation") {
        line.addEventListener("click", () => {
          removeMark(mark);
        });
      } else if (active === "Comment") {
        line.setAttribute("pointer-events", "stroke");
        const showPreview = (event: Event) => {
          const e = event as PointerEvent;
          if (!e.isPrimary) return;
          if (e.pointerType === "touch" && shadow.elementFromPoint(e.clientX, e.clientY) !== line) {
            clearPreview();
            return;
          }
          const point = closestPoint(s.points, e.pageX, e.pageY);
          if (highlighted !== line) {
            clearPreview();
            highlighted = line;
            line.classList.add("stroke-preview");
            preview.textContent = mark.pin.textContent;
            shadow.append(preview);
          }
          preview.classList.toggle("tip-at-top", point.y - scrollY < 24);
          preview.style.left = point.x - scrollX + "px";
          preview.style.top = point.y - scrollY + "px";
        };
        line.addEventListener("pointermove", showPreview);
        line.addEventListener("pointerdown", showPreview);
        line.addEventListener("pointerleave", clearPreview);
        line.addEventListener("pointercancel", clearPreview);
        line.addEventListener("click", (event) => {
          const e = event as PointerEvent;
          if (e.pointerType === "touch" && shadow.elementFromPoint(e.clientX, e.clientY) !== line) return;
          mark.point = closestPoint(s.points, e.pageX, e.pageY);
          edit(mark);
          changed();
        });
      }
    }
    for (const target of new Set([
      ...marks.map((m) => m.target),
      ...(hover ? [hover] : []),
    ])) {
      if (!target?.isConnected) continue;
      const r = target.getBoundingClientRect();
      const box = shape("rect", {
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        rx: 5,
        fill: annotationBlue + "08",
        stroke: annotationBlue,
        "stroke-width": 2,
      });
      if (active === "Remove annotation") {
        const mark = marks.find((item) => item.target === target);
        if (mark) box.addEventListener("click", () => removeMark(mark));
      }
    }
    if (editor && editing) {
      const { x, y } = position(editing);
      const w = editor.offsetWidth,
        h = editor.offsetHeight;
      const left = x + 30 + w <= innerWidth - 4 ? x + 30 : x - w - 8;
      editor.style.left =
        Math.max(4, Math.min(innerWidth - w - 4, left)) + "px";
      const pinTop = editing.stroke && y >= 24 ? y - 24 : y;
      const top = left < 4 ? pinTop + 30 : pinTop + 12 - h / 2;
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
    layer.style.removeProperty("cursor");
    layer.classList.remove("drawing", "removing", "moving");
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
    const cursor = toolCursor(mode);
    layer.style.cursor = cursor;
    if (mode !== "Draw") {
      const cursorStyle = document.createElement("style");
      cursorStyle.textContent = ":root, :root :not([data-hintstitch-widget]) { cursor: " + cursor + " !important; }";
      document.head.append(cursorStyle);
      const pinStyle = document.createElement("style");
      if (mode === "Remove annotation") {
        pinStyle.textContent = ".comment-pin { cursor: " + cursor + "; }";
        shadow.append(pinStyle);
      }
      handlers.signal.addEventListener("abort", () => {
        pinStyle.remove();
        cursorStyle.remove();
      }, { once: true });
    }
    if (mode === "Move drawing") {
      layer.classList.add("moving");
    } else if (mode === "Remove annotation") {
      layer.classList.add("removing");
    } else if (mode === "Draw") {
      layer.classList.add("drawing");
      layer.setAttribute("aria-label", "Draw on screenshot");
      const point = (e: PointerEvent) => ({ x: e.pageX, y: e.pageY });
      layer.addEventListener(
        "pointerdown",
        (e) => {
          if (!e.isPrimary || e.button !== 0 || marks.length >= 64) return;
          e.preventDefault();
          layer.setPointerCapture(e.pointerId);
          stroke = { color, points: [point(e), point(e)] };
          addMark(stroke.points[0], undefined, stroke);
          render();
        },
        opts,
      );
      layer.addEventListener(
        "pointermove",
        (e) => {
          if (stroke && e.isPrimary) {
            // Bound capture size while retaining the entire shape of long strokes.
            if (stroke.points.length >= 256)
              stroke.points = stroke.points.filter((_, i) => i % 2 === 0);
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
            mark = addMark(point, target);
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
        tag: mark.target?.localName.slice(0, 64) ?? (mark.stroke ? "Drawing" : "Page note"),
        note: mark.note,
        pin: [Math.round(pins[i].x), Math.round(pins[i].y)],
        ...(mark.stroke && { drawing: {
          color: mark.stroke.color,
          points: mark.stroke.points.map(p => [Math.round(p.x - x), Math.round(p.y - y)]),
        } }),
        bounds: (rect
          ? [rect.left, rect.top, rect.width, rect.height]
          : [pins[i].x, pins[i].y, 0, 0]
        ).map(Math.round),
      };
    });

    return {
      metadata: { width, height, elements },
      paint(canvas: HTMLCanvasElement) {
        const ctx = canvas.getContext("2d")!;
        ctx.save();
        ctx.scale(canvas.width / width, canvas.height / height);
        for (const { drawing: s } of elements) {
          if (!s) continue;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          for (const [i, p] of s.points.entries()) {
            if (i === 0) ctx.moveTo(p[0], p[1]);
            else ctx.lineTo(p[0], p[1]);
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
          const drawing = !!elements[i].drawing;
          const pinTop = drawing && y >= 24 ? y - 24 : y;
          ctx.fillStyle = annotationBlue;
          ctx.beginPath();
          ctx.roundRect(x, pinTop, 24, 24, drawing && y < 24 ? [0, 12, 12, 12] : [12, 12, 12, drawing ? 0 : 3]);
          ctx.fill();
          ctx.fillStyle = "white";
          ctx.textAlign = "center";
          ctx.font = "12px system-ui";
          ctx.fillText(String(i + 1), x + 12, pinTop + 16);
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
      stop();
    },
  };
}
