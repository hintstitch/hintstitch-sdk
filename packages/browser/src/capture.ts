import html2canvas from "html2canvas";

const sensitive =
  "input,textarea,select,[contenteditable]:not([contenteditable=false]),iframe,canvas,video,object,embed,[data-hintstitch-private]";

const ignored = "[data-hintstitch-widget],[data-hintstitch-ignore]";

function hasPrivateSlot(element: Element): boolean {
  // html2canvas flattens slots before applying its element filter.
  return !!element.shadowRoot?.querySelector(`slot:is(${sensitive},${ignored})`);
}

export async function captureViewport(): Promise<HTMLCanvasElement> {
  const width = innerWidth,
    height = innerHeight;
  const scale = Math.min(1, Math.sqrt(4_000_000 / (width * height)));
  if (document.body.closest(`${sensitive},${ignored}`) || hasPrivateSlot(document.body) || hasPrivateSlot(document.documentElement)) {
    const masked = document.createElement("canvas");
    masked.width = Math.floor(width * scale);
    masked.height = Math.floor(height * scale);
    const ctx = masked.getContext("2d")!;
    ctx.fillStyle = "#34394a";
    ctx.fillRect(0, 0, masked.width, masked.height);
    return masked;
  }
  const canvas = await html2canvas(document.body, {
    width,
    height,
    x: scrollX,
    y: scrollY,
    scrollX,
    scrollY,
    windowWidth: width,
    windowHeight: height,
    scale,
    logging: false,
    backgroundColor: "#ffffff",
    allowTaint: false,
    useCORS: false,
    ignoreElements: (element) =>
      element.matches(ignored) ||
      hasPrivateSlot(element) ||
      // html2canvas replaces custom-element hosts and drops their attributes.
      // Exclude sensitive hosts before their light or shadow content is cloned.
      (element.localName.includes("-") && element.matches(sensitive)),
    onclone(doc) {
      // html2canvas can paint positioned descendants of a closed disclosure.
      // Only its first direct summary is visible in the original page.
      for (const details of doc.querySelectorAll("details:not([open])")) {
        const summary = details.querySelector(":scope > summary");
        for (const child of Array.from(details.childNodes)) {
          if (child === summary) continue;
          if (child.nodeType === Node.TEXT_NODE) child.remove();
          else if (child.nodeType === Node.ELEMENT_NODE)
            (child as HTMLElement).style.setProperty("display", "none", "important");
        }
      }
      for (const element of doc.querySelectorAll(sensitive)) {
        const rect = element.getBoundingClientRect();
        const mask = doc.createElement("span");
        const style = doc.defaultView!.getComputedStyle(element);
        for (const key of [
          "position",
          "top",
          "left",
          "right",
          "bottom",
          "margin",
          "flex",
          "grid-area",
          "vertical-align",
          "transform",
        ]) {
          mask.style.setProperty(key, style.getPropertyValue(key));
        }
        Object.assign(mask.style, {
          display: style.display === "inline" ? "inline-block" : style.display,
          boxSizing: "border-box",
          width: rect.width + "px",
          height: rect.height + "px",
          background: "#34394a",
          overflow: "hidden",
        });
        element.replaceWith(mask);
      }
    },
  });
  // html2canvas leaves its viewport translation on the rendering context.
  // Annotation coordinates are pixels in the completed image.
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  canvas.style.removeProperty("width");
  canvas.style.removeProperty("height");
  return canvas;
}

export function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not encode screenshot.")),
      "image/png",
    ),
  );
}
