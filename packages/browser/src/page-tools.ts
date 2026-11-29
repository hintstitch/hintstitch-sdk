// All marks live in the widget's shadow root. The host page is never restyled.
type Mode = "Select element" | "Comment" | "Draw";
type Point = { x: number; y: number };
type Mark = { target: Element; note: string };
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
  let color = "#ef651b";

  function shape(tag: string, attrs: Record<string, string | number>) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    layer.append(el);
    return el;
  }
  function render() {
    layer.replaceChildren();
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
      if (!target.isConnected) continue;
      const r = target.getBoundingClientRect();
      shape("rect", {
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        fill: target === hover ? "#f4692115" : "none",
        stroke: "#f46921",
        "stroke-width": 2,
      });
      const index = marks.findIndex((m) => m.target === target);
      if (index >= 0) {
        shape("circle", { cx: r.x + 10, cy: r.y + 10, r: 10, fill: "#483e72" });
        shape("text", {
          x: r.x + 10,
          y: r.y + 14,
          "text-anchor": "middle",
          fill: "white",
          "font-size": 12,
        }).textContent = String(index + 1);
      }
    }
    if (editor && editing) {
      const r = editing.target.getBoundingClientRect();
      editor.style.left =
        Math.max(4, Math.min(innerWidth - editor.offsetWidth - 4, r.left)) +
        "px";
      editor.style.top =
        Math.max(
          4,
          Math.min(innerHeight - editor.offsetHeight - 4, r.bottom + 4),
        ) + "px";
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
    editing = mark;
    const form = document.createElement("form");
    form.className = "pin-editor";
    form.innerHTML =
      '<label>Element comment<textarea rows="2" maxlength="1024"></textarea></label><button type="submit">Done</button>';
    editor = form;
    shadow.append(form);
    const field = form.querySelector("textarea")!;
    field.value = mark.note;
    field.oninput = () => {
      mark.note = field.value;
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      stop();
      changed();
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
      const target = (e: Event) =>
        e.composedPath().includes(shadow.host)
          ? undefined
          : e.composedPath().find((n): n is Element => n instanceof Element);
      window.addEventListener(
        "pointermove",
        (e) => {
          const next = target(e);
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
            if (e.button === 0 && target(e)) {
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
          const el = target(e);
          if (!el) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          let mark = marks.find((m) => m.target === el);
          if (!mark && marks.length >= 64) return;
          stop();
          if (!mark) {
            mark = { target: el, note: "" };
            marks.push(mark);
          }
          if (mode === "Comment") edit(mark);
          render();
          changed();
        },
        opts,
      );
    }
    changed();
  }
  function snapshot() {
    const width = innerWidth,
      height = innerHeight,
      x = scrollX,
      y = scrollY;
    const elements = marks.map(({ target, note }) => {
      const { left, top, width, height } = target.getBoundingClientRect();
      return {
        tag: target.localName.slice(0, 64),
        note,
        bounds: [left, top, width, height].map(Math.round),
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
          ctx.strokeStyle = "#f46921";
          ctx.lineWidth = 3;
          ctx.strokeRect(left, top, w, h);
          ctx.fillStyle = "#483e72";
          ctx.beginPath();
          ctx.arc(left + 10, top + 10, 10, 0, 2 * Math.PI);
          ctx.fill();
          ctx.fillStyle = "white";
          ctx.textAlign = "center";
          ctx.font = "12px system-ui";
          ctx.fillText(String(i + 1), left + 10, top + 14);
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
    show() {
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
      marks.length = 0;
      strokes.length = 0;
      stop();
    },
  };
}
