// Minimal DOM helpers + inline SVG icons (offline, no icon fonts).
import { colorByName } from "./deps.js";
import { inkFor } from "./color-util.js";

/** h("div.cls#id", {attrs, on:{click}}, ...children) */
export function h(sel, attrs, ...children) {
  if (attrs == null || typeof attrs !== "object" || attrs instanceof Node || Array.isArray(attrs)) {
    children.unshift(attrs);
    attrs = {};
  }
  const [, tag = "div", rest = ""] = /^([a-z0-9-]*)(.*)$/i.exec(sel);
  const el = document.createElement(tag || "div");
  for (const m of rest.matchAll(/([.#])([^.#]+)/g)) {
    if (m[1] === ".") el.classList.add(m[2]);
    else el.id = m[2];
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === "class") el.className += (el.className ? " " : "") + v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "html") el.innerHTML = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === true) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function mount(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

const P = {
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  pill: '<rect x="3" y="9" width="18" height="6" rx="3"/>',
  expand: '<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  timer: '<circle cx="12" cy="13" r="7"/><path d="M12 13V9M9 3h6"/>',
  flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>',
  baby: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="0.5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  chevron: '<path d="M8 10l4 4 4-4"/>',
  mare: '<circle cx="12" cy="9" r="5"/><path d="M12 14v8M9 19h6"/>',
  stallion: '<circle cx="10" cy="14" r="5"/><path d="M14 10l6-6M15 4h5v5"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  sparkle: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
  window: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/>',
};

export function icon(name, size = 16) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", size);
  s.setAttribute("height", size);
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "2.2");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  s.classList.add("ico");
  s.innerHTML = P[name] || "";
  return s;
}

export function genderIcon(g) {
  const st = g === "Stallion";
  return h("span.gender", { class: st ? "male" : "female", title: g }, st ? "♂" : "♀");
}

/** Color swatch. size: "xs" | "sm" | "md". label=true to show the name. */
export function swatch(name, { size = "sm", label = false, title } = {}) {
  const c = colorByName(name);
  const el = h("span.sw", { class: `sw-${size}${c ? "" : " sw-empty"}`, title: title ?? (name || "unknown") });
  if (c) el.style.background = c.hex;
  if (!label) return el;
  return h("span.swl", el, h("span.swn", name || "—"));
}

/** Big swatch chip with text inside (for predictions). */
export function colorChip(name, text) {
  const c = colorByName(name);
  const el = h("span.cchip", { title: name }, text ?? name);
  if (c) {
    el.style.background = c.hex;
    el.style.color = inkFor(c.rgb);
  }
  return el;
}

export function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

export const pct = (x, d = 0) => `${(+x || 0).toFixed(d)}%`;

let toastEl;
/** toast(msg, kind, ms, action?: {label, fn}) */
export function toast(msg, kind = "info", ms = 2600, action = null) {
  if (!toastEl) toastEl = document.body.appendChild(h("div.toasts", { role: "status", "aria-live": "polite" }));
  const t = h("div.toast", { class: kind }, msg);
  if (action) {
    const b = h("button.toast-act", { type: "button" }, action.label);
    b.addEventListener("click", () => {
      action.fn();
      t.remove();
    });
    t.append(" ", b);
    ms = Math.max(ms, 5000);
  }
  toastEl.append(t);
  setTimeout(() => t.classList.add("out"), ms);
  setTimeout(() => t.remove(), ms + 400);
}

/** Percent ring (SVG). */
export function ring(percent, size = 44) {
  const r = 18, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, percent || 0));
  const wrap = h("div.ring", { style: { width: size + "px", height: size + "px" }, title: `${v.toFixed(1)}% of target covered`, role: "img", "aria-label": `${Math.round(v)} percent done` });
  wrap.innerHTML = `<svg viewBox="0 0 44 44" width="${size}" height="${size}"><circle cx="22" cy="22" r="${r}" class="ring-bg"/><circle cx="22" cy="22" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v / 100)}" transform="rotate(-90 22 22)"/></svg>`;
  wrap.append(h("span.ring-txt", Math.round(v) + ""));
  return wrap;
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return (hh ? hh + ":" + String(mm).padStart(2, "0") : mm) + ":" + String(ss).padStart(2, "0");
}

/** Append children, skipping null/false and flattening arrays (unlike Element.append). */
export function add(el, ...children) {
  append(el, children);
  return el;
}
