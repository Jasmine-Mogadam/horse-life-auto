// 3D color map pop-up: every palette color around one target color, with your horses marked.
// Canvas draws the color cloud; an SVG layer on top holds the target, horses, labels and axis control.
import { mapPoints, groupHorses, canBreed, fitScale, placeLabels, project, dist3 } from "../core/color-map.js";
import { h, icon, colorChip, mount } from "./dom.js";
import { ctx, S, activeTarget, horseName } from "./ctx.js";
import { colorByName, getPalette, toolResults } from "./deps.js";

const svgEl = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sign = (x) => (x.gender === "Stallion" ? "♂" : "♀");
const fullNames = (g) => g.horses.map((x) => `${horseName(x.id)} ${sign(x)}`).join(", ");
const shortNames = (g) => g.horses.slice(0, 2).map((x) => `${clip(horseName(x.id), 14)} ${sign(x)}`).join(", ") + (g.horses.length > 2 ? ` +${g.horses.length - 2}` : "");

const HALF = Math.PI / 2;
const HOME = { yaw: -0.5, pitch: 0.35 };
const TURN = 0.009; // radians per dragged pixel
/** Ends of the three axes: direction, color, and the view that looks straight at it. */
const AXES = [
  { id: "L+", text: "L", word: "lighter", view: "above", x: 0, y: 1, z: 0, fill: "#ffffff", yaw: 0, pitch: HALF },
  { id: "L-", text: "", word: "darker", view: "below", x: 0, y: -1, z: 0, fill: "#3a3350", yaw: 0, pitch: -HALF },
  { id: "a+", text: "a", word: "redder", view: "the red side", x: 1, y: 0, z: 0, fill: "#ff6b81", yaw: -HALF, pitch: 0 },
  { id: "a-", text: "", word: "greener", view: "the green side", x: -1, y: 0, z: 0, fill: "#2e9e5b", yaw: HALF, pitch: 0 },
  { id: "b+", text: "b", word: "yellower", view: "the yellow side", x: 0, y: 0, z: -1, fill: "#ffd43b", yaw: Math.PI, pitch: 0 },
  { id: "b-", text: "", word: "bluer", view: "the blue side", x: 0, y: 0, z: 1, fill: "#4c7dff", yaw: 0, pitch: 0 },
];

let openMap = null;

