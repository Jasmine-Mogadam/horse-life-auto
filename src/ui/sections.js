// Main column sections: progress, top pairs, missing, stable.
import { BODY_PARTS } from "../core/schema.js";
import { update } from "../core/store.js";
import { h, icon, swatch, colorChip, genderIcon, pct, mount, add } from "./dom.js";
import { ctx, S, activeTarget, horseById, horseName, pairId, settings } from "./ctx.js";
import { deltaLabel, norm } from "./color-util.js";
import { openHorseDrawer, openTargetDrawer, openClosest, deleteHorse } from "./drawers.js";
import { openColorMap } from "./color-map.js";
import { quickAdd } from "./queue.js";
import { uniqueText } from "./unique.js";
import { toast } from "./dom.js";
import { sortTraits } from "./deps.js";
import { undoWithToast } from "./settings.js";

const same = (a, b) => !!a && norm(a) === norm(b);
const SHORT = { "Coat Top": "Top", "Coat Bottom": "Bottom", Hair: "Hair", Hoof: "Hoof", Nose: "Nose", Sock: "Sock", Keratin: "Keratin", Paint: "Paint", Pattern: "Pattern" };
export const shortPart = (p) => SHORT[p] || p;

function sectionHead(title, ...extra) {
  return h("div.sec-head", h("h2", title), h("div.sec-tools", extra));
}

function emptyTarget() {
  return h("div.empty", h("p", "No target yet. Add the contest horse you want to match."), h("div.row", h("button.btn.primary", { type: "button", on: { click: () => quickAdd("target") } }, icon("target"), "Add target")));
}

/** Target color that opens the color map. */
const mapButton = (part, color, cls, ...kids) =>
  h("button.mapbtn", { type: "button", class: cls, title: `Color map: ${color}`, "aria-label": `${part} ${color}: open color map`, on: { click: () => openColorMap(part) } }, kids);
/** Covers the rest of a row, so the row keeps its own click next to the map button. */
const rowButton = (label, onClick) => h("button.rowbtn", { type: "button", title: label, "aria-label": label, on: { click: onClick } });

// ---------- progress ----------
export function renderProgress(el) {
  const { target, progress } = ctx.derived;
  if (!target) return mount(el, sectionHead("Progress"), emptyTarget());
  const rows = h("div.parts");
  for (const p of BODY_PARTS) {
    const want = target.colors?.[p];
    if (!want) {
      rows.append(h("div.prow.dim", h("span.pl", shortPart(p)), h("span.pt", "any color")));
      continue;
    }
    const info = progress?.parts?.[p] || {};
    const have = !!info.have;
    const closest = info.closest;
    const d = closest?.deltaE;
    const owner = info.bestHorseId ? horseName(info.bestHorseId) : "";
    rows.append(
      h(
        "div.prow",
        { class: have ? "ok" : "miss" },
        rowButton(`${p}: ${have ? `owned by ${owner}` : "show closest horses and pairs"}`, () => openClosest("part", p)),
        h("span.pl", shortPart(p)),
        mapButton(p, want, "pt", swatch(want, { size: "md" }), h("b", want)),
        h("span.pa", icon("chevron", 12)),
        h("span.pb", closest ? swatch(closest.name, { size: "md" }) : swatch("", { size: "md" }), h("span.pbn", closest ? closest.name : "none", owner ? h("small", owner) : null)),
        h("span.ps", { class: have ? "yes" : "no", "aria-label": have ? "owned" : "missing" }, have ? "✔" : "✖"),
        h("span.pd", have ? "" : isFinite(d) ? `ΔE ${d.toFixed(0)} · ${deltaLabel(d)}` : "")
      )
    );
  }
  const chips = h("div.chips.traits");
  for (const t of sortTraits(target.traits)) {
    const info = progress?.traits?.[t] || {};
    chips.append(
      h(
        "button.chip",
        { type: "button", class: info.have ? "have" : "need", title: info.have ? `Have: ${(info.horseIds || []).map(horseName).join(", ")}` : "Missing: show closest pairs", on: { click: () => openClosest("trait", t) } },
        info.have ? "✔ " : "✖ ",
        t
      )
    );
  }
  const ends = target.endsAt ? h("span.ends", { title: new Date(target.endsAt).toLocaleString() }, icon("timer", 12), " ", endsIn(target.endsAt)) : null;
  const best = progress?.bestHorseId ? horseById(progress.bestHorseId) : null;
  mount(
    el,
    sectionHead("Progress", ends, h("button.ibtn", { type: "button", title: "Edit target", "aria-label": "Edit target", on: { click: () => openTargetDrawer(target.id) } }, icon("edit", 14))),
    best ? h("p.sub", "Best single horse: ", h("b", best.name), " · ", pct(ctx.derived.scores.get(best.id))) : null,
    rows,
    (target.traits || []).length ? h("div.sub-h", "Traits") : null,
    chips
  );
}

