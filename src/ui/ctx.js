// Shared UI context: derived engine results, view state and drawer plumbing.
import { getState } from "../core/store.js";
import { h, icon } from "./dom.js";
import { displayName } from "./fingerprint.js";

export const ctx = {
  /** latest engine results, see app.js compute() */
  derived: { target: null, progress: null, pairs: [], missing: null, releasable: [], scores: new Map() },
  ui: {
    stableQuery: "",
    stableFilter: "all", // all | Mare | Stallion
    stableSort: "pct", // pct | name | new
    expandedPairs: new Set(),
    pill: false,
    clickThrough: false,
  },
  /** horseAPI.getInfo() result when running in the desktop app */
  info: null,
  /** set by app.js: force an immediate recompute + render */
  refresh: () => {},
};

export const S = () => getState();
export const api = () => window.horseAPI;
export const hasAPI = (fn) => typeof window.horseAPI?.[fn] === "function";

export function activeTarget(s = getState()) {
  return s.targets.find((t) => t.id === s.activeTargetId) || null;
}
export function horseById(id, s = getState()) {
  return s.horses.find((x) => x.id === id) || null;
}
const labelCache = new WeakMap(); // state -> Map(id -> label)
/** Unique, human label for a horse id (disambiguated when names collide; never the raw id). */
export function horseName(id) {
  const s = getState();
  let m = labelCache.get(s);
  if (!m) labelCache.set(s, (m = new Map()));
  if (!m.has(id)) m.set(id, displayName(horseById(id, s), s.horses));
  return m.get(id);
}
export const pairId = (p) => `${p.mareId}|${p.stallionId}`;

export function settings(s = getState()) {
  const st = s.settings || {};
  return {
    breedMinutes: 30,
    captureMode: "horse",
    ...st,
    claude: { path: st.claudePath || "", model: "sonnet", ...(st.claude || {}) },
    overlay: { dock: "free", opacity: 0.95, hideDockIcon: false, ...(st.overlay || {}) },
  };
}

// ---------- drawer ----------
let drawer = null;

export function isDrawerOpen() {
  return !!drawer;
}

/**
 * Open a side drawer. content: Node or (drawerApi) => Node.
 * Returns {close, body, setTitle}.
 */
export function openDrawer(title, content, { onClose, className = "" } = {}) {
  closeDrawer();
  const prevFocus = document.activeElement;
  const titleEl = h("h2.dr-title", title);
  const body = h("div.dr-body");
  const closeBtn = h("button.ibtn", { type: "button", title: "Close (Esc)", "aria-label": "Close" }, icon("x", 16));
  const panel = h("aside.drawer", { class: className, role: "dialog", "aria-modal": "true", "aria-label": title }, h("header.dr-head", titleEl, closeBtn), body);
  const backdrop = h("div.backdrop");
  const d = {
    body,
    panel,
    setTitle: (t) => (titleEl.textContent = t),
    close: () => closeDrawer(),
    onClose,
    prevFocus,
  };
  drawer = d;
  closeBtn.addEventListener("click", d.close);
  backdrop.addEventListener("click", d.close);
  body.append(typeof content === "function" ? content(d) : content);
  d.backdrop = backdrop;
  document.body.append(backdrop, panel);
  requestAnimationFrame(() => {
    panel.classList.add("open");
    backdrop.classList.add("open");
    const f = panel.querySelector("[autofocus]") || panel.querySelector(".dr-body input, .dr-body select, .dr-body button");
    f?.focus({ preventScroll: true });
  });
  return d;
}

export function closeDrawer() {
  if (!drawer) return;
  const d = drawer;
  drawer = null;
  document.querySelectorAll(".cb-list").forEach((l) => l.close?.());
  d.panel.remove();
  d.backdrop.remove();
  try {
    d.onClose?.();
  } catch (e) {
    console.error(e);
  }
  if (d.prevFocus?.isConnected) d.prevFocus.focus({ preventScroll: true });
}

/** Labeled form row. */
export function field(label, control, { hint, lowconf } = {}) {
  return h("div.field", { class: lowconf ? "lowconf" : "" }, h("span.fl", label, lowconf ? h("em.lc", " check") : null), control, hint ? h("small.hint", hint) : null);
}

/** Two-click confirm button. */
export function confirmButton(label, confirmLabel, onConfirm, cls = "btn danger") {
  const b = h("button", { type: "button", class: cls }, label);
  const orig = [...b.childNodes];
  let armed = false, t;
  b.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      b.textContent = confirmLabel;
      b.classList.add("armed");
      t = setTimeout(() => {
        armed = false;
        b.replaceChildren(...orig);
        b.classList.remove("armed");
      }, 3000);
    } else {
      clearTimeout(t);
      onConfirm();
    }
  });
  return b;
}

/**
 * Modal confirm. Resolves true only on a real pointer click on the danger button
 * (keyboard Enter/Space on it does nothing, Esc / backdrop / Cancel resolve false).
 */
export function confirmDialog({ title, body, confirmLabel = "Delete anyway", cancelLabel = "Cancel" }) {
  return new Promise((resolve) => {
    const cancel = h("button.btn", { type: "button" }, cancelLabel);
    const ok = h("button.btn.danger", { type: "button" }, confirmLabel);
    const box = h("div.dialog", { role: "alertdialog", "aria-modal": "true", "aria-label": title }, h("h3", title), h("div.dlg-body", body), h("div.row.actions", h("span.grow"), cancel, ok));
    const wrap = h("div.dlg-wrap", box);
    const done = (v) => {
      document.removeEventListener("keydown", onKey, true);
      wrap.remove();
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        done(false);
      } else if (e.key === "Enter" && document.activeElement === ok) {
        e.preventDefault(); // explicit click required
      } else if (e.key === "Tab") {
        // keep focus inside
        e.preventDefault();
        (document.activeElement === cancel ? ok : cancel).focus();
      }
      e.stopPropagation();
    };
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", (e) => {
      if (e.detail > 0) done(true); // detail 0 = keyboard activation
    });
    wrap.addEventListener("click", (e) => e.target === wrap && done(false));
    document.addEventListener("keydown", onKey, true);
    document.body.append(wrap);
    cancel.focus();
  });
}
