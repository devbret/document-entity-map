export function initSetup(graph, { color, onLaunch }) {
  const allDocs = graph.nodes.filter((n) => n.type === "document");
  const allEnts = graph.nodes.filter((n) => n.type === "entity");

  const typeCounts = Array.from(
    d3
      .rollup(
        allEnts,
        (v) => v.length,
        (d) => d.entityType,
      )
      .entries(),
  ).sort((a, b) => b[1] - a[1]);

  d3.select("#setupSummary").text(
    `${allDocs.length.toLocaleString()} documents · ` +
      `${allEnts.length.toLocaleString()} entities across ` +
      `${typeCounts.length} types. Choose what to map.`,
  );

  const typeList = d3.select("#typeList");
  typeCounts.forEach(([type, n]) => {
    const row = typeList
      .append("label")
      .attr("class", "type-row")
      .attr("title", `${type} - ${graph.meta.entityTypes[type]}`);
    row
      .append("input")
      .attr("type", "checkbox")
      .attr("value", type)
      .property("checked", true);
    row.append("span").attr("class", "dot").style("color", color(type)).text("●");
    row.append("span").attr("class", "tname").text(type);
    row.append("span").attr("class", "count").text(n.toLocaleString());
  });

  const checkboxes = () => typeList.selectAll("input").nodes();
  const selectedTypes = () =>
    new Set(
      checkboxes()
        .filter((c) => c.checked)
        .map((c) => c.value),
    );
  const countInput = document.getElementById("count");
  const minDocsInput = document.getElementById("minDocs");
  const launchBtn = document.getElementById("launch");

  const minDocsValue = () => Math.max(1, +minDocsInput.value || 1);

  function refreshSetup() {
    const types = selectedTypes();
    const minDocs = minDocsValue();
    const matching = allEnts.filter(
      (e) => types.has(e.entityType) && e.docCount >= minDocs,
    ).length;
    countInput.max = matching || 1;
    if (+countInput.value > matching) countInput.value = matching;
    d3.select("#matchInfo").text(
      types.size === 0
        ? "Select at least one entity type."
        : matching === 0
          ? minDocs > 1
            ? "No entities match; lower the document minimum or add types."
            : "No entities of the selected types."
          : "",
    );
    launchBtn.disabled = types.size === 0 || matching === 0;
  }

  typeList.on("change", refreshSetup);
  countInput.addEventListener("input", refreshSetup);
  minDocsInput.addEventListener("input", refreshSetup);
  d3.select("#selectAll").on("click", () => {
    checkboxes().forEach((c) => (c.checked = true));
    refreshSetup();
  });
  d3.select("#clearAll").on("click", () => {
    checkboxes().forEach((c) => (c.checked = false));
    refreshSetup();
  });
  refreshSetup();

  launchBtn.addEventListener("click", () => {
    const types = selectedTypes();
    const minDocs = minDocsValue();
    const n = Math.max(1, +countInput.value || 1);
    const ents = allEnts
      .filter((e) => types.has(e.entityType) && e.docCount >= minDocs)
      .sort((a, b) => b.mentionCount - a.mentionCount)
      .slice(0, n);
    const entIds = new Set(ents.map((e) => e.id));
    const links = graph.links
      .filter((l) => entIds.has(l.target))
      .map((l) => ({ source: l.source, target: l.target, value: l.value }));
    const docIds = new Set(links.map((l) => l.source));
    const docs = allDocs.filter((d) => docIds.has(d.id));

    onLaunch(docs, ents, links);
  });
}