function endsIn(ts) {
  const ms = ts - Date.now();
  if (ms <= 0) return "ended";
  const d = Math.floor(ms / 864e5), hh = Math.floor((ms % 864e5) / 36e5), mm = Math.floor((ms % 36e5) / 6e4);
  return d ? `${d}d ${hh}h` : `${hh}h ${mm}m`;
}

// ---------- pairs ----------
export function startBreeding(p) {
  const st = settings();
  update((s) => {
    s.breedingNow = { id: pairId(p), startedAt: Date.now(), durationMs: Math.max(1, +st.breedMinutes || 30) * 60000 };
  });
}

export function renderPairs(el) {
  const { target, pairs } = ctx.derived;
  if (!target) return mount(el);
  const s = S();
  const head = sectionHead(`Top ${Math.min(5, pairs.length) || ""} pairs`.replace("  ", " "));
  if (!pairs.length) {
    const mares = s.horses.filter((x) => x.status !== "sold" && x.gender !== "Stallion").length;
    const stallions = s.horses.filter((x) => x.status !== "sold" && x.gender === "Stallion").length;
    return mount(el, head, h("p.empty", mares && stallions ? "No pairs scored yet." : `Need at least one mare and one stallion (have ${mares} ♀, ${stallions} ♂).`));
  }
  const list = h("div.pairs");
  pairs.slice(0, 5).forEach((p, i) => list.append(pairCard(p, i, target)));
  mount(el, head, list);
}

function pairCard(p, i, target) {
  const id = pairId(p);
  const open = ctx.ui.expandedPairs.has(id);
  const pinned = S().breedingNow?.id === id;
  const toggle = () => {
    open ? ctx.ui.expandedPairs.delete(id) : ctx.ui.expandedPairs.add(id);
    ctx.refresh(true);
  };
  const card = h("article.pair", { class: (open ? "open" : "") + (pinned ? " pinned" : "") });
  add(card, 
    h(
      "button.pair-head",
      { type: "button", "aria-expanded": open ? "true" : "false", on: { click: toggle } },
      h("span.rank", "#" + (i + 1)),
      h("span.names", h("span.f", "♀ ", horseName(p.mareId)), h("span.x", "×"), h("span.m", "♂ ", horseName(p.stallionId))),
      h("span.exp", { title: "Expected % of target matched by a foal" }, pct(p.expectedPercent)),
      icon("chevron", 14)
    ),
    (p.unlocks || []).length || p.pNewHit
      ? h(
          "div.badges",
          p.pNewHit ? h("span.badge.new", { title: "Chance the foal has at least one thing you don't own yet" }, icon("sparkle", 11), " ", pct(p.pNewHit * 100), " new") : null,
          (p.unlocks || []).slice(0, 6).map((u) => h("span.badge", { title: "Could unlock" }, BODY_PARTS.includes(u) ? shortPart(u) + " " + (target.colors[u] || "") : u))
        )
      : null
  );
  if (open) {
    const grid = h("div.pp-grid");
    for (const part of BODY_PARTS) {
      const want = target.colors?.[part];
      const dist = (p.perPart?.[part] || []).slice(0, 3);
      grid.append(
        h(
          "div.pp-row",
          { class: want ? "" : "dim" },
          h("span.pl", shortPart(part)),
          h("span.pw", want ? mapButton(part, want, "", swatch(want, { size: "sm", title: "Target: " + want })) : h("span.any", "any")),
          h("span.pc", dist.length ? dist.map((d) => h("span.pcw", { class: same(d.color, want) ? "hit" : "" }, colorChip(d.color, `${d.color} ${Math.round(d.p * 100)}%`))) : h("small.muted", "unknown parent color"))
        )
      );
    }
    const traitRows = sortTraits(target.traits).map((t) => {
      const v = p.perTrait?.[t] ?? 0;
      return h("div.pt-row", h("span", t), h("span.bar", h("i", { style: { width: Math.round(v * 100) + "%" } })), h("b", Math.round(v * 100) + "%"));
    });
    add(card, h("div.pair-body", grid, traitRows.length ? h("div.pt-list", traitRows) : null));
  }
  add(card, 
    h(
      "div.pair-foot",
      pinned
        ? h("span.pinned-tag", icon("timer", 12), " breeding now")
        : h("button.btn.sm", { type: "button", on: { click: () => startBreeding(p) } }, icon("heart", 13), "Breeding now"),
      h("button.btn.sm.ghost", { type: "button", on: { click: () => openHorseDrawer(p.mareId) } }, "Mare"),
      h("button.btn.sm.ghost", { type: "button", on: { click: () => openHorseDrawer(p.stallionId) } }, "Stallion")
    )
  );
  return card;
}

