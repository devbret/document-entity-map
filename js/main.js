import { initAnalysis } from "./analysis.js";
import { initView } from "./graph-view.js";
import { initSetup } from "./setup.js";
import { esc } from "./util.js";

const showLoadError = (msg) => {
  document.getElementById("setupSummary").textContent = msg;
};

if (typeof d3 === "undefined") {
  showLoadError(
    "Could not load the D3 library from the CDN. " +
      "Check your internet connection and reload.",
  );
  throw new Error("d3 is not available");
}

let graph;
try {
  graph = await d3.json("./output/graph.json");
} catch (err) {
  console.error(err);
  showLoadError(
    "Could not load output/graph.json. Run app.py to generate it, then " +
      "serve the repo root over http (e.g. python3 -m http.server) instead " +
      "of opening this file directly.",
  );
  throw err;
}

const allEnts = graph.nodes.filter((n) => n.type === "entity");

const color = d3
  .scaleOrdinal()
  .domain(Object.keys(graph.meta.entityTypes))
  .range([...d3.schemeCategory10, ...d3.schemeSet3]);

const entR = d3
  .scaleSqrt()
  .domain([1, d3.max(allEnts, (d) => d.mentionCount) || 1])
  .range([4, 22]);
const radius = (d) => (d.type === "document" ? 9 : entR(d.mentionCount));

const analysis = initAnalysis(graph, { color, esc });

const view = initView({ allEnts, color, esc, radius, analysis });

initSetup(graph, {
  color,
  onLaunch: (docs, ents, links) => {
    d3.select("#setup").classed("hidden", true);
    view.render([...docs, ...ents], links);
  },
});

d3.select("#settingsBtn").on("click", () =>
  d3.select("#setup").classed("hidden", false),
);
d3.select("#analysisBtn").on("click", () => analysis.open());
d3.select("#analysisBtnSetup").on("click", () => analysis.open());

window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (analysis.isOpen()) analysis.close();
  else view.clearPinned();
});
