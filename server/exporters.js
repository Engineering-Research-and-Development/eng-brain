// Esportazione del grafo in GraphML (Gephi, yEd, Cytoscape, Neo4j APOC).

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function toGraphML({ nodes, links }) {
  const out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">',
    '  <key id="name" for="node" attr.name="name" attr.type="string"/>',
    '  <key id="type" for="node" attr.name="type" attr.type="string"/>',
    '  <key id="description" for="node" attr.name="description" attr.type="string"/>',
    '  <key id="degree" for="node" attr.name="degree" attr.type="int"/>',
    '  <key id="relation" for="edge" attr.name="relation" attr.type="string"/>',
    '  <key id="weight" for="edge" attr.name="weight" attr.type="double"/>',
    '  <graph id="engbrain" edgedefault="directed">',
  ];
  for (const n of nodes) {
    out.push(`    <node id="${esc(n.id)}">`,
      `      <data key="name">${esc(n.name)}</data>`,
      `      <data key="type">${esc(n.type)}</data>`,
      `      <data key="description">${esc(n.descriptions.join(' '))}</data>`,
      `      <data key="degree">${n.degree}</data>`,
      '    </node>');
  }
  for (const e of links) {
    out.push(`    <edge id="${esc(e.id)}" source="${esc(e.source)}" target="${esc(e.target)}">`,
      `      <data key="relation">${esc(e.type)}</data>`,
      `      <data key="weight">${e.weight}</data>`,
      '    </edge>');
  }
  out.push('  </graph>', '</graphml>');
  return out.join('\n');
}