// ---------- missing ----------
function stepLabel(st) {
  if (!st || typeof st !== "object") return String(st ?? "");
  return h("span.step", swatch(st.p1, { size: "xs" }), " ", st.p1, " + ", swatch(st.p2, { size: "xs" }), " ", st.p2, st.child ? [" → ", swatch(st.child, { size: "xs" }), " ", st.child] : null);
}

export function pathLabel(path) {
  if (path == null) return "";
  if (typeof path === "string") return path;
  if (Array.isArray(path)) return h("span.path", path.map((x, i) => [i ? " → " : "", pathLabel(x)]));
  if (Array.isArray(path.steps)) {
    const tot = typeof path.p === "number" ? h("b", ` ${(path.p * 100).toFixed(path.p < 0.1 ? 1 : 0)}%`) : null;
    return h("span.path", path.steps.map((st, i) => [i ? h("span.muted", " ⇒ ") : "", stepLabel(st)]), tot);
  }
  const p = typeof path.p === "number" ? ` ${Math.round(path.p * 100)}%` : typeof path.probability === "number" ? ` ${Math.round(path.probability * 100)}%` : "";
  if (path.mareId || path.stallionId) return h("span.path", horseName(path.mareId), " × ", horseName(path.stallionId), h("b", p));
  if (path.p1 || path.p2 || path.colors)
    return h("span.path", swatch(path.p1 || path.colors?.[0], { size: "xs" }), " ", path.p1 || path.colors?.[0], " + ", swatch(path.p2 || path.colors?.[1], { size: "xs" }), " ", path.p2 || path.colors?.[1], path.source ? h("small.muted", ` (${path.source})`) : null, h("b", p));
  if (path.label) return path.label + p;
  return JSON.stringify(path).slice(0, 80);
}

export function renderMissing(el) {
  const { target, missing } = ctx.derived;
  if (!target || !missing) return mount(el);
  const colors = missing.colors || [];
  const traits = missing.traits || [];
  if (!colors.length && !traits.length) return mount(el, sectionHead("Missing"), h("p.empty.good", "Nothing missing: every color and trait exists in your stable."));
  const list = h("div.miss");
  for (const c of colors) {
    list.append(
      h(
        "div.miss-row",
        rowButton(`${c.part}: show closest horses and pairs`, () => openClosest("part", c.part)),
        h("span.pl", shortPart(c.part)),
        mapButton(c.part, c.color, "mc", swatch(c.color, { size: "md" }), h("b", c.color)),
        h("span.paths", (c.paths || []).length ? (c.paths || []).slice(0, 2).map((x) => h("span.pth", pathLabel(x))) : h("small.muted", "no known path yet: record color-tool results"))
      )
    );
  }
  mount(
    el,
    sectionHead("Missing", h("span.count", colors.length + traits.length)),
    list,
    traits.length ? h("div.chips.traits", sortTraits(traits).map((t) => h("button.chip.need", { type: "button", on: { click: () => openClosest("trait", t) } }, "✖ ", t))) : null
  );
}

// ---------- stable ----------
export function buildStableShell(el) {
  const search = h("input#stable-search.inp", { type: "search", placeholder: "Search stable  ( / )", "aria-label": "Search stable", value: ctx.ui.stableQuery });
  search.addEventListener("input", () => {
    ctx.ui.stableQuery = search.value;
    renderStableList();
  });
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && search.value) {
      e.stopPropagation();
      search.value = ctx.ui.stableQuery = "";
      renderStableList();
    }
  });
  const filters = h("div.seg", { role: "group", "aria-label": "Filter" });
  for (const [k, label] of [["all", "All"], ["Mare", "♀"], ["Stallion", "♂"]]) {
    filters.append(h("button", { type: "button", dataset: { f: k }, "aria-pressed": ctx.ui.stableFilter === k ? "true" : "false", on: { click: () => { ctx.ui.stableFilter = k; renderStableList(); } } }, label));
  }
  const sort = h("select.inp.sm", { "aria-label": "Sort", on: { change: (e) => { ctx.ui.stableSort = e.target.value; renderStableList(); } } }, h("option", { value: "pct" }, "Best %"), h("option", { value: "name" }, "Name"), h("option", { value: "new" }, "Newest"));
  sort.value = ctx.ui.stableSort;
  const count = h("span.count#stable-count");
  mount(
    el,
    sectionHead("Stable", count, h("button.ibtn", { type: "button", title: "Add horse from screen (n)", "aria-label": "Add horse", on: { click: () => quickAdd("horse") } }, icon("plus", 15))),
    h("div.stable-tools", h("div.search", icon("search", 14), search), filters, sort),
    h("div#release"),
    h("div.hcards#stable-list")
  );
}