/** Open the map for one body part of the active target. */
export function openColorMap(part) {
  const want = colorByName(activeTarget()?.colors?.[part]);
  if (!want) return;
  openMap?.();
  const target = want.name;
  const palette = getPalette();
  const points = mapPoints(palette, target);
  const at = new Map(points.map((p) => [p.name, p]));
  const { groups, unknown } = groupHorses(S().horses, part, palette);
  const groupOf = new Map(groups.map((g) => [g.color, g]));
  const prevFocus = document.activeElement;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let picked = []; // up to two horse groups
  let results = []; // color names, most likely first
  let half = null; // point halfway between the picked pair
  let ranks = new Map(); // color name -> place by distance from halfway
  let hover = null; // color name under the pointer
  let size = { w: 0, h: 0 };
  let controls = []; // boxes of the axis control and zoom buttons
  let view = { ...HOME, k: 1, px: 0, py: 0 };
  let before = null; // view to go back to when a pair is cleared
  let touched = false; // view changed by hand
  let moving = 0; // animation frame of a running camera move
  let queued = 0; // animation frame of a pending redraw

  // ---------- elements ----------
  const canvas = h("canvas.cm-canvas", { "aria-hidden": "true" });
  const g2 = canvas.getContext("2d");
  const svg = svgEl("svg", { class: "cm-svg", role: "group", "aria-label": `3D color map for ${part}, centered on ${target}` });
  const leaders = svgEl("g");
  const labels = svgEl("g");
  const bull = svgEl("g", { class: "cm-target", "data-c": target }, svgEl("circle", { r: 14, fill: want.hex }), svgEl("circle", { r: 14, class: "cm-t-ring" }));
  const horseLayer = svgEl("g");
  const marks = new Map();
  for (const g of groups) {
    const m = svgEl("g", { class: "cm-horse", role: "button", tabindex: 0, "data-c": g.color, "aria-pressed": "false", "aria-label": `${fullNames(g)}: ${g.color}` }, svgEl("circle", { r: 8, fill: at.get(g.color).hex }));
    m.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pick(g);
      }
    });
    m.addEventListener("focus", () => m.matches(":focus-visible") && showTip(g.color));
    m.addEventListener("blur", () => hover === g.color && hideTip());
    marks.set(g, m);
    horseLayer.append(m);
  }
  svg.append(leaders, bull, horseLayer, labels);

  const tip = h("div.cm-tip", { hidden: true, role: "tooltip" });
  const foot = h("div.cm-foot", { role: "status" });
  const btn = (label, ic, fn) => h("button.ibtn", { type: "button", title: label, "aria-label": label, on: { click: fn } }, ic);
  const closeBtn = btn("Close (Esc)", icon("x", 16), () => close());
  const gizmo = buildGizmo();
  const stage = h(
    "div.cm-stage",
    canvas,
    svg,
    gizmo.el,
    h("div.cm-zoom", btn("Zoom in", icon("plus", 14), () => zoom(1.4, undefined, undefined, true)), btn("Zoom out", "−", () => zoom(1 / 1.4, undefined, undefined, true)), btn("Reset view", icon("target", 14), () => reset())),
    tip
  );
  const box = h("div.cmap", { role: "dialog", "aria-modal": "true", "aria-label": `${part} color map` }, h("header.dr-head", h("h2.dr-title", `${part}: ${target}`), closeBtn), stage, foot);
  const wrap = h("div.cm-wrap", box);

  // ---------- camera ----------
  const cam = (p, v = view) => {
    const q = project(p, v.yaw, v.pitch);
    return { x: size.w / 2 + v.px + q.x * v.k, y: size.h / 2 + v.py - q.y * v.k, s: q.s };
  };
  const fit = (pts, v, pad) => fitScale(pts.map((p) => project(p, v.yaw, v.pitch)), size.w, size.h, pad);
  const wholeK = () => fit(points, HOME, 24);

  /** Opening view: target in the center, zoomed to fit your horses. Zooming out shows every color. */
  function homeView() {
    const k = wholeK();
    const own = groups.map((g) => at.get(g.color));
    return { ...HOME, k: clamp(own.length ? fit(own, HOME, 56) : k, k, k * 3), px: 0, py: 0 };
  }
  /** Target in the center, zoomed to the pair and its results. Keeps the current angle unless told. */
  function pairView(angle = view) {
    const k = wholeK();
    const show = [...picked.map((g) => at.get(g.color)), ...results.map((n) => at.get(n))];
    return { yaw: angle.yaw, pitch: angle.pitch, k: clamp(fit(show, angle, 56), k, k * 8), px: 0, py: 0 };
  }

  function go(next) {
    stop();
    const from = { ...view };
    const turn = ((((next.yaw - from.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; // shortest way round
    const ms = calm ? 0 : 280;
    const t0 = performance.now();
    const step = (now) => {
      const t = ms ? clamp((now - t0) / ms, 0, 1) : 1;
      const e = 1 - (1 - t) ** 3;
      const mixv = (key) => from[key] + (next[key] - from[key]) * e;
      view = { yaw: from.yaw + turn * e, pitch: mixv("pitch"), k: from.k * (next.k / from.k) ** e, px: mixv("px"), py: mixv("py") };
      moving = t < 1 ? requestAnimationFrame(step) : 0;
      draw(!moving);
    };
    step(t0);
  }
  function stop() {
    cancelAnimationFrame(moving);
    moving = 0;
  }
  function reset() {
    touched = false;
    go(picked.length === 2 ? pairView(HOME) : homeView());
  }
  function zoom(f, cx = size.w / 2, cy = size.h / 2, settle = false) {
    stop();
    const k = clamp(view.k * f, wholeK() * 0.6, wholeK() * 40);
    const r = k / view.k;
    const ox = cx - size.w / 2, oy = cy - size.h / 2;
    view = { ...view, k, px: ox - (ox - view.px) * r, py: oy - (oy - view.py) * r };
    touched = true;
    redraw(settle);
  }
  function orbit(dx, dy) {
    stop();
    view = { ...view, yaw: view.yaw + dx * TURN, pitch: clamp(view.pitch + dy * TURN, -HALF, HALF) };
    touched = true;
    redraw();
  }
  function pan(dx, dy) {
    stop();
    view = { ...view, px: view.px + dx, py: view.py + dy };
    touched = true;
    redraw();
  }

  // ---------- axis control ----------
  function buildGizmo() {
    const R = 30;
    const el = svgEl("svg", { class: "cm-gizmo", viewBox: "-44 -44 88 88", role: "group", "aria-label": "View control: drag to turn, press an axis to look along it" }, svgEl("circle", { r: 42, class: "cm-gz-bg" }));
    const layer = svgEl("g");
    el.append(layer);
    const balls = AXES.map((ax) => {
      const line = ax.text ? svgEl("line", { stroke: ax.fill, "stroke-width": 2.5 }) : null;
      const ball = svgEl("g", { class: "cm-gz", role: "button", tabindex: 0, "aria-label": `Look from ${ax.view}` }, svgEl("circle", { r: 14, fill: "transparent" }), svgEl("circle", { r: ax.text ? 9 : 6, fill: ax.fill, stroke: "#fff", "stroke-width": ax.text ? 0 : 1 }), svgEl("title", {}, `Look from ${ax.view}`));
      if (ax.text) ball.append(svgEl("text", { y: 4, "text-anchor": "middle" }, ax.text));
      const look = () => {
        touched = true;
        go({ ...view, yaw: ax.yaw, pitch: ax.pitch });
      };
      ball.addEventListener("click", () => !spun && look());
      ball.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          look();
        }
      });
      return { ax, line, ball };
    });
    let last = null, spun = false, sum = 0;
    el.addEventListener("pointerdown", (e) => {
      last = { x: e.clientX, y: e.clientY };
      spun = false;
      sum = 0;
      hideTip();
    });
    el.addEventListener("pointermove", (e) => {
      if (!last) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      sum += Math.hypot(dx, dy);
      last = { x: e.clientX, y: e.clientY };
      if (!spun && sum < 5) return;
      if (!spun) {
        spun = true;
        el.setPointerCapture(e.pointerId);
      }
      orbit(dx * 1.6, dy * 1.6);
    });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"])
      el.addEventListener(ev, () => {
        if (last && spun) redraw(true);
        last = null;
      });
    let order = "";
    return {
      el,
      draw() {
        const put = balls.map((b) => {
          const q = project({ x: b.ax.x * 0.01, y: b.ax.y * 0.01, z: b.ax.z * 0.01 }, view.yaw, view.pitch);
          const x = q.x * 100 * R, y = -q.y * 100 * R;
          b.ball.setAttribute("transform", `translate(${x} ${y})`);
          b.ball.style.opacity = q.s < 0.999 ? 0.6 : 1;
          if (b.line) for (const [k, v] of Object.entries({ x1: 0, y1: 0, x2: x, y2: y })) b.line.setAttribute(k, v);
          return { b, s: q.s };
        });
        put.sort((p, q) => p.s - q.s);
        const key = put.map((p) => p.b.ax.id).join();
        if (key === order || layer.contains(document.activeElement)) return; // re-adding a focused node drops its focus
        order = key;
        layer.replaceChildren(...put.flatMap(({ b }) => (b.line ? [b.line, b.ball] : [b.ball])));
      },
    };
  }

  // ---------- picking ----------
  function pick(g) {
    if (picked.length === 2) return clear();
    picked = picked.includes(g) ? picked.filter((x) => x !== g) : [...picked, g];
    if (picked.length === 2) {
      const [a, b] = picked.map((x) => at.get(x.color));
      results = toolResults(a.name, b.name).filter((n) => at.has(n));
      half = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
      ranks = new Map([...points].sort((p, q) => dist3(p, half) - dist3(q, half)).map((p, i) => [p.name, i + 1]));
      before = { view, touched };
    }
    refresh();
    if (picked.length === 2) go(pairView());
  }
  function clear() {
    if (!picked.length) return;
    picked = [];
    results = [];
    half = null;
    ranks = new Map();
    refresh();
    if (before) {
      touched = before.touched;
      go(touched ? before.view : homeView());
      before = null;
    }
  }

  function refresh() {
    const pair = picked.length === 2;
    for (const [g, m] of marks) {
      const on = picked.includes(g);
      m.classList.toggle("on", on);
      m.classList.toggle("off", pair && !on);
      m.setAttribute("aria-pressed", String(on));
      m.setAttribute("tabindex", pair && !on ? -1 : 0);
    }
    buildLabels(pair);
    drawFoot();
    draw(true);
  }

  function drawFoot() {
    if (picked.length === 2) {
      const [a, b] = picked;
      const rank = results.indexOf(target);
      return mount(
        foot,
        h("div.cm-pair", h("b", fullNames(a)), " × ", h("b", fullNames(b)), h("button.btn.sm", { type: "button", on: { click: clear } }, "Clear")),
        h("div.cm-chips", results.map((n, i) => h("span.pcw", { class: n === target ? "hit" : "" }, colorChip(n, `${i + 1} ${n}`)))),
        h("small", { class: rank >= 0 && rank < 3 ? "good" : "muted" }, rank < 0 ? `${target} is not one of the 5 results.` : rank < 3 ? `${target} is result ${rank + 1}.` : `${target} is result ${rank + 1}, which is very rare.`),
        canBreed(a, b) ? null : h("p.warn", "Same gender: these two can't breed.")
      );
    }
    const n = groups.reduce((s, g) => s + g.horses.length, 0);
    mount(
      foot,
      h("div", picked.length ? [h("b", fullNames(picked[0])), " picked. Pick one more."] : n > 1 ? "Pick two horses to see what they could make." : `Not enough horses with a ${part} color yet.`),
      h("small.muted", coarse ? "One finger turns. Two fingers move and zoom. Tap a dot for details." : "Drag to turn. Right-drag or Shift-drag to move. Scroll to zoom.", unknown.length ? ` No ${part} color: ${unknown.map((x) => horseName(x.id)).join(", ")}.` : "")
    );
  }

  // ---------- drawing ----------
  const css = getComputedStyle(document.documentElement);
  const CREAM = css.getPropertyValue("--cream").trim() || "#fdf1df";
  const FONT = getComputedStyle(document.body).fontFamily;
  let spots = []; // where each color landed on screen, far to near

  let settleNext = false;
  function redraw(settle = false) {
    settleNext ||= settle;
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0;
      const s = settleNext;
      settleNext = false;
      draw(s);
    });
  }

  function seg(p, q) {
    g2.beginPath();
    g2.moveTo(p.x, p.y);
    g2.lineTo(q.x, q.y);
    g2.stroke();
  }
  function disc(p, r, fill, stroke, lw) {
    g2.beginPath();
    g2.arc(p.x, p.y, r, 0, 7);
    if (fill) {
      g2.fillStyle = fill;
      g2.fill();
    }
    if (stroke) {
      g2.strokeStyle = stroke;
      g2.lineWidth = lw;
      g2.stroke();
    }
  }

  /** settle: labels may look for new places (kept still while the view is moving, so they don't jump around). */
  function draw(settle) {
    if (!size.w) return;
    const pair = picked.length === 2;
    g2.clearRect(0, 0, size.w, size.h);
    drawAxes();

    const keep = new Set([...results, ...picked.map((g) => g.color), target]);
    const r = clamp(3.6 * Math.sqrt(view.k / wholeK()), 3, 8);
    spots = points.map((p) => ({ p, ...cam(p), dim: pair && !keep.has(p.name), res: results.includes(p.name) }));
    for (const s of spots) s.r = s.res ? 8 : (s.dim ? r * 0.75 : r) * s.s;
    spots.sort((a, b) => a.s - b.s);
    for (const s of spots) {
      if (s.res) continue;
      g2.globalAlpha = s.dim ? 0.3 : 1;
      disc(s, s.r, s.dim ? "#8a80a6" : s.p.hex, s.dim ? null : "rgba(255,255,255,.28)", 0.5);
    }
    g2.globalAlpha = 1;
    if (pair) {
      const mid = cam(half);
      g2.strokeStyle = CREAM;
      g2.lineWidth = 1;
      g2.globalAlpha = 0.45;
      for (const n of results) seg(mid, cam(at.get(n)));
      g2.globalAlpha = 1;
      g2.lineWidth = 1.5;
      g2.setLineDash([5, 4]);
      seg(cam(at.get(picked[0].color)), cam(at.get(picked[1].color)));
      g2.setLineDash([]);
      disc(mid, 4, "#140c24", CREAM, 1.5);
      for (const s of spots) if (s.res) disc(s, s.r, s.p.hex, "#fff", 1.5);
    }
    if (hover) disc(cam(at.get(hover)), 12, null, CREAM, 1.5);

    const o = cam(at.get(target));
    bull.setAttribute("transform", `translate(${o.x} ${o.y})`);
    for (const [g, m] of marks) {
      const c = cam(at.get(g.color));
      m.setAttribute("transform", `translate(${c.x} ${c.y})`);
    }
    layoutLabels(settle);
    gizmo.draw();
    if (hover) placeTip();
  }

  /** Grey line from black to white, crossed by the a and b axes at the target's lightness. */
  function drawAxes() {
    const t = at.get(target).lab;
    const O = { x: -t[1], y: 0, z: t[2] };
    g2.font = `700 10.5px ${FONT}`;
    g2.textAlign = "center";
    g2.textBaseline = "middle";
    for (const ax of AXES) {
      const len = ax.y > 0 ? 1.04 - t[0] : ax.y < 0 ? t[0] : 0.3;
      const end = (d) => cam({ x: O.x + ax.x * d, y: O.y + ax.y * d, z: O.z + ax.z * d });
      g2.strokeStyle = ax.fill;
      g2.globalAlpha = 0.4;
      g2.lineWidth = 1;
      seg(end(0), end(len));
      g2.globalAlpha = 0.75;
      g2.fillStyle = "#c9b8e8";
      const e = end(len), c = end(0);
      const d = Math.hypot(e.x - c.x, e.y - c.y);
      if (d <= 30) continue;
      const tx = e.x + ((e.x - c.x) / d) * 20, ty = e.y + ((e.y - c.y) / d) * 9;
      const hw = g2.measureText(ax.word).width / 2 + 4;
      if (tx > -hw && tx < size.w + hw) g2.fillText(ax.word, clamp(tx, hw, size.w - hw), ty);
    }
    g2.globalAlpha = 1;
  }

  // ---------- labels ----------
  let tags = [];
  function buildLabels(pair) {
    const rankOf = (n) => (results.includes(n) ? `${results.indexOf(n) + 1} ${n}` : "");
    const items = [{ c: target, r: 15, text: ["Target", rankOf(target)].filter(Boolean).join(" · "), cls: "t" }];
    for (const g of [...(pair ? picked : groups)].sort((a, b) => picked.includes(b) - picked.includes(a)))
      items.push({ c: g.color, r: 9, text: [shortNames(g), g.color === target ? "" : rankOf(g.color)].filter(Boolean).join(" · "), cls: picked.includes(g) ? "h on" : "h", horse: true });
    for (const n of results) if (n !== target && !picked.some((g) => g.color === n)) items.push({ c: n, r: 8, text: rankOf(n), cls: "r" });
    g2.font = `800 11px ${FONT}`;
    tags = items.map((it) => {
      const w = g2.measureText(it.text).width + 8;
      const el = svgEl("g", { class: `cm-label ${it.cls}`, ...(it.horse ? { "data-c": it.c, "data-horse": "" } : {}) }, svgEl("rect", { width: w, height: 16, rx: 4 }), svgEl("text", { x: 4, y: 12 }, it.text));
      return { ...it, w, h: 16, el, lead: svgEl("line", { class: "cm-lead" }), off: null };
    });
    labels.replaceChildren(...tags.map((t) => t.el));
    leaders.replaceChildren(...tags.map((t) => t.lead));
  }
  function layoutLabels(settle) {
    for (const t of tags) Object.assign(t, cam(at.get(t.c)));
    const seen = tags.filter((t) => t.x > -5 && t.y > -5 && t.x < size.w + 5 && t.y < size.h + 5);
    if (settle || seen.some((t) => !t.off)) placeLabels(seen, size.w, size.h, controls).forEach((s, i) => (seen[i].off = { x: s.x - seen[i].x, y: s.y - seen[i].y, far: s.far }));
    for (const t of tags) {
      const show = seen.includes(t);
      t.el.toggleAttribute("hidden", !show);
      t.lead.toggleAttribute("hidden", !show || !t.off.far);
      if (!show) continue;
      const x = t.x + t.off.x, y = t.y + t.off.y;
      t.el.setAttribute("transform", `translate(${x} ${y})`);
      for (const [k, v] of Object.entries({ x1: t.x, y1: t.y, x2: clamp(t.x, x, x + t.w), y2: clamp(t.y, y, y + t.h) })) t.lead.setAttribute(k, v);
    }
  }

  // ---------- details on hover / tap ----------
  function showTip(name) {
    if (name === hover) return;
    hover = name;
    const p = at.get(name);
    const g = groupOf.get(name);
    const pct = (x) => {
      const v = ctx.derived?.scores?.get(x.id);
      return Number.isFinite(v) ? ` · ${Math.round(v)}% match` : "";
    };
    mount(
      tip,
      h("div.cm-tip-h", h("span.sw.sw-sm", { style: { background: p.hex } }), h("b", name), name === target ? h("span.cm-tip-t", "Target") : null),
      h("div", p.hex.toUpperCase()),
      h("div", `LAB ${p.lab.map((v) => (Math.abs(v) < 0.0005 ? 0 : v).toFixed(3)).join(", ")}`),
      g ? g.horses.map((x) => h("div.cm-tip-x", `${horseName(x.id)} ${sign(x)}${pct(x)}`)) : null,
      half ? h("div.muted", `${(dist3(p, half) * 100).toFixed(1)} from halfway, #${ranks.get(name)} of ${points.length}`) : null
    );
    tip.hidden = false;
    redraw();
  }
  function hideTip() {
    if (!hover) return;
    hover = null;
    tip.hidden = true;
    redraw();
  }
  function placeTip() {
    const c = cam(at.get(hover));
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    const above = c.y - ht - 18;
    tip.style.left = `${clamp(c.x - w / 2, 4, Math.max(4, size.w - w - 4))}px`;
    tip.style.top = `${above > 4 ? above : Math.min(c.y + 18, size.h - ht - 4)}px`;
  }
  /** Color under a screen position. Lit dots win over grey ones, near ones over far ones. */
  function hit(x, y, slack) {
    let best = null, score = Infinity;
    for (const s of spots) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d > s.r + slack) continue;
      const v = (s.dim ? 1000 : 0) + (d <= s.r ? 0 : 100 + d) - s.s;
      if (v < score) {
        score = v;
        best = s.p.name;
      }
    }
    return best;
  }

  // ---------- pointer ----------
  const fingers = new Map();
  let dragged = false;
  let kind = "mouse";
  let start = null;
  let panning = false;
  const local = (e) => {
    const b = svg.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  const named = (e, slack) => e.target.closest?.("[data-c]")?.dataset.c || hit(local(e).x, local(e).y, slack);

  svg.addEventListener("pointerdown", (e) => {
    kind = e.pointerType;
    if (!fingers.size) {
      dragged = false;
      start = local(e);
      panning = e.button === 1 || e.button === 2 || e.shiftKey;
    }
    if (e.button === 1) e.preventDefault(); // no autoscroll
    fingers.set(e.pointerId, local(e));
    if (fingers.size > 1) beginDrag();
  });
  function beginDrag() {
    if (!dragged) hideTip();
    dragged = true;
    for (const id of fingers.keys())
      try {
        svg.setPointerCapture(id);
      } catch {
        // that pointer is already gone
      }
  }
  svg.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) {
      if (e.pointerType !== "touch") {
        const n = named(e, 3);
        n ? showTip(n) : hideTip();
      }
      return;
    }
    const now = local(e);
    if (!dragged) {
      if (Math.hypot(now.x - start.x, now.y - start.y) < (kind === "touch" ? 8 : 4)) return;
      beginDrag();
    }
    if (fingers.size === 1) {
      fingers.set(e.pointerId, now);
      (panning ? pan : orbit)(now.x - was.x, now.y - was.y);
    } else if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const gap = (p) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      pan((now.x - was.x) / 2, (now.y - was.y) / 2);
      zoom(gap(now) / gap(was), (now.x + other.x) / 2, (now.y + other.y) / 2);
      fingers.set(e.pointerId, now);
    }
  });
  const lift = (e) => {
    if (fingers.delete(e.pointerId) && !fingers.size && dragged) redraw(true);
  };
  svg.addEventListener("pointerup", lift);
  svg.addEventListener("pointercancel", lift);
  svg.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "touch") return;
    if (!dragged) fingers.delete(e.pointerId);
    hideTip();
  });
  svg.addEventListener("contextmenu", (e) => e.preventDefault());
  svg.addEventListener("click", (e) => {
    if (dragged) return;
    const touch = kind === "touch";
    const el = e.target.closest?.(".cm-horse, [data-horse]");
    if (el) {
      const g = groupOf.get(el.dataset.c);
      if (touch) showTip(g.color);
      return pick(g);
    }
    const onTarget = !!e.target.closest?.(".cm-target");
    const name = onTarget ? target : hit(local(e).x, local(e).y, touch ? 10 : 3);
    // A finger can't hover, so tapping a dot shows its details and keeps the pair.
    if (touch && name) {
      showTip(name);
      if (onTarget) clear();
      return;
    }
    if (touch) hideTip();
    if (!results.includes(name) || onTarget) clear();
  });
  let wheelEnd = 0;
  svg.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = local(e);
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y); // ctrlKey = trackpad pinch
      clearTimeout(wheelEnd);
      wheelEnd = setTimeout(() => redraw(true), 140);
    },
    { passive: false }
  );
  wrap.addEventListener("click", (e) => {
    if (e.target !== wrap) return;
    picked.length ? clear() : close();
  });

  // ---------- keyboard ----------
  const KEYS = { ArrowLeft: () => orbit(-16, 0), ArrowRight: () => orbit(16, 0), ArrowUp: () => orbit(0, -16), ArrowDown: () => orbit(0, 16), "+": () => zoom(1.2), "=": () => zoom(1.2), "-": () => zoom(1 / 1.2), 0: reset };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      picked.length ? clear() : close();
    } else if (e.key === "Tab") {
      const f = [...box.querySelectorAll('button, [tabindex="0"]')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      e.stopPropagation();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
    } else if (KEYS[e.key] && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      KEYS[e.key]();
      redraw(true);
    } else if (!box.contains(e.target)) e.stopPropagation();
  };
  box.addEventListener("keydown", (e) => e.stopPropagation()); // keep app shortcuts (n, /) out

  // ---------- open / close ----------
  const ro = new ResizeObserver(() => {
    size = { w: stage.clientWidth, h: stage.clientHeight };
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const b = stage.getBoundingClientRect();
    controls = [...stage.querySelectorAll(".cm-gizmo, .cm-zoom")].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - b.left - 4, y: r.top - b.top - 4, w: r.width + 8, h: r.height + 8 };
    });
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!touched) {
      if (picked.length === 2) go(pairView()); // the footer grew: keep easing to the new fit
      else if (!moving) view = homeView();
    }
    draw(true);
  });
  function close() {
    openMap = null;
    stop();
    cancelAnimationFrame(queued);
    clearTimeout(wheelEnd);
    ro.disconnect();
    document.removeEventListener("keydown", onKey, true);
    wrap.remove();
    if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true });
  }

  openMap = close;
  document.addEventListener("keydown", onKey, true);
  document.body.append(wrap);
  ro.observe(stage);
  refresh();
  closeBtn.focus({ preventScroll: true });
}
