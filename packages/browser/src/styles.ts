import { annotationBlue } from "./page-tools.js";
// Scoped to the widget's shadow root, including its non-modal drawing toolbar.
export const widgetStyles = `
:host {
  all: initial;
  --text: #30323a;
  --secondary: #60636e;
  --line: #dbdde3;
  --accent: #514a85;
  --focus: #6256a6;
}
dialog {
  box-sizing: border-box;
  position: fixed;
  margin: auto 16px 16px auto;
  width: min(400px, calc(100vw - 32px));
  max-height: 90dvh;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: #fff;
  color: var(--text);
  font: 400 14px/1.5 system-ui, sans-serif;
  box-shadow: 0 6px 24px rgb(30 33 44 / 10%), 0 1px 3px rgb(30 33 44 / 5%);
}
dialog::backdrop { background: rgb(25 28 37 / 9%); }
dialog[open] { display: flex; flex-direction: column; overflow: hidden; }
header {
  flex: none; padding: 10px 16px; border-bottom: 1px solid #eeeff2;
  display: flex; align-items: center; justify-content: space-between;
}
header strong { font-size: 15px; font-weight: 550; letter-spacing: -.025em; }
header button { width: 32px; height: 32px; border: 0; color: var(--secondary); font-size: 18px; }
main { padding: 14px 16px; overflow: auto; min-height: 0; }
.feedback-list { display: grid; gap: 8px; overflow-wrap: anywhere; }
.feedback-list p, .feedback-list h3 { margin: 0; white-space: pre-wrap; }
.feedback-list button { text-align: start; }
h2 { font-size: 15px; line-height: 1.4; font-weight: 550; margin: 0 0 12px; }
label { display: grid; gap: 6px; margin: 12px 0; font-weight: 450; }
input, textarea, button { font: inherit; color: inherit; }
input, textarea {
  box-sizing: border-box; min-width: 0; padding: 9px 10px;
  background: white; border: 1px solid #cdd0d8; border-radius: 7px;
}
textarea { resize: vertical; }
button {
  background: transparent; border: 1px solid var(--line); border-radius: 7px;
  padding: 6px 10px; font-weight: 450; cursor: pointer;
}
button:hover { background: #f4f4f7; }
button:disabled { cursor: default; opacity: .5; }
button:focus-visible, input:focus-visible, textarea:focus-visible {
  outline: 2px solid var(--focus); outline-offset: 2px;
}
button[type=submit] {
  width: 100%; margin-top: 10px; padding: 8px 12px;
  color: white; background: var(--accent); border: 0; font-weight: 500;
}
button[type=submit]:hover { background: #474073; }
button[aria-pressed=true] { background: #efedf5; color: #48416c; border-color: #c9c4dc; }
.chat-history {position:relative;}
.jump-latest {position:absolute;right:12px;bottom:8px;display:grid;place-items:center;width:32px;height:32px;padding:0;border:1px solid var(--line);border-radius:50%;background:white;color:${annotationBlue};font-size:19px;line-height:1;box-shadow:0 2px 6px #24203820;}
.jump-latest[data-unread]::after {content:"";position:absolute;top:0;right:0;width:7px;height:7px;border-radius:50%;background:${annotationBlue};box-shadow:0 0 0 2px white;}
.ai-chat [role=log] {max-height:38dvh;overflow:auto;}
.ai-chat article {padding:8px 10px;margin:6px 0;background:#f5f4fa;border-radius:8px;}
.ai-chat article strong {font-weight:550;}
.ai-chat article p {white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0 0;}
.ai-activity {display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0 12px;padding:12px 14px;border-radius:12px 12px 12px 3px;background:#f3f2fb;}
.ai-activity strong {font-size:13px;font-weight:550;color:${annotationBlue};}
.ai-activity p {margin:2px 0 0;}
.typing-dots {display:flex;gap:4px;align-items:center;}
.typing-dots i {width:6px;height:6px;border-radius:50%;background:${annotationBlue};animation:typing 1.3s ease-in-out infinite;}
.typing-dots i:nth-child(2) {animation-delay:.14s;}
.typing-dots i:nth-child(3) {animation-delay:.28s;}
@keyframes typing {0%,45%,100% {transform:translateY(0);opacity:.45;} 22% {transform:translateY(-4px);opacity:1;}}
@media(prefers-reduced-motion:reduce) {.typing-dots i {animation:none;}}
.ai-receipt {font-size:12px;color:var(--secondary);overflow-wrap:anywhere;}
.ai-receipt summary {cursor:pointer;width:fit-content;}
.ai-chat .handoff {display:block;width:100%;margin:10px 0;padding:8px 12px;color:white;background:${annotationBlue};border:0;}
.ai-chat form button[type=submit] {background:white;color:var(--text);border:1px solid var(--line);}
.ai-chat [hidden] {display:none;}
.otp { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 7px; min-width: 0; padding: 0; margin: 10px 0; border: 0; }
.otp legend { margin-bottom: 7px; padding: 0; font-weight: 450; }
.otp input { width: 100%; height: 44px; padding: 0; text-align: center; font-size: 20px; font-weight: 450; font-variant-numeric: tabular-nums; }
.another-code { display: block; margin: 7px auto 0; border: 0; color: var(--secondary); font-size: 13px; }
.another-code:hover { text-decoration: underline; }
section { border: 1px solid #e2e3e9; background: #fafafb; border-radius: 9px; padding: 8px; margin-bottom: 8px; }
section:empty, p:empty { display: none; }
.capture-head, .tools { display: flex; align-items: center; gap: 6px; }
.capture-head { justify-content: space-between; margin-bottom: 8px; font-size: 12px; }
.capture-head b { font-weight: 500; }
.capture-head button, .tools button { font-size: 12px; }
.capture-head button { padding: 3px 7px; border: 0; color: var(--secondary); }
.tools { flex-wrap: wrap; margin: 5px 0; }
.mark, .muted, small { color: var(--secondary); font-size: 12px; }
p[role=alert] { color: #963d47; }
img, canvas { display: block; width: auto; height: auto; max-width: 100%; max-height: 27dvh; margin: auto; border: 1px solid var(--line); border-radius: 6px; touch-action: none; cursor: crosshair; }
.page-marks { pointer-events:none; position: fixed; inset: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; border: 0; border-radius: 0; z-index: 2147483646; }
.page-marks.moving polyline {pointer-events:stroke;touch-action:none;cursor:inherit;}
.page-marks.moving ~ .drawing-pin {pointer-events:none;}
.page-marks.removing {pointer-events:auto;}
.page-marks.removing polyline, .page-marks.removing rect {pointer-events:stroke;cursor:inherit;}
.page-marks.drawing {pointer-events:auto;touch-action:none;cursor:crosshair;}
.comment-pin {position:fixed;z-index:2147483646;display:grid;place-items:center;width:24px;height:24px;padding:0;border:1px solid white;border-radius:50% 50% 50% 3px;background:${annotationBlue};color:white;font:500 12px system-ui;}
.comment-pin[data-note]:not([data-note=""])::after {content:attr(data-note);position:absolute;left:calc(100% + 4px);top:0;width:max-content;max-width:min(240px,calc(50vw - 32px));padding:4px 8px;border-radius:6px;background:white;color:#25233a;box-shadow:0 1px 5px #0003;text-align:left;overflow-wrap:anywhere;white-space:normal;}
.comment-pin.note-left[data-note]:not([data-note=""])::after {left:auto;right:calc(100% + 4px);}
.comment-pin.drawing-pin {transform:translateY(-100%);border-bottom-left-radius:0;}
.comment-pin.drawing-pin.tip-at-top {transform:none;border-radius:0 50% 50% 50%;}
.comment-pin.pin-preview {pointer-events:none;opacity:.85;outline:2px dashed white;}
.stroke-preview {filter:drop-shadow(0 0 2px white) drop-shadow(0 0 3px ${annotationBlue});}
.comment-pin:hover {background:${annotationBlue};box-shadow:0 0 0 2px #fff;}
.comment-pin[hidden] {display:none;}
.pin-editor {position:fixed;z-index:2147483646;display:flex;align-items:center;gap:8px;box-sizing:border-box;width:min(290px,calc(100vw - 8px));padding:6px 8px 6px 16px;border-radius:24px;background:#2c2c2e;color:white;font:400 14px/1.4 system-ui;box-shadow:0 2px 6px #0002;}
.pin-editor input {flex:1;min-width:0;padding:3px;border:0;background:transparent;color:white;}
.pin-editor input::placeholder {color:#bcbcc2;}
.pin-editor button[type=submit] {flex:none;width:30px;height:30px;margin:0;padding:0;border:0;border-radius:50%;background:#56565a;color:white;}
main:has(.review) {display:flex;flex-direction:column;overflow:hidden;padding:0;}
.review {display:flex;flex-direction:column;min-height:0;}
.review-content {min-height:0;overflow:auto;padding:14px 16px;}
.review footer {flex:none;padding:10px 16px;border-top:1px solid var(--line);background:white;}
.review footer p {margin:0 0 8px;}
.review-actions {display:flex;align-items:center;justify-content:space-between;gap:8px;}
.review-actions button[type=submit] {width:auto;margin:0;background:${annotationBlue};}
dialog:has(.metadata) {width:min(680px,calc(100vw - 24px));}
.metadata {color:var(--secondary);overflow-wrap:anywhere;margin-bottom:12px;}
.metadata pre {white-space:pre-wrap;}
.metadata ol {padding-left:22px;}
section img {cursor:default;max-height:40dvh;}
dialog.bar { inset: auto 0 max(16px, env(safe-area-inset-bottom)) 0; margin: 0 auto; width: max-content; max-width: calc(100vw - 16px); border-radius: 12px; z-index: 2147483647; }
dialog.anchored { inset: auto var(--anchor-right) var(--anchor-bottom) auto; margin: 0; }
.bar header, .bar button span { display: none; }
.bar main { padding: 4px; }
.bar [role=toolbar] { display: flex; align-items: center; gap: 2px; }
.bar button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 36px; min-height: 36px; padding: 6px 9px; font-size: 13px; font-weight: 400; color: #565963; border: 0; }
.bar button[aria-pressed=true] { color: #4e466c; }
.bar button[aria-pressed=true] span { display: inline; }
.bar button:is([aria-label="Send & chat with AI"], [aria-label="Review feedback"]) {border-left:1px solid var(--line);border-radius:0;}
.bar button:is([aria-label="Send & chat with AI"], [aria-label="Review feedback"]) span {display:inline;}
@media(max-width:460px){.bar button[aria-pressed=true] span{display:none;}}
.bar button:focus-visible { outline-offset: -2px; }
.bar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; }
.ink, .bar input[type=color] { width: 30px; height: 30px; padding: 3px; border: 1px solid var(--line); border-radius: 7px; background: white; cursor: pointer; }
@media (pointer: coarse) { .bar button { min-height: 44px; min-width: 44px; } }
`;