export function renderStableList() {
  const listEl = document.getElementById("stable-list");
  if (!listEl) return;
  const { target, scores, releasable } = ctx.derived;
  const s = S();
  const q = norm(ctx.ui.stableQuery);
  const f = ctx.ui.stableFilter;
  document.querySelectorAll(".stable-tools .seg button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === f ? "true" : "false"));
  let hs = s.horses.filter((x) => f === "all" || x.gender === f);
  if (q) hs = hs.filter((x) => norm(x.name).includes(q) || Object.values(x.colors || {}).some((c) => norm(c).includes(q)) || (x.traits || []).some((t) => norm(t).includes(q)));
  const srt = ctx.ui.stableSort;
  hs.sort((a, b) => (srt === "name" ? a.name.localeCompare(b.name) : srt === "new" ? (b.createdAt || 0) - (a.createdAt || 0) : (scores.get(b.id) || 0) - (scores.get(a.id) || 0)));
  const unique = ctx.derived.unique || new Map();
  const relSet = new Set((releasable || []).filter((id) => !unique.has(id)));
  listEl.replaceChildren(
    ...hs.map((x) => {
      const sc = scores.get(x.id);
      const sws = BODY_PARTS.map((p) => {
        const hit = target?.colors?.[p] && same(x.colors?.[p], target.colors[p]);
        const el = swatch(x.colors?.[p], { size: "xs", title: `${p}: ${x.colors?.[p] || "unknown"}` });
        if (hit) el.classList.add("hit");
        return el;
      });
      const uniq = unique.get(x.id);
      return h(
        "button.hcard",
        { type: "button", class: (relSet.has(x.id) ? "rel" : "") + (x.review ? " needs-review" : ""), on: { click: () => openHorseDrawer(x.id) } },
        h(
          "span.hn",
          genderIcon(x.gender),
          h("b", x.name),
          uniq ? h("span.star", { title: uniqueText(uniq), "aria-label": uniqueText(uniq) }, "★") : null,
          x.review ? h("span.flag", { title: "Auto-added from a screenshot: check " + (x.review.fields || []).join(", ") }, "!") : null
        ),
        h("span.hsw", sws),
        h("span.ht", { title: (x.traits || []).join(", ") }, (x.traits || []).length + " tr"),
        h("span.hp", target && sc != null ? pct(sc) : "")
      );
    })
  );
  if (!hs.length) listEl.append(h("p.empty", s.horses.length ? "No horses match." : "Stable is empty. Open a horse in the game and tap + Horse (or press n)."));
  const cnt = document.getElementById("stable-count");
  if (cnt) cnt.textContent = `${s.horses.length} horses`;
  renderRelease();
}

function renderRelease() {
  const el = document.getElementById("release");
  if (!el) return;
  const unique = ctx.derived.unique || new Map();
  // starred horses (sole holders of something any target wants) are never suggested
  const ids = (ctx.derived.releasable || []).filter((id) => horseById(id) && !unique.has(id));
  if (!ids.length) return el.replaceChildren();
  const delAll = () => {
    const n = ids.length;
    update((s) => {
      s.horses = s.horses.filter((x) => !ids.includes(x.id));
    });
    toast(`Deleted ${n} horses`, "info", 5000, { label: "Undo", fn: undoWithToast });
  };
  mount(
    el,
    h(
      "details.release",
      h("summary", `Release suggestions (${ids.length})`, h("small.muted", " redundant for every target")),
      h("div.chips", ids.map((id) => h("span.chip.rel", horseName(id), h("button.mini", { type: "button", title: "Delete", "aria-label": "Delete " + horseName(id), on: { click: () => deleteHorse(id) } }, "delete")))),
      h("button.btn.sm.ghost", { type: "button", on: { click: delAll } }, "Delete all")
    )
  );
}
