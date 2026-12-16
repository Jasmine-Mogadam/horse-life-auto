// Searchable color combobox (palette, type-ahead, keyboard nav) and grouped trait picker.
import { h, icon, swatch } from "./dom.js";
import { getPalette, colorByName, findColor, getTraits, traitInfo, EXCLUSIVE, sortTraits } from "./deps.js";
import { norm } from "./color-util.js";
import { displayName } from "./fingerprint.js";

let seq = 0;
let openList = null; // currently open listbox (only one at a time)

function closeOpen() {
  openList?.close();
}
window.addEventListener("resize", closeOpen);
document.addEventListener("scroll", (e) => openList && !openList.contains(e.target) && openList.reposition(), true);

function rank(query) {
  const pal = getPalette();
  const q = norm(query);
  if (!q) return pal.slice().sort((a, b) => a.name.localeCompare(b.name));
  const starts = [], inc = [];
  for (const c of pal) {
    const n = norm(c.name);
    if (n.startsWith(q)) starts.push(c);
    else if (n.includes(q)) inc.push(c);
  }
  starts.sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
  const out = [...starts, ...inc];
  if (!out.length) {
    const f = findColor(query);
    if (f) out.push(f);
  }
  return out;
}

/**
 * Color combobox.
 * opts: { value, onChange(name), placeholder, allowEmpty=true, lowconf=false, label }
 */
export function colorPicker(opts = {}) {
  const id = "cb" + ++seq;
  let value = colorByName(opts.value)?.name || opts.value || "";
  let items = [], active = -1;

  const sw = swatch(value, { size: "md" });
  const input = h("input.cb-input", {
    type: "text",
    value,
    placeholder: opts.placeholder || (opts.allowEmpty === false ? "Color…" : "any"),
    role: "combobox",
    "aria-autocomplete": "list",
    "aria-expanded": "false",
    "aria-controls": id + "-list",
    "aria-label": opts.label || "Color",
    autocomplete: "off",
    spellcheck: "false",
  });
  const clear = h("button.cb-clear", { type: "button", title: "Clear", tabindex: "-1", "aria-label": "Clear color" }, icon("x", 12));
  const list = h("ul.cb-list", { id: id + "-list", role: "listbox" });
  const root = h("div.cbox", { class: opts.lowconf ? "lowconf" : "" }, sw, input, clear);

  function setSwatch(name) {
    const c = colorByName(name);
    sw.style.background = c ? c.hex : "";
    sw.classList.toggle("sw-empty", !c);
    sw.title = name || "unknown";
  }

  function render() {
    list.replaceChildren();
    items.slice(0, 120).forEach((c, i) => {
      const li = h("li.cb-opt", { role: "option", id: `${id}-o${i}`, "aria-selected": i === active ? "true" : "false", class: c.name === value ? "current" : "" }, swatch(c.name, { size: "sm" }), h("span", c.name));
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        commit(c.name);
        input.blur();
      });
      list.append(li);
    });
    if (!items.length) list.append(h("li.cb-empty", "No matching color"));
    input.setAttribute("aria-activedescendant", active >= 0 ? `${id}-o${active}` : "");
  }

  function reposition() {
    const r = input.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const height = Math.min(260, Math.max(below - 8, r.top - 8));
    Object.assign(list.style, { left: Math.max(4, r.left - 30) + "px", width: Math.max(200, r.width + 30) + "px", maxHeight: height + "px" });
    if (below < 160 && r.top > below) {
      list.style.top = "";
      list.style.bottom = window.innerHeight - r.top + 2 + "px";
    } else {
      list.style.bottom = "";
      list.style.top = r.bottom + 2 + "px";
    }
  }

  function open() {
    if (openList && openList !== list) closeOpen();
    items = rank(input.value === value ? "" : input.value);
    active = items.findIndex((c) => c.name === value);
    if (input.value !== value) active = items.length ? 0 : -1;
    render();
    document.body.append(list);
    reposition();
    openList = list;
    input.setAttribute("aria-expanded", "true");
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }
  list.close = () => {
    list.remove();
    if (openList === list) openList = null;
    input.setAttribute("aria-expanded", "false");
  };
  list.reposition = reposition;

  function commit(name) {
    const changed = name !== value;
    value = name;
    input.value = name;
    setSwatch(name);
    root.classList.remove("lowconf");
    if (changed) opts.onChange?.(name);
    list.close();
  }

  function move(d) {
    if (!list.isConnected) return open();
    if (!items.length) return;
    active = (active + d + items.length) % items.length;
    for (const li of list.children) li.setAttribute("aria-selected", "false");
    const li = list.children[active];
    li?.setAttribute("aria-selected", "true");
    li?.scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", li?.id || "");
  }

  input.addEventListener("focus", () => {
    input.select();
    open();
  });
  input.addEventListener("input", () => {
    items = rank(input.value);
    active = items.length ? 0 : -1;
    render();
    if (!list.isConnected) open();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (list.isConnected && items[active]) commit(items[active].name);
      else if (!input.value && opts.allowEmpty !== false) commit("");
      input.blur();
    } else if (e.key === "Escape") {
      if (list.isConnected) { e.stopPropagation(); input.value = value; list.close(); }
    }
  });
  input.addEventListener("blur", () => {
    const txt = input.value.trim();
    if (txt === value) return list.close();
    if (!txt && opts.allowEmpty !== false) return commit("");
    const c = findColor(txt);
    if (c) commit(c.name);
    else { input.value = value; list.close(); }
  });
  clear.addEventListener("click", () => commit(""));

  setSwatch(value);
  root.getValue = () => value;
  root.setValue = (v) => commit(colorByName(v)?.name || v || "");
  return root;
}

