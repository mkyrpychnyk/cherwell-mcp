import type { SchemaMap } from "./schema-map.js";

/**
 * Renders a schema map as one self-contained page. The Content-Security-Policy forbids every network
 * request, and schema text reaches the DOM only through textContent, never as markup.
 */
export function renderSchemaPage(map: SchemaMap): string {
  const data = JSON.stringify(map).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cherwell schema map</title>
<style>${STYLE}</style>
</head>
<body>
${BODY}
<script type="application/json" id="data">${data}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

const STYLE = String.raw`
:root { color-scheme:light dark; --bg:#f4f4f5; --panel:#fff; --card:#fff; --hover:#f7f7f8; --text:#18181b; --muted:#5f5f69; --line:#e4e4e7; --edge:#85858f;
  --control:#e6e6ea; --control-hover:#d9d9df; --raised:#fff; --accent:#1f5fe0; --soft:#e6eeff; --primary:#18181b; --on-primary:#fff;
  --orange:#b4310a; --orange-soft:#ffebe1; --blue:#1d56c9; --blue-soft:#e6eeff; --violet:#6d32c9; --violet-soft:#f1e9ff; --green:#0b6b45; --green-soft:#ddf6ea; }
@media (prefers-color-scheme:dark) { :root { --bg:#0a0a0b; --panel:#121214; --card:#18181b; --hover:#1f1f23; --text:#f4f4f5; --muted:#a1a1aa; --line:#2a2a2f; --edge:#74747f;
  --control:#2a2a30; --control-hover:#383840; --raised:#4a4a54; --accent:#7fb0ff; --soft:#1a2a4a; --primary:#f4f4f5; --on-primary:#111113;
  --orange:#ffa27a; --orange-soft:#3d2016; --blue:#93bbff; --blue-soft:#1a2a4a; --violet:#c9adff; --violet-soft:#2d2147; --green:#7ce0b1; --green-soft:#12352a; } }
* { box-sizing:border-box; } [hidden] { display:none !important; }
body { margin:0; height:100vh; display:grid; grid-template:auto 1fr / 280px 1fr; background:var(--bg); color:var(--text); font:14px/1.5 "Segoe UI Variable Text",Inter,system-ui,"Segoe UI",sans-serif; }
header { grid-column:1/-1; display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; padding:12px 20px; }
h1 { font-size:16px; font-weight:650; letter-spacing:-.01em; margin:0; } h2 { font-size:28px; line-height:1.2; font-weight:650; letter-spacing:-.025em; margin:0; overflow-wrap:anywhere; } h3 { font-size:14px; margin:22px 0 8px; }
.muted { color:var(--muted); } .push { margin-left:auto; } .nowrap { white-space:nowrap; } .code { color:var(--muted); font:13px/1.5 ui-monospace,Consolas,monospace; overflow-wrap:anywhere; }

button,input,select { font:inherit; color:inherit; background:var(--control); border:1px solid transparent; border-radius:9px; padding:6px 12px; }
input,select { border-color:var(--edge); } input[type=checkbox] { accent-color:var(--accent); }
button { font-weight:500; cursor:pointer; transition:background .12s; } button:hover { background:var(--control-hover); } :focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
[aria-pressed=true],[aria-current=true] { background:var(--soft); border-color:var(--accent); }
.primary { background:var(--primary); color:var(--on-primary); font-weight:600; padding:8px 16px; } .primary:hover { background:var(--primary); opacity:.88; }
.warn,.warn:hover { background:var(--orange-soft); color:var(--orange); }
.link,.link:hover { border:0; background:none; padding:0; color:var(--accent); font-weight:400; text-align:left; } .link:hover { text-decoration:underline; }
.toggle { display:inline-flex; flex-wrap:wrap; gap:2px; padding:3px; border-radius:12px; background:var(--control); } .toggle button { background:none; padding:5px 13px; } .toggle button:hover { background:var(--control-hover); }
.toggle button[aria-pressed=true] { background:var(--raised); border-color:var(--accent); box-shadow:0 1px 3px #0004; }
.tabs { display:flex; gap:20px; margin:22px 0 18px; border-bottom:1px solid var(--line); } .tabs button { padding:9px 0; border:0; border-bottom:2px solid transparent; border-radius:0; background:none; color:var(--muted); font-size:15px; }
.tabs button:hover { color:var(--text); } .tabs button[aria-pressed=true] { color:var(--text); border-color:var(--accent); font-weight:600; }

nav { overflow:auto; padding:14px 12px; } nav input { width:100%; margin-bottom:12px; padding:8px 12px; }
nav details { margin-bottom:6px; } nav summary { cursor:pointer; padding:8px; color:var(--muted); font-size:12px; font-weight:600; }
nav button { display:flex; justify-content:space-between; gap:8px; width:100%; padding:6px 10px; background:none; font-weight:400; text-align:left; } nav button:hover { background:var(--control); } nav button span:first-child { overflow-wrap:anywhere; }
nav button[aria-current=true] { background:var(--soft); color:var(--accent); font-weight:600; }
.leader { display:flex; } nav .leader .fold { flex:none; width:24px; padding:0; justify-content:center; align-items:center; font-size:15px; } nav .leader button:last-child { flex:1; } .members { margin-left:24px; padding-left:4px; border-left:1px solid var(--line); }

main { overflow:auto; min-width:0; background:var(--panel); border:solid var(--line); border-width:1px 0 0 1px; border-top-left-radius:16px; }
#object { max-width:1360px; padding:28px 32px 48px; } .title { display:flex; justify-content:space-between; align-items:center; gap:16px; } .title button { flex:none; }
.bar { display:flex; flex-wrap:wrap; gap:10px 16px; align-items:center; margin:0 0 14px; } label { display:inline-flex; gap:6px; align-items:center; } .chips { display:flex; flex-wrap:wrap; gap:6px 14px; }
.box { overflow:auto; border:1px solid var(--line); border-radius:14px; background:var(--card); }
table { width:100%; border-collapse:collapse; } th,td { padding:10px 16px; border-bottom:1px solid var(--line); text-align:left; vertical-align:top; } tr:last-child td { border-bottom:0; } tbody tr:hover td { background:var(--hover); }
th { color:var(--muted); font-size:12px; font-weight:500; white-space:nowrap; } td { overflow-wrap:anywhere; } td strong { font-weight:600; } .desc { max-width:75ch; color:var(--muted); }
.tag { display:inline-block; margin-right:4px; padding:1px 10px; border-radius:99px; background:var(--control); color:var(--muted); font-size:12px; font-weight:500; white-space:nowrap; }
.tag.required { background:var(--orange-soft); color:var(--orange); } .tag.validated { background:var(--blue-soft); color:var(--blue); } .tag.calculated { background:var(--violet-soft); color:var(--violet); } .tag.autofill { background:var(--green-soft); color:var(--green); }

#map { position:relative; height:100%; overflow:hidden; background:radial-gradient(var(--line) 1px,transparent 1.4px) 0 0/22px 22px; } #canvas { width:100%; height:100%; cursor:grab; touch-action:none; }
.tools { position:absolute; top:16px; left:16px; display:flex; flex-wrap:wrap; gap:8px; align-items:center; } .tools label { padding:6px 12px; border-radius:9px; background:var(--control); font-weight:500; }
#details { position:absolute; top:16px; right:16px; width:300px; max-height:calc(100% - 32px); padding:20px; border-radius:16px; box-shadow:0 12px 40px #0003; } #details h2 { font-size:19px; letter-spacing:-.015em; } #details ul { margin:6px 0 12px; padding-left:18px; }
svg { display:block; } svg text { fill:var(--text); font-size:12px; } svg .count { stroke:var(--card); stroke-width:5px; paint-order:stroke; }
svg .edge { fill:none; stroke:var(--muted); stroke-opacity:.7; } svg .edge.active { stroke:var(--accent); stroke-opacity:1; stroke-width:2; } svg .frame { fill:var(--hover); stroke:var(--edge); stroke-dasharray:4 4; }
svg .node rect { fill:var(--card); stroke:var(--line); stroke-width:1.5; } svg .node.major rect { stroke:var(--edge); } svg .node.outside rect { stroke-dasharray:4 3; } svg .node.known { cursor:pointer; } svg .node.known:hover rect { stroke:var(--accent); }
svg .node.current rect { fill:var(--primary); stroke:var(--primary); } svg .node.current text { fill:var(--on-primary); font-weight:600; } svg .faded { opacity:.12; } svg .edge.faded { opacity:.05; }
@media (max-width:760px) { body { grid-template:auto 35vh 1fr / 1fr; } main { border-left:0; border-radius:0; } #object { padding:20px 16px 32px; } }
`;

const BODY = `<header>
<h1>Cherwell schema map</h1><span class="muted" id="summary"></span>
<button id="failed" class="warn" hidden></button>
<span class="push"></span>
<button id="show-object" aria-pressed="true">Object</button><button id="show-map" aria-pressed="false">Map</button>
<button id="csv-all">Export all to CSV</button>
</header>
<nav aria-label="Business objects"><input id="search" type="search" placeholder="Find an object or field" aria-label="Find an object or field"><div id="list"></div></nav>
<main>
<section id="object">
<div class="title"><div><h2 id="name"></h2><span class="muted" id="counts"></span></div><button id="locate" class="primary">Show on map</button></div>
<div class="tabs"><button id="tab-fields">Fields</button><button id="tab-links">Relationships</button><button id="tab-steps">One-Steps</button></div>
<div id="pane-fields">
<div class="bar"><div class="toggle" id="show" role="group" aria-label="Fields to show"><button data-show="all">All</button><button data-show="required">Required</button><button data-show="editable">Editable</button><button data-show="calculated">Calculated</button><button data-show="validated" title="Cherwell checks the value">Validated</button></div><label>Type <select id="type"></select></label><label id="group-label">Group <select id="group"></select></label><span class="muted" id="shown"></span><button class="push" id="csv">Export CSV</button></div>
<div class="box"><table><thead><tr><th>Field</th><th>Code</th><th id="group-head">Group</th><th>Type</th><th>Properties</th></tr></thead><tbody id="fields"></tbody></table></div>
</div>
<div id="pane-steps" hidden>
<p class="muted" id="steps-note"></p>
<div id="steps-list"><div class="bar"><button class="push" id="steps-csv">Export CSV</button></div>
<div class="box"><table><thead><tr><th>One-Step</th><th>Scope</th><th>Folder</th></tr></thead><tbody id="steps"></tbody></table></div></div>
</div>
<div id="pane-links" hidden>
<div class="box" id="neighbors"></div>
<div id="lookups" hidden><h3>Lookups</h3><div class="chips" id="lookup-list"></div></div>
<h3>All relationships</h3>
<div class="box"><table><thead><tr><th>Relationship</th><th>Cardinality</th><th>Target</th></tr></thead><tbody id="relationships"></tbody></table></div>
</div>
</section>
<section id="map" hidden>
<svg id="canvas" role="img" aria-label="Map of all business objects. The list on the left offers the same objects."></svg>
<div class="tools"><button id="fit">Fit</button><button id="zoom-in" aria-label="Zoom in">+</button><button id="zoom-out" aria-label="Zoom out">−</button><label title="Shown around the selected object"><input type="checkbox" id="kind-supporting"> Supporting</label><label title="Shown around the selected object"><input type="checkbox" id="kind-lookup"> Lookups</label><span class="muted" id="hint" hidden>Select an object to see what is linked to it</span><label id="outside-label" hidden><input type="checkbox" id="outside"> Not included in this file</label></div>
<div id="details" class="box" hidden></div>
</section>
</main>`;

// Plain browser code: no backticks or template placeholders, so it can live inside a raw string.
const SCRIPT = String.raw`
"use strict";
(function () {
  var data = JSON.parse(document.getElementById("data").textContent);
  var byId = new Map(data.objects.map(function (o) { return [o.id, o]; }));
  var KINDS = [["major", "Major"], ["supporting", "Supporting"], ["lookup", "Lookup"], ["other", "Other"]];
  var current = data.objects.find(function (o) { return o.kind === "major"; }) || data.objects[0];
  var pane = "fields", showing = "all";
  var selected = null;
  var view = { x: 0, y: 0, k: 1 };
  var layout = null;
  var expandedGroups = new Set(), unfolded = new Set(), members = new Map();
  data.objects.forEach(function (o) { if (byId.has(o.parent)) members.set(o.parent, (members.get(o.parent) || []).concat(o)); });
  var opened = new Set([current ? current.kind : "major"]);

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, children) { return build(document.createElement(tag), attrs, children); }
  function svg(tag, attrs, children) { return build(document.createElementNS("http://www.w3.org/2000/svg", tag), attrs, children); }
  function build(node, attrs, children) {
    Object.keys(attrs || {}).forEach(function (key) {
      if (key.slice(0, 2) === "on") node.addEventListener(key.slice(2), attrs[key]);
      else node.setAttribute(key, attrs[key]);
    });
    [].concat(children === undefined ? [] : children).forEach(function (child) { node.append(child); });
    return node;
  }
  function cut(text, max) { return text.length > max ? text.slice(0, max - 1) + "…" : text; }
  function count(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function query() { return $("search").value.trim().toLowerCase(); }
  function hits(field, q) { return (field.name + "\n" + field.displayName).toLowerCase().includes(q); }
  function open(id) { location.hash = "o=" + encodeURIComponent(id); }

  function membersOf(o) { return members.get(o.id) || []; }
  function rootOf(o) { while (byId.has(o.parent)) o = byId.get(o.parent); return o; }

  function renderList() {
    var q = query();
    var items = data.objects.map(function (o) {
      return { o: o, named: o.name.toLowerCase().includes(q), fields: q ? o.fields.filter(function (f) { return hits(f, q); }).length : 0 };
    }).filter(function (item) { return item.named || item.fields; });
    var found = new Map(items.map(function (item) { return [item.o.id, item]; }));
    // A group leader stays visible while any of its members match.
    function shown(o) { return found.has(o.id) || membersOf(o).some(shown); }
    function holdsCurrent(o) { return membersOf(o).some(function (m) { return m === current || holdsCurrent(m); }); }
    function row(o) {
      var item = found.get(o.id), members = membersOf(o).filter(shown);
      var note = item && item.fields ? count(item.fields, "field") : "";
      var button = el("button", { "aria-current": String(o === current), onclick: function () { open(o.id); } }, [el("span", {}, o.name), el("span", { class: "muted nowrap" }, note || (members.length ? String(members.length) : ""))]);
      if (!members.length) return button;
      var expanded = !!q || holdsCurrent(o) || unfolded.has(o.id);
      var toggle = el("button", { class: "fold", "aria-expanded": String(expanded), "aria-label": "Members of " + o.name, onclick: function () { if (expanded) unfolded.delete(o.id); else unfolded.add(o.id); renderList(); } }, expanded ? "\u25be" : "\u25b8");
      toggle.disabled = !!q || holdsCurrent(o);
      return el("div", {}, [el("div", { class: "leader" }, [toggle, button])].concat(expanded ? [el("div", { class: "members" }, members.map(row))] : []));
    }
    var groups = KINDS.map(function (kind) {
      var roots = data.objects.filter(function (o) { return !byId.has(o.parent) && o.kind === kind[0] && shown(o); });
      if (!roots.length) return null;
      var total = items.filter(function (item) { return rootOf(item.o).kind === kind[0]; }).length;
      var group = el("details", {}, [el("summary", {}, [kind[1] + " ", el("span", { class: "muted" }, String(total))])].concat(roots.map(row)));
      group.open = !!q || opened.has(kind[0]);
      group.addEventListener("toggle", function () { if (query()) return; if (group.open) opened.add(kind[0]); else opened.delete(kind[0]); });
      return group;
    }).filter(Boolean);
    $("list").replaceChildren.apply($("list"), groups.length ? groups : [el("p", { class: "muted" }, "Nothing found.")]);
  }

  // Several relationships can lead to the same object; the diagrams draw them as one line.
  function neighborsOf(o) {
    var found = new Map();
    function add(id, name, label) {
      if (!found.has(id)) found.set(id, { id: id, name: name, labels: [] });
      if (label && !found.get(id).labels.includes(label)) found.get(id).labels.push(label);
    }
    o.relationships.forEach(function (r) { add(r.target || r.targetName, r.targetName, r.cardinality); });
    // Links defined only on the other object are turned around, so every label reads from this object outwards.
    var own = new Set(found.keys());
    data.objects.forEach(function (other) {
      if (other !== o && !own.has(other.id)) other.relationships.forEach(function (r) {
        if (r.target === o.id) add(other.id, other.name, / → /.test(r.cardinality) ? r.cardinality.split(" → ").reverse().join(" → ") : r.cardinality);
      });
    });
    return Array.from(found.values()).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  function nodeBox(x, y, w, item, extra) {
    var known = byId.has(item.id);
    var attrs = { class: "node " + (known ? "known " + byId.get(item.id).kind : "outside") + (extra || ""), transform: "translate(" + x + "," + y + ")" };
    var node = svg("g", attrs, [svg("title", {}, item.name + (known ? "" : " (not in this map)")), svg("rect", { x: -w / 2, y: -15, width: w, height: 30, rx: 9 }), svg("text", { "text-anchor": "middle", y: 4 }, cut(item.name, Math.floor(w / 6.4) - (item.suffix || "").length) + (item.suffix || ""))]);
    return node;
  }

  function renderNeighbors() {
    var all = neighborsOf(current).filter(function (n) { return n.id !== current.id; });
    function isLookup(n) { return byId.has(n.id) && byId.get(n.id).kind === "lookup"; }
    var lookups = current.kind === "lookup" ? [] : all.filter(isLookup), items = all.filter(function (n) { return !lookups.includes(n); });
    $("lookups").hidden = !lookups.length;
    $("lookup-list").replaceChildren.apply($("lookup-list"), lookups.map(function (n) { return el("button", { class: "link", onclick: function () { open(n.id); } }, n.name); }));
    if (!items.length) { $("neighbors").replaceChildren(el("p", { class: "muted", style: "padding:0 12px" }, lookups.length ? "Related only to lookups." : "No related objects.")); return; }
    var left = items.filter(function (_, i) { return i % 2 === 1; }), right = items.filter(function (_, i) { return i % 2 === 0; });
    var rows = Math.max(left.length, right.length), height = Math.max(rows * 42 + 20, 90), mid = height / 2, w = 200;
    var root = svg("svg", { viewBox: "0 0 860 " + height, width: 860, height: height, style: "margin:auto", role: "group", "aria-label": "Objects related to " + current.name });
    var labels = []; // appended last, on top of the lines
    function side(list, x, edgeX, centerX) {
      list.forEach(function (n, i) {
        var y = mid + (i - (list.length - 1) / 2) * 42, bend = (edgeX + centerX) / 2;
        root.append(svg("path", { class: "edge", d: "M" + centerX + " " + mid + "C" + bend + " " + mid + "," + bend + " " + y + "," + edgeX + " " + y }));
        labels.push(svg("text", { class: "count", x: edgeX + (x < 430 ? 6 : -6), y: y - 5, "text-anchor": x < 430 ? "start" : "end" }, cut(n.labels.join(", "), 14)));
        var node = nodeBox(x, y, w, n);
        if (byId.has(n.id)) {
          node.setAttribute("tabindex", "0"); node.setAttribute("role", "link");
          node.addEventListener("click", function () { open(n.id); });
          node.addEventListener("keydown", function (e) { if (e.key === "Enter") open(n.id); });
        }
        root.append(node);
      });
    }
    side(left, 110, 210, 330); side(right, 750, 650, 530);
    root.append(nodeBox(430, mid, w, current, " current"));
    labels.forEach(function (label) { root.append(label); });
    $("neighbors").replaceChildren(root);
  }

  var SHOW = {
    all: function () { return true; },
    required: function (f) { return f.required; },
    editable: function (f) { return !f.readOnly && !f.calculated; },
    calculated: function (f) { return f.calculated || f.autoFill; },
    validated: function (f) { return f.validated; }
  };
  function label(f) { return f.displayName || f.name; }
  function visibleFields() {
    var q = query(), type = $("type").value, group = $("group").value, show = SHOW[showing];
    var narrow = q && !current.name.toLowerCase().includes(q) && current.fields.some(function (f) { return hits(f, q); });
    return current.fields.filter(function (f) {
      return (!narrow || hits(f, q)) && (!type || f.type === type) && (!group || f.category === group) && show(f);
    }).sort(function (a, b) { return b.required - a.required || label(a).localeCompare(label(b)); });
  }

  function renderFields() {
    var fields = visibleFields(), grouped = current.fields.some(function (f) { return f.category; });
    $("group-label").hidden = $("group-head").hidden = !grouped;
    $("show").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.show === showing)); });
    $("shown").textContent = fields.length + " of " + current.fields.length + " shown";
    $("fields").replaceChildren.apply($("fields"), fields.map(function (f) {
      var tags = [];
      if (f.required) tags.push(el("span", { class: "tag required" }, "required"));
      if (f.calculated) tags.push(el("span", { class: "tag calculated" }, "calculated"));
      if (f.autoFill) tags.push(el("span", { class: "tag autofill", title: "Cherwell fills the value in automatically" }, "auto-fill"));
      if (f.readOnly) tags.push(el("span", { class: "tag" }, "read-only"));
      if (f.validated) tags.push(el("span", { class: "tag validated", title: f.details || "Cherwell checks the value" }, "validated"));
      return el("tr", {}, [el("td", {}, el("strong", {}, label(f))), el("td", { class: "code" }, f.name), grouped ? el("td", {}, f.category) : null, el("td", { class: "nowrap" }, f.type + (f.size ? " (" + f.size + ")" : "")), el("td", {}, tags)].filter(Boolean));
    }));
  }

  // Keeps the chosen value when the next object has it too.
  function fillFilter(id, read) {
    var chosen = $(id).value, values = Array.from(new Set(current.fields.map(read).filter(Boolean))).sort();
    $(id).replaceChildren.apply($(id), [el("option", { value: "" }, "All")].concat(values.map(function (v) { return el("option", { value: v }, v); })));
    $(id).value = values.includes(chosen) ? chosen : "";
  }

  function renderObject() {
    $("name").textContent = current.name;
    $("counts").textContent = KINDS.find(function (k) { return k[0] === current.kind; })[1] + " object, " + current.fields.filter(function (f) { return f.required; }).length + " of " + count(current.fields.length, "field") + " required" + (byId.has(current.parent) ? ", member of " + byId.get(current.parent).name : "");
    $("tab-links").textContent = "Relationships (" + current.relationships.length + ")";
    $("tab-steps").textContent = "One-Steps (" + (current.oneStepsError ? "?" : current.oneSteps.length) + ")";
    $("steps-note").hidden = !!current.oneSteps.length; $("steps-list").hidden = !current.oneSteps.length;
    $("steps-note").textContent = current.oneStepsError ? "Could not be read: " + current.oneStepsError : "No One-Steps are visible to the account that built this file.";
    $("steps").replaceChildren.apply($("steps"), current.oneSteps.map(function (s) { return el("tr", { title: s.description }, [el("td", {}, el("strong", {}, s.name)), el("td", {}, s.scope), el("td", {}, s.folder)]); }));
    ["fields", "links", "steps"].forEach(function (name) { $("pane-" + name).hidden = pane !== name; $("tab-" + name).setAttribute("aria-pressed", String(pane === name)); });
    fillFilter("type", function (f) { return f.type; }); fillFilter("group", function (f) { return f.category; });
    $("relationships").replaceChildren.apply($("relationships"), current.relationships.map(function (r) {
      var target = byId.has(r.target) ? el("button", { class: "link", onclick: function () { open(r.target); } }, r.targetName) : r.targetName;
      return el("tr", {}, [el("td", {}, r.description && r.description !== r.name ? [r.name, el("div", { class: "desc" }, r.description)] : r.name), el("td", { class: "nowrap" }, r.cardinality), el("td", {}, target)]);
    }));
    renderNeighbors(); renderFields();
  }

  // Group members share one box with their leader until the group is expanded.
  function boxOf(o) {
    var box = o;
    for (var up = o; byId.has(up.parent);) { up = byId.get(up.parent); if (!expandedGroups.has(up.id)) box = up; }
    return box;
  }
  function contentOf(box) { return data.objects.filter(function (o) { return boxOf(o) === box; }); }
  function linkedTo(box) {
    var ids = new Set();
    contentOf(box).forEach(function (o) { neighborsOf(o).forEach(function (n) { if (byId.has(n.id)) ids.add(boxOf(byId.get(n.id)).id); }); });
    ids.delete(box.id);
    return ids;
  }
  // Selecting the leader of an expanded group stands for the whole group.
  function focusOf(id) {
    if (!expandedGroups.has(id)) return byId.has(id) ? [byId.get(id)] : [];
    return data.objects.filter(function (o) {
      if (boxOf(o) !== o) return false;
      for (var up = o; up; up = byId.get(up.parent)) if (up.id === id) return true;
      return false;
    });
  }
  function linkedToFocus(id) {
    var focus = focusOf(id), ids = new Set();
    focus.forEach(function (o) { linkedTo(o).forEach(function (other) { ids.add(other); }); });
    focus.forEach(function (o) { ids.delete(o.id); });
    return ids;
  }
  function setExpanded(leader, expand) {
    if (expand) expandedGroups.add(leader.id); else expandedGroups.delete(leader.id);
    selected = leader.id; renderMap();
  }

  // The map stays readable by showing supporting and lookup objects only around the selected object.
  // Without major objects in the file there is nothing to declutter, so everything is shown.
  function shownBoxes() {
    var hasMajor = data.objects.some(function (o) { return o.kind === "major"; });
    var near = linkedToFocus(selected), depends = false;
    function shown(o) {
      if (!hasMajor || o.kind === "major") return true;
      if (byId.has(o.parent) && shown(byId.get(o.parent))) return true;
      var visible = o.id === selected || near.has(o.id) && (o.kind === "lookup" ? $("kind-lookup").checked : $("kind-supporting").checked);
      depends = depends || visible;
      return visible;
    }
    var boxes = data.objects.filter(function (o) { return boxOf(o) === o && shown(o); });
    return { boxes: boxes, dependsOnSelection: depends };
  }
  function select(id) {
    selected = id;
    if ($("kind-supporting").checked || $("kind-lookup").checked || (layout && layout.partial)) renderMap(); else highlight();
  }

  function graph() {
    var nodes = new Map(), edges = new Map(), outside = $("outside").checked;
    var shown = shownBoxes();
    shown.boxes.forEach(function (o) { var inside = contentOf(o).length - 1; nodes.set(o.id, { id: o.id, name: o.name, cluster: rootOf(o).id, suffix: inside ? " (" + inside + ")" : "" }); });
    data.objects.forEach(function (o) {
      var from = boxOf(o).id;
      if (!nodes.has(from)) return;
      o.relationships.forEach(function (r) {
        var target = byId.has(r.target) ? boxOf(byId.get(r.target)).id : r.target || r.targetName;
        if (!nodes.has(target)) { if (!outside || byId.has(target)) return; nodes.set(target, { id: target, name: r.targetName, cluster: target }); }
        // Links inside an expanded group would run behind its boxes; the object view lists them.
        if (nodes.get(target).cluster === nodes.get(from).cluster) return;
        edges.set([from, target].sort().join("|"), { a: nodes.get(from), b: nodes.get(target) });
      });
    });
    return { partial: shown.dependsOnSelection, nodes: Array.from(nodes.values()), edges: Array.from(edges.values()) };
  }

  // An expanded group is laid out as one block: the leader on top, its members in columns below.
  function blocksOf(g) {
    var blocks = new Map();
    g.nodes.forEach(function (n) { if (!blocks.has(n.cluster)) blocks.set(n.cluster, { items: [] }); n.block = blocks.get(n.cluster); if (n.id === n.cluster) n.block.items.unshift(n); else n.block.items.push(n); });
    blocks.forEach(function (b) {
      var members = b.items.length - 1, columns = Math.ceil(members / 24) || 1, rows = Math.ceil(members / columns);
      b.width = columns * 170; b.height = (rows + 1) * 42;
      b.items.forEach(function (n, i) {
        n.dx0 = i ? ((i - 1) % columns - (columns - 1) / 2) * 170 : 0;
        n.dy0 = (i ? Math.floor((i - 1) / columns) + 1 : 0) * 42 - rows * 21;
      });
    });
    return Array.from(blocks.values());
  }

  function arrange(map) {
    map.blocks = blocksOf(map);
    var grouped = Array.from(expandedGroups).reverse().map(function (id) { return map.blocks.find(function (b) { return b.items.length > 1 && b.items.some(function (n) { return n.id === id; }); }); });
    map.main = grouped.find(Boolean);
    if (map.main) surround(map); else spread({ nodes: map.blocks, edges: map.edges.map(function (e) { return { a: e.a.block, b: e.b.block }; }) });
    map.nodes.forEach(function (n) { n.x = n.block.x + n.dx0; n.y = n.block.y + n.dy0; });
    return map;
  }

  // Puts the most recently expanded group in the middle and everything linked to it in columns on both sides,
  // each object near the members it is linked to. Objects without links to the group go below.
  function surround(map) {
    var main = map.main, sides = [{ sign: -1, height: 0, blocks: [] }, { sign: 1, height: 0, blocks: [] }], rest = [];
    main.x = main.y = 0;
    map.blocks.forEach(function (b) { b.pulls = []; });
    map.edges.forEach(function (e) { if (e.a.block === main) e.b.block.pulls.push(e.a.dy0); if (e.b.block === main) e.a.block.pulls.push(e.b.dy0); });
    map.blocks.forEach(function (b) { if (b !== main) { if (b.pulls.length) b.pull = b.pulls.reduce(function (x, y) { return x + y; }) / b.pulls.length; else rest.push(b); } });
    map.blocks.filter(function (b) { return b !== main && b.pulls.length; }).sort(function (a, b) { return a.pull - b.pull; }).forEach(function (b) {
      var side = sides[1].height < sides[0].height ? sides[1] : sides[0];
      side.blocks.push(b); side.height += b.height + 12;
    });
    sides.forEach(function (side) {
      var widest = Math.max.apply(null, side.blocks.map(function (b) { return b.width; }).concat(170)), y = -side.height / 2;
      side.blocks.forEach(function (b) { b.x = side.sign * (main.width / 2 + 190 + widest / 2); b.y = y + b.height / 2; y += b.height + 12; });
    });
    var bottom = Math.max(main.height, sides[0].height, sides[1].height) / 2 + 40, x = 0, tallest = 0, limit = main.width + 720;
    rest.forEach(function (b) {
      if (x && x + b.width > limit) { x = 0; bottom += tallest + 12; tallest = 0; }
      b.x = x + b.width / 2 - limit / 2; b.y = bottom + b.height / 2; x += b.width + 12; tallest = Math.max(tallest, b.height);
    });
  }

  // Lays the graph out from several starting points and keeps the clearest result.
  // Nothing here is random, so the same schema always produces the same picture.
  function spread(g) {
    var n = g.nodes.length, starts = n <= 20 ? 120 : n <= 40 ? 40 : n <= 80 ? 8 : 1, best = null;
    for (var start = 0; start < starts; start++) {
      settle(g, start);
      var score = starts > 1 ? clutter(g) : 0;
      if (!best || score < best.score) best = { score: score, at: g.nodes.map(function (p) { return [p.x, p.y]; }) };
    }
    if (best) g.nodes.forEach(function (p, i) { p.x = best.at[i][0]; p.y = best.at[i][1]; });
  }
  // Force layout with horizontal distances shrunk, because boxes are wide and so are screens.
  function settle(g, start) {
    var n = g.nodes.length, ideal = 125, wide = 1.8, radius = ideal * Math.sqrt(n) / 1.6;
    g.nodes.forEach(function (node, i) { var a = i * 2.39996 * (1 + start * 0.37) + start, r = radius * Math.sqrt((i + 0.5) / n); node.x = Math.cos(a) * r; node.y = Math.sin(a) * r; });
    var rounds = n > 250 ? 120 : 250;
    for (var step = 0; step < rounds; step++) {
      var heat = 40 * (1 - step / rounds) + 0.5;
      g.nodes.forEach(function (p) { p.dx = -p.x * 0.25; p.dy = -p.y * 0.35; });
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        var p = g.nodes[i], q = g.nodes[j], dx = p.x - q.x, dy = p.y - q.y, f = ideal * ideal / (dx * dx + dy * dy + 1);
        p.dx += dx * f; p.dy += dy * f; q.dx -= dx * f; q.dy -= dy * f;
      }
      g.edges.forEach(function (e) { var dx = e.b.x - e.a.x, dy = e.b.y - e.a.y, f = Math.hypot(dx, dy) / ideal; e.a.dx += dx * f; e.a.dy += dy * f; e.b.dx -= dx * f; e.b.dy -= dy * f; });
      g.nodes.forEach(function (p) { var len = Math.hypot(p.dx, p.dy) || 1, move = Math.min(len, heat); p.x += p.dx / len * move; p.y += p.dy / len * move; });
    }
    g.nodes.forEach(function (p) { p.x *= wide; });
    for (var pass = 0; pass < 80; pass++) {
      var moved = false;
      for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) {
        var s = g.nodes[a], t = g.nodes[b], ox = 175 - Math.abs(s.x - t.x), oy = 54 - Math.abs(s.y - t.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (oy < ox) { var sy = (s.y < t.y ? -1 : 1) * oy / 2; s.y += sy; t.y -= sy; } else { var sx = (s.x < t.x ? -1 : 1) * ox / 2; s.x += sx; t.x -= sx; }
      }
      if (!moved) break;
    }
  }
  // Counts crossing links and, more heavily, links that run behind a box they do not belong to.
  function clutter(g) {
    var score = 0;
    function side(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
    function cross(a, b, c, d) { return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0; }
    g.edges.forEach(function (e, i) {
      for (var j = i + 1; j < g.edges.length; j++) if (cross(e.a, e.b, g.edges[j].a, g.edges[j].b)) score += 1;
      g.nodes.forEach(function (n) {
        if (n === e.a || n === e.b) return;
        var x0 = n.x - 85, x1 = n.x + 85, y0 = n.y - 22, y1 = n.y + 22;
        if (cross(e.a, e.b, { x: x0, y: y0 }, { x: x1, y: y1 }) || cross(e.a, e.b, { x: x0, y: y1 }, { x: x1, y: y0 })) score += 5;
      });
    });
    var ys = g.nodes.map(function (n) { return n.y; }), xs = g.nodes.map(function (n) { return n.x; });
    return score + (Math.max.apply(null, xs) - Math.min.apply(null, xs) + 2 * (Math.max.apply(null, ys) - Math.min.apply(null, ys))) / 1000;
  }

  function place() { var g = $("canvas").firstChild; if (g) g.setAttribute("transform", "translate(" + view.x + "," + view.y + ") scale(" + view.k + ")"); }
  function fit() {
    var box = $("canvas").getBoundingClientRect();
    if (!layout || !layout.nodes.length || !box.width) return;
    var xs = layout.nodes.map(function (n) { return n.x; }), ys = layout.nodes.map(function (n) { return n.y; });
    var x0 = Math.min.apply(null, xs) - 90, x1 = Math.max.apply(null, xs) + 90, y0 = Math.min.apply(null, ys) - 30, y1 = Math.max.apply(null, ys) + 30, top = 56;
    // Keep boxes from hiding under the details panel when there is room beside it.
    var free = box.width - (!$("details").hidden && box.width > 700 ? 316 : 0);
    view.k = Math.min(free / (x1 - x0), (box.height - top) / (y1 - y0), 1.4);
    view.x = free / 2 - (x0 + x1) / 2 * view.k; view.y = top + (box.height - top) / 2 - (y0 + y1) / 2 * view.k;
    place();
  }
  function zoom(factor, cx, cy) { var k = Math.min(4, Math.max(0.05, view.k * factor)); view.x = cx - (cx - view.x) * k / view.k; view.y = cy - (cy - view.y) * k / view.k; view.k = k; place(); }
  function zoomCenter(factor) { var box = $("canvas").getBoundingClientRect(); zoom(factor, box.width / 2, box.height / 2); }

  // Links of the group in the middle run from side to side, so it stays clear which member they belong to.
  function edgePath(e) {
    if (layout.main && e.a.x === e.b.x) {
      // Both boxes are in the same side column: bow towards the middle instead of running behind the boxes between them.
      var inward = e.a.x < 0 ? 1 : -1, edge = e.a.x + inward * 75, bow = edge + inward * Math.min(120, 30 + Math.abs(e.a.y - e.b.y) / 4);
      return "M" + edge + "," + e.a.y + "C" + bow + "," + e.a.y + " " + bow + "," + e.b.y + " " + edge + "," + e.b.y;
    }
    if (e.a.block !== layout.main && e.b.block !== layout.main) return "M" + e.a.x + "," + e.a.y + "L" + e.b.x + "," + e.b.y;
    var left = e.a.x < e.b.x ? e.a : e.b, right = left === e.a ? e.b : e.a, x1 = left.x + 75, x2 = right.x - 75, middle = (x1 + x2) / 2;
    return "M" + x1 + "," + left.y + "C" + middle + "," + left.y + " " + middle + "," + right.y + " " + x2 + "," + right.y;
  }

  function renderMap() {
    layout = arrange(graph());
    var root = svg("g");
    layout.blocks.forEach(function (b) {
      if (b.items.length > 1) root.append(svg("rect", { class: "frame", x: b.x - b.width / 2 - 8, y: b.y - b.height / 2 - 8, width: b.width + 16, height: b.height + 16, rx: 16 }));
    });
    layout.edges.forEach(function (e) { e.line = svg("path", { class: "edge", d: edgePath(e) }); root.append(e.line); });
    layout.nodes.forEach(function (n) { n.box = nodeBox(n.x, n.y, 150, n); n.box.dataset.id = n.id; root.append(n.box);
      // Pointing at a member singles out its own links while the whole group is selected.
      n.box.addEventListener("pointerenter", function () { if (n.id !== selected && focusOf(selected).some(function (o) { return o.id === n.id; })) paint(new Set([n.id])); });
      n.box.addEventListener("pointerleave", function () { paint(focusIds()); });
    });
    $("canvas").replaceChildren(root);
    if (selected && !layout.nodes.some(function (n) { return n.id === selected; })) selected = null;
    highlight(); fit();
  }

  function focusIds() { var focus = focusOf(selected); return new Set(focus.length ? focus.map(function (o) { return o.id; }) : selected ? [selected] : []); }
  // Highlights the links of the given boxes and returns the boxes at their other ends.
  function paint(focus) {
    var near = new Set();
    layout.edges.forEach(function (e) {
      var on = focus.has(e.a.id) || focus.has(e.b.id);
      if (on) { near.add(e.a.id); near.add(e.b.id); }
      e.line.classList.toggle("active", on); e.line.classList.toggle("faded", !!selected && !on);
    });
    focus.forEach(function (id) { near.delete(id); });
    layout.nodes.forEach(function (n) { n.box.classList.toggle("faded", !!selected && !near.has(n.id) && !focus.has(n.id)); n.box.classList.toggle("current", n.id === selected); });
    return near;
  }

  function highlight() {
    var near = paint(focusIds());
    var o = byId.get(selected), node = layout.nodes.find(function (n) { return n.id === selected; });
    $("details").hidden = !node;
    $("hint").hidden = !!node || !($("kind-supporting").checked || $("kind-lookup").checked);
    if (!node) return;
    var parts = [el("h2", {}, o ? o.name : node.name)];
    if (o) {
      var required = o.fields.filter(function (f) { return f.required; });
      parts.push(el("p", { class: "muted" }, count(o.fields.length, "field") + ", " + count(near.size, "related object") + (expandedGroups.has(o.id) ? " outside the group" : "")));
      var drawn = new Set(layout.nodes.map(function (n) { return n.id; })), hidden = Array.from(linkedToFocus(o.id)).filter(function (id) { return !drawn.has(id); }).length;
      if (hidden) parts.push(el("p", { class: "muted" }, count(hidden, "more related object") + ": turn on Supporting or Lookups to see them"));
      if (membersOf(o).length) {
        var expand = !expandedGroups.has(o.id);
        parts.push(el("button", { id: "expand", onclick: function () { setExpanded(o, expand); } }, expand ? "Expand group on map" : "Collapse group on map"));
        parts.push(el("p", {}, el("strong", {}, count(membersOf(o).length, "group member"))), el("ul", {}, membersOf(o).map(function (m) { 
          var links = layout.edges.filter(function (e) { return e.a.id === m.id || e.b.id === m.id; }).length;
          return el("li", {}, [el("button", { class: "link", title: "Open relationships", onclick: function () { pane = "links"; open(m.id); } }, m.name), el("span", { class: "muted" }, expand ? "" : " " + count(links, "link"))]);
        })));
      }
      if (byId.has(o.parent)) parts.push(el("p", {}, el("button", { onclick: function () { setExpanded(byId.get(o.parent), false); } }, "Collapse into " + byId.get(o.parent).name)));
      parts.push(el("strong", {}, "Required fields"), el("ul", {}, required.length ? required.map(function (f) { return el("li", {}, label(f) + " (" + f.type + ")"); }) : [el("li", { class: "muted" }, "none")]));
      parts.push(el("button", { class: "primary", onclick: function () { open(o.id); } }, "Open object"));
    } else parts.push(el("p", { class: "muted" }, "This object is not included in this file."));
    $("details").replaceChildren.apply($("details"), parts);
  }

  function wireCanvas() {
    var canvas = $("canvas"), drag = null;
    canvas.addEventListener("pointerdown", function (e) { var node = e.target.closest(".node"); drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, id: node && node.dataset.id, moved: false }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", function (e) { if (!drag) return; var dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true; if (drag.moved) { view.x = drag.vx + dx; view.y = drag.vy + dy; place(); } });
    canvas.addEventListener("pointerup", function () { if (drag && !drag.moved) select(drag.id === selected ? null : drag.id || null); drag = null; });
    canvas.addEventListener("pointercancel", function () { drag = null; });
    canvas.addEventListener("wheel", function (e) { e.preventDefault(); var box = canvas.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - box.left, e.clientY - box.top); }, { passive: false });
  }

  // Spreadsheets run cells that start with these characters as formulas.
  function cell(value) { var text = String(value); if (/^[=+\-@\t\r]/.test(text)) text = "'" + text; return '"' + text.replace(/"/g, '""') + '"'; }
  var FIELD_HEAD = ["Object", "Kind", "Field", "Display name", "Group", "Type", "Size", "Required", "Read-only", "Calculated", "Auto-fill", "Validated", "Details", "Description", "Target field", "Mapping notes"];
  function toCsv(head, rows) {
    return "\ufeff" + [head].concat(rows).map(function (row) { return row.map(cell).join(","); }).join("\r\n") + "\r\n";
  }
  function fieldRows(o, fields) { return fields.map(function (f) { return [o.name, o.kind, f.name, f.displayName, f.category, f.type, f.size, f.required ? "yes" : "no", f.readOnly ? "yes" : "no", f.calculated ? "yes" : "no", f.autoFill ? "yes" : "no", f.validated ? "yes" : "no", f.details, f.description, "", ""]; }); }
  function download(name, head, rows) {
    var url = URL.createObjectURL(new Blob([toCsv(head, rows)], { type: "text/csv" }));
    el("a", { href: url, download: name.replace(/[\\/:*?"<>|]/g, "_") + ".csv" }).click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  function route() {
    var hash = location.hash.slice(1), onMap = hash === "map";
    if (hash.slice(0, 2) === "o=") current = byId.get(decodeURIComponent(hash.slice(2))) || current;
    if (current && !onMap) opened.add(rootOf(current).kind);
    $("object").hidden = onMap || !current; $("map").hidden = !onMap;
    $("show-object").setAttribute("aria-pressed", String(!onMap)); $("show-map").setAttribute("aria-pressed", String(onMap));
    renderList();
    if (onMap) { if (!layout) renderMap(); else fit(); } else if (current) { renderObject(); document.querySelector("main").scrollTop = 0; }
  }

  $("summary").textContent = data.host + " · " + new Date(data.generatedAt).toLocaleString() + " · " + count(data.objects.length, "object");
  if (data.failed.length) {
    $("failed").hidden = false; $("failed").textContent = count(data.failed.length, "object") + " could not be read";
    var list = el("div", { class: "box", style: "position:absolute;z-index:2;top:52px;left:16px;right:16px;max-height:50vh;padding:12px 16px", hidden: "" }, data.failed.map(function (f) { return el("p", {}, [el("strong", {}, f.businessObject + ": "), f.error]); }));
    document.body.append(list); $("failed").addEventListener("click", function () { list.hidden = !list.hidden; });
  }
  $("search").addEventListener("input", function () { renderList(); if (current) renderFields(); });
  $("type").addEventListener("change", renderFields); $("group").addEventListener("change", renderFields);
  $("show").addEventListener("click", function (e) { var chosen = e.target.closest("button"); if (chosen) { showing = chosen.dataset.show; renderFields(); } });
  ["kind-supporting", "kind-lookup", "outside"].forEach(function (id) { $(id).addEventListener("change", renderMap); });
  $("outside-label").hidden = !data.objects.some(function (o) { return o.relationships.some(function (r) { return !byId.has(r.target); }); });
  ["fields", "links", "steps"].forEach(function (name) { $("tab-" + name).addEventListener("click", function () { pane = name; renderObject(); }); }); $("fit").addEventListener("click", fit);
  $("zoom-in").addEventListener("click", function () { zoomCenter(1.3); }); $("zoom-out").addEventListener("click", function () { zoomCenter(1 / 1.3); });
  $("show-object").addEventListener("click", function () { if (current) open(current.id); }); $("show-map").addEventListener("click", function () { location.hash = "map"; });
  $("locate").addEventListener("click", function () {
    // A group member has a box of its own only while its group is expanded.
    for (var up = current; byId.has(up.parent);) { up = byId.get(up.parent); expandedGroups.add(up.id); }
    selected = current.id; layout = null; location.hash = "map";
  });
  $("csv").addEventListener("click", function () { download(current.name, FIELD_HEAD, fieldRows(current, visibleFields())); });
  $("steps-csv").addEventListener("click", function () {
    download(current.name + " One-Steps", ["Object", "One-Step", "Description", "Scope", "Folder"], current.oneSteps.map(function (s) { return [current.name, s.name, s.description, s.scope, s.folder]; }));
  });
  $("csv-all").addEventListener("click", function () { download("cherwell-schema", FIELD_HEAD, data.objects.flatMap(function (o) { return fieldRows(o, o.fields); })); });
  window.addEventListener("hashchange", route);
  wireCanvas(); route();
})();
`;
