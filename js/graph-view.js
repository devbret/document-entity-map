export function initView({ allEnts, color, esc, radius, analysis }) {
  const svg = d3.select("#graph");
  const tip = d3.select("#tip");
  const searchInput = document.getElementById("search");
  const searchHint = d3.select("#searchHint");
  const detailEl = document.getElementById("detail");

  let width = 0,
    height = 0;
  function size() {
    const r = svg.node().getBoundingClientRect();
    width = r.width;
    height = r.height;
    svg.attr("viewBox", [0, 0, width, height]);
  }

  let sim, node, link, neighbors, connections, nodeById, zoomBehavior;
  let hoverId = null;
  let pinnedId = null;

  function render(nodes, links) {
    size();
    if (sim) sim.stop();
    svg.selectAll("*").remove();
    hoverId = null;
    pinnedId = null;
    renderDetail();

    d3.select("#summary").text(
      `${nodes.filter((n) => n.type === "document").length} documents · ` +
        `${nodes.filter((n) => n.type === "entity").length} entities · ` +
        `${links.length} links shown`,
    );

    const legend = d3.select("#legend").html("");
    legend
      .append("div")
      .attr("class", "legend-row")
      .html('<span class="swatch doc-swatch"></span>Document');

    const hiddenTypes = new Set();
    function applyTypeVisibility() {
      node.style("display", (d) =>
        d.type === "entity" && hiddenTypes.has(d.entityType) ? "none" : null,
      );
      link.style("display", (d) =>
        hiddenTypes.has(d.target.entityType) ? "none" : null,
      );
    }

    Array.from(
      new Set(nodes.filter((n) => n.type === "entity").map((n) => n.entityType)),
    ).forEach((t) => {
      const row = legend.append("div").attr("class", "legend-row");
      row.append("span").attr("class", "swatch").style("background", color(t));
      row.append("span").text(t);
      row
        .append("input")
        .attr("type", "checkbox")
        .attr("class", "legend-check")
        .property("checked", true)
        .on("change", function () {
          if (this.checked) hiddenTypes.delete(t);
          else hiddenTypes.add(t);
          applyTypeVisibility();
        });
    });

    neighbors = new Map(nodes.map((n) => [n.id, new Set([n.id])]));
    connections = new Map(nodes.map((n) => [n.id, []]));
    nodeById = new Map(nodes.map((n) => [n.id, n]));
    links.forEach((l) => {
      neighbors.get(l.source).add(l.target);
      neighbors.get(l.target).add(l.source);
      connections.get(l.source).push({ id: l.target, value: l.value });
      connections.get(l.target).push({ id: l.source, value: l.value });
    });

    sim = d3
      .forceSimulation(nodes)
      .force(
        "link",
        d3
          .forceLink(links)
          .id((d) => d.id)
          .distance(160)
          .strength(0.3),
      )
      .force("charge", d3.forceManyBody().strength(-600))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force(
        "collide",
        d3.forceCollide().radius((d) => radius(d) + 10),
      );

    const root = svg.append("g");
    zoomBehavior = d3
      .zoom()
      .scaleExtent([0.2, 6])
      .on("zoom", (e) => root.attr("transform", e.transform));
    svg.call(zoomBehavior);

    link = root
      .append("g")
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("class", "link");

    node = root
      .append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("class", "node")
      .call(
        d3
          .drag()
          .on("start", (e, d) => {
            if (!e.active) sim.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on("drag", (e, d) => {
            d.fx = e.x;
            d.fy = e.y;
          })
          .on("end", (e, d) => {
            if (!e.active) sim.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          }),
      );

    node.each(function (d) {
      const g = d3.select(this);
      if (d.type === "document") {
        const s = 16;
        g.append("rect")
          .attr("x", -s / 2)
          .attr("y", -s / 2)
          .attr("width", s)
          .attr("height", s)
          .attr("rx", 2)
          .attr("fill", "#333")
          .attr("stroke", "#fff")
          .attr("stroke-width", 1.5);
      } else {
        g.append("circle")
          .attr("r", radius(d))
          .attr("fill", color(d.entityType))
          .attr("stroke", "#fff")
          .attr("stroke-width", 1);
      }
    });

    node
      .filter((d) => d.type === "document")
      .append("text")
      .attr("class", "doc-label")
      .attr("x", 11)
      .attr("y", 4)
      .text((d) => d.label);
    node
      .filter((d) => d.type === "entity")
      .append("text")
      .attr("class", "node-label")
      .attr("x", (d) => radius(d) + 3)
      .attr("y", 3)
      .text((d) => d.label);

    node
      .on("mouseover", (e, d) => {
        hoverId = d.id;
        applyHighlight();
      })
      .on("mousemove", (e, d) => {
        tip
          .style("opacity", 1)
          .style("left", e.clientX + 12 + "px")
          .style("top", e.clientY + 12 + "px")
          .html(
            d.type === "document"
              ? `<b>${esc(d.label)}</b><br>${d.format.toUpperCase()} document<br>` +
                  `${d.entityCount} entities · ${d.mentionCount} mentions`
              : `<b>${esc(d.label)}</b><br>${d.entityType} - ${d.entityTypeLabel}<br>` +
                  `in ${d.docCount} document(s) · ${d.mentionCount} mentions`,
          );
      })
      .on("mouseout", () => {
        tip.style("opacity", 0);
        hoverId = null;
        applyHighlight();
      })
      .on("click", (e, d) => {
        e.stopPropagation();
        setPinned(pinnedId === d.id ? null : d.id);
      });

    sim.on("tick", () => {
      link
        .attr("x1", (d) => d.source.x)
        .attr("y1", (d) => d.source.y)
        .attr("x2", (d) => d.target.x)
        .attr("y2", (d) => d.target.y);
      node.attr("transform", (d) => `translate(${d.x},${d.y})`);
    });

    applyHighlight();
  }

  function applyHighlight() {
    if (!node) return;
    node.classed("pinned", (d) => d.id === pinnedId);
    const focusId = hoverId || pinnedId;
    if (focusId) {
      const keep = neighbors.get(focusId);
      node.classed("faded", (d) => !keep.has(d.id));
      link.classed(
        "faded",
        (d) => !(keep.has(d.source.id) && keep.has(d.target.id)),
      );
      return;
    }
    const q = searchInput.value.trim().toLowerCase();
    const matches = (d) => d.label.toLowerCase().includes(q);
    node.classed("faded", (d) => q && !matches(d));
    link.classed("faded", (d) => q && !(matches(d.source) || matches(d.target)));
  }

  function updateSearchHint() {
    const q = searchInput.value.trim().toLowerCase();
    const onScreen =
      q && node ? node.data().some((d) => d.label.toLowerCase().includes(q)) : true;
    if (!q || onScreen) {
      searchHint.classed("hidden", true);
      return;
    }
    const inData = allEnts.filter((e) =>
      e.label.toLowerCase().includes(q),
    ).length;
    searchHint
      .classed("hidden", false)
      .text(
        inData === 0
          ? "No matches anywhere in the dataset."
          : `Not on screen - ${inData.toLocaleString()} entit` +
              `${inData === 1 ? "y" : "ies"} match in the full dataset. Browse all →`,
      )
      .on("click", () =>
        inData === 0 ? null : analysis.open("entities", { query: q }),
      );
  }

  function setPinned(id) {
    pinnedId = id;
    renderDetail();
    applyHighlight();
  }

  function renderDetail() {
    const d = pinnedId ? nodeById.get(pinnedId) : null;
    detailEl.classList.toggle("hidden", !d);
    if (!d) return;

    document.getElementById("detailTitle").textContent = d.label;
    document.getElementById("detailMeta").textContent =
      d.type === "document"
        ? `${d.format.toUpperCase()} document · ${d.mentionCount} mentions`
        : `${d.entityType} (${d.entityTypeLabel}) · ${d.mentionCount} mentions`;

    const actions = d3.select("#detailActions").html("");
    if (d.type === "entity")
      actions
        .append("button")
        .attr("class", "mini")
        .text("Co-occurring entities →")
        .on("click", () => analysis.open("cooc", { entityId: d.id }));
    else
      actions
        .append("button")
        .attr("class", "mini")
        .text("Compare with another document →")
        .on("click", () => analysis.open("compare", { docId: d.id }));

    const conns = (connections.get(d.id) || [])
      .slice()
      .sort((a, b) => b.value - a.value);
    document.getElementById("detailConnHead").textContent =
      d.type === "document"
        ? `Entities shown (${conns.length} of ${d.entityCount})`
        : `Documents (${conns.length})`;

    const list = d3.select("#detailList").html("");
    conns.forEach((c) => {
      const other = nodeById.get(c.id);
      const row = list
        .append("div")
        .attr("class", "conn-row")
        .attr(
          "title",
          `${other.label} · ${c.value} mention${c.value === 1 ? "" : "s"}`,
        )
        .on("click", () => {
          setPinned(other.id);
          svg
            .transition()
            .duration(400)
            .call(zoomBehavior.translateTo, other.x, other.y);
        });
      row
        .append("span")
        .attr("class", other.type === "document" ? "swatch doc-swatch" : "swatch")
        .style(
          "background",
          other.type === "entity" ? color(other.entityType) : null,
        );
      row.append("span").attr("class", "clabel").text(other.label);
      row.append("span").attr("class", "cval").text(c.value.toLocaleString());
    });
  }

  d3.select("#search").on("input", () => {
    applyHighlight();
    updateSearchHint();
  });

  d3.select("#detailClose").on("click", () => setPinned(null));
  svg.on("click", () => setPinned(null));

  window.addEventListener("resize", () => {
    size();
    if (sim)
      sim
        .force("center", d3.forceCenter(width / 2, height / 2))
        .alpha(0.3)
        .restart();
  });

  return {
    render,
    clearPinned: () => setPinned(null),
  };
}