/**
 * Trait picker grouped by category. One-per-category for eyes/mane/tail.
 * opts: { value: string[], onChange(string[]), lowconf, highlight: string[] (e.g. target traits) }
 */
export function traitPicker(opts = {}) {
  let value = [...(opts.value || [])];
  const hl = new Set((opts.highlight || []).map(norm));
  const filter = h("input.tp-filter", { type: "search", placeholder: "Filter traits…", "aria-label": "Filter traits" });
  const body = h("div.tp-body");
  const count = h("span.tp-count");
  const root = h("div.tpick", { class: opts.lowconf ? "lowconf" : "" }, h("div.tp-head", filter, count), body);

  const has = (n) => value.some((v) => norm(v) === norm(n));

  function toggle(t) {
    if (has(t.name)) value = value.filter((v) => norm(v) !== norm(t.name));
    else {
      if (EXCLUSIVE.has(t.category)) value = value.filter((v) => traitInfo(v)?.category !== t.category);
      value.push(t.name);
    }
    root.classList.remove("lowconf");
    opts.onChange?.([...value]);
    render();
  }

  function render() {
    const q = norm(filter.value);
    body.replaceChildren();
    const groups = new Map();
    for (const t of sortTraits(getTraits())) {
      if (!groups.has(t.category)) groups.set(t.category, []);
      groups.get(t.category).push(t);
    }
    const unknown = value.filter((v) => !traitInfo(v)).map((name) => ({ name, category: "other" }));
    if (unknown.length) groups.set("other", unknown);
    for (const [cat, list] of groups) {
      const shown = list.filter((t) => !q || norm(t.name).includes(q) || norm(cat).includes(q));
      if (!shown.length) continue;
      const sel = list.filter((t) => has(t.name)).length;
      const g = h("div.tp-group", h("div.tp-cat", cat, EXCLUSIVE.has(cat) ? h("small", " · pick one") : null, sel ? h("span.tp-n", sel) : null));
      const chips = h("div.chips");
      for (const t of shown) {
        const on = has(t.name);
        chips.append(
          h("button.chip", { type: "button", class: (on ? "on" : "") + (hl.has(norm(t.name)) ? " want" : ""), "aria-pressed": on ? "true" : "false", title: t.inheritChance != null ? `inherit chance ${Math.round(t.inheritChance * 100)}%` : "", on: { click: () => toggle(t) } }, on ? icon("check", 11) : null, t.name)
        );
      }
      g.append(chips);
      body.append(g);
    }
    count.textContent = `${value.length} selected`;
  }
  filter.addEventListener("input", render);
  filter.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && filter.value) { e.stopPropagation(); filter.value = ""; render(); }
  });
  render();
  root.getValue = () => [...value];
  return root;
}

/** Simple <select> of horses. */
export function horseSelect(horses, { value = "", onChange, placeholder = "Choose…", label } = {}) {
  const s = h("select.inp", { "aria-label": label || placeholder }, h("option", { value: "" }, placeholder), horses.map((x) => h("option", { value: x.id, selected: x.id === value }, `${displayName(x, horses)} ${x.gender === "Stallion" ? "♂" : "♀"}`)));
  s.value = value;
  s.addEventListener("change", () => onChange?.(s.value));
  return s;
}
