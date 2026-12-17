import { describe, expect, it } from 'vitest';
import { parseMermaid, MermaidSyntaxError, parseStyleProps } from '@/lib/mermaid/parse';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { decodeLabel, encodeLabel, formatLabel, buildIdMap } from '@/lib/mermaid/text';
import { SHAPE_IDS, SHAPES, shapeFromMermaidName } from '@/lib/shapes/registry';
import { DEFAULT_EDGE_DATA, type FlowDocument } from '@/types/flow';

const empty: FlowDocument = { nodes: [], edges: [], direction: 'TD' };

const sampleDoc: FlowDocument = {
  direction: 'TD',
  nodes: [
    { id: 'G1', type: 'group', position: { x: 0, y: 0 }, width: 400, height: 300, data: { label: 'Equipo', variant: 'lane' } },
    { id: 'N1', type: 'terminal', position: { x: 40, y: 40 }, parentId: 'G1', data: { label: 'Inicio' } },
    { id: 'N2', type: 'io', position: { x: 40, y: 140 }, parentId: 'G1', data: { label: 'Leer "datos"' } },
    { id: 'N3', type: 'decision', position: { x: 500, y: 200 }, data: { label: '¿Válido?', style: { fill: '#fef3c7', stroke: '#d97706' } } },
    { id: 'N4', type: 'document', position: { x: 500, y: 320 }, data: { label: 'Línea 1\nLínea 2 (con #)' } },
    { id: 'N5', type: 'terminal', position: { x: 500, y: 420 }, data: { label: 'Fin', style: { color: '#111827', fontSize: 16 } } },
  ],
  edges: [
    { id: 'e-N1-N2-0', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA } },
    { id: 'e-N2-N3-0', type: 'editable', source: 'N2', target: 'N3', data: { ...DEFAULT_EDGE_DATA, stroke: 'dashed', color: '#e11d48' } },
    { id: 'e-N3-N4-0', type: 'editable', source: 'N3', target: 'N4', data: { ...DEFAULT_EDGE_DATA, label: 'sí', lineType: 'straight' } },
    { id: 'e-N3-N2-0', type: 'editable', source: 'N3', target: 'N2', data: { ...DEFAULT_EDGE_DATA, label: 'no | reintentar', stroke: 'thick', waypoints: [{ x: 700, y: 100 }] } },
    { id: 'e-N4-N5-0', type: 'editable', source: 'N4', target: 'N5', data: { ...DEFAULT_EDGE_DATA, arrow: false } },
  ],
};

describe('shape registry', () => {
  it('defines every shape with geometry and a Mermaid name Mermaid accepts', () => {
    expect(SHAPE_IDS.length).toBeGreaterThanOrEqual(45);
    for (const id of SHAPE_IDS) {
      const shape = SHAPES[id];
      expect(shape.parts(160, 80).length).toBeGreaterThan(0);
      expect(shapeFromMermaidName(shape.mermaid)).toBe(id);
    }
  });

  it('resolves aliases', () => {
    expect(shapeFromMermaidName('Database')).toBe('database');
    expect(shapeFromMermaidName('question')).toBe('decision');
    expect(shapeFromMermaidName('nope')).toBeNull();
  });
});

describe('text encoding', () => {
  it('round-trips special characters', () => {
    const label = 'a "b" #c | d\ne';
    expect(decodeLabel(encodeLabel(label))).toBe(label);
  });

  it('quotes only when needed', () => {
    expect(formatLabel('Hola mundo')).toBe('Hola mundo');
    expect(formatLabel('f(x)')).toBe('"f(x)"');
    expect(formatLabel('end')).toBe('"end"');
    expect(formatLabel('')).toBe('" "');
  });

  it('maps invalid ids to unique valid ones', () => {
    const map = buildIdMap(['ok', 'end', 'a-b', 'a_b', '1x']);
    expect(map.get('ok')).toBe('ok');
    expect(map.get('end')).toBe('end_');
    expect(map.get('a-b')).toBe('a_b_2');
    expect(map.get('1x')).toBe('n_1x');
  });
});

describe('serializeToMermaid', () => {
  it('writes subgraphs, classic and @{} shapes, styles and link styles', () => {
    expect(serializeToMermaid(sampleDoc, { includeLayout: false })).toBe(
      [
        'flowchart TD',
        '    subgraph G1 [Equipo]',
        '        N1([Inicio])',
        '        N2[/"Leer #quot;datos#quot;"/]',
        '    end',
        '    N3{¿Válido?}',
        '    N4@{ shape: doc, label: "Línea 1<br/>Línea 2 (con #35;)" }',
        '    N5([Fin])',
        '    N1 --> N2',
        '    N2 -.-> N3',
        '    N3 -->|sí| N4',
        '    N3 ==>|"no #124; reintentar"| N2',
        '    N4 --- N5',
        '    style N3 fill:#fef3c7,stroke:#d97706',
        '    style N5 color:#111827,font-size:16px',
        '    linkStyle 1 stroke:#e11d48',
        '',
      ].join('\n'),
    );
  });

  it('round-trips everything through the parser', () => {
    const code = serializeToMermaid(sampleDoc);
    const parsed = parseMermaid(code);
    expect(parsed.warnings).toEqual([]);
    const { doc } = mergeParsedGraph(parsed, empty);
    expect(doc.nodes.map((n) => [n.id, n.type, n.parentId, n.data.label, n.data.style, n.position])).toEqual(
      sampleDoc.nodes.map((n) => [n.id, n.type, n.parentId, n.data.label, n.data.style, n.position]),
    );
    const group = doc.nodes.find((n) => n.id === 'G1');
    expect([group?.width, group?.height, group?.data.variant]).toEqual([400, 300, 'lane']);
    expect(doc.edges.map((e) => [e.source, e.target, e.data])).toEqual(sampleDoc.edges.map((e) => [e.source, e.target, e.data]));
    expect(serializeToMermaid(doc)).toBe(code);
  });

  it('round-trips every shape', () => {
    const doc: FlowDocument = {
      direction: 'LR',
      nodes: SHAPE_IDS.map((id, index) => ({ id: `N${index + 1}`, type: id, position: { x: index * 10, y: 0 }, data: { label: `Forma ${id}` } })),
      edges: [],
    };
    const { doc: back } = mergeParsedGraph(parseMermaid(serializeToMermaid(doc)), empty);
    expect(back.nodes.map((n) => n.type)).toEqual([...SHAPE_IDS]);
  });
});

describe('parseMermaid', () => {
  it('supports graph header, semicolons, chains and ampersands', () => {
    const parsed = parseMermaid('graph LR; A[Uno] --> B & C --> D{Dos};');
    expect(parsed.direction).toBe('LR');
    expect(parsed.nodes.map((n) => n.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(parsed.edges.map((e) => `${e.source}${e.target}`)).toEqual(['AB', 'AC', 'BD', 'CD']);
  });

  it('parses classic shapes exactly', () => {
    const parsed = parseMermaid('flowchart TD\nA(a)\nB((b))\nC(((c)))\nD[[d]]\nE[(e)]\nF{{f}}\nG>g]\nH[/h/]\nI[\\i\\]\nJ[/j\\]\nK[\\k/]');
    expect(parsed.nodes.map((n) => n.shape)).toEqual(['rounded', 'circle', 'double-circle', 'subroutine', 'database', 'hexagon', 'odd', 'io', 'lean-l', 'trapezoid', 'trapezoid-alt']);
    expect(parsed.warnings).toEqual([]);
  });

  it('parses @{ shape } attributes with aliases, quotes and commas', () => {
    const parsed = parseMermaid('flowchart TD\nA@{ shape: lin-cyl, label: "Disco, A" }\nB@{ label: \'Solo texto\' }\nC@{ shape: inventada }');
    expect(parsed.nodes).toEqual([
      { id: 'A', shape: 'lined-cylinder', label: 'Disco, A', parent: null },
      { id: 'B', shape: 'process', label: 'Solo texto', parent: null },
      { id: 'C', shape: 'process', label: 'C', parent: null },
    ]);
    expect(parsed.warnings.map((w) => w.key)).toEqual(['warn.unknownShape']);
  });

  it('parses inline link labels in all stroke styles', () => {
    const parsed = parseMermaid(['flowchart TB', 'A -- sí --> B', 'B -. quizá .-> C', 'C == "fuerte" ==> D', 'D -- sin flecha --- E'].join('\n'));
    expect(parsed.edges.map((e) => [e.label, e.stroke, e.arrow])).toEqual([
      ['sí', 'solid', true],
      ['quizá', 'dashed', true],
      ['fuerte', 'thick', true],
      ['sin flecha', 'solid', false],
    ]);
  });

  it('parses nested subgraphs and membership', () => {
    const parsed = parseMermaid(
      ['flowchart TD', 'A --> B', 'subgraph S1 [Externo]', '  B', '  subgraph S2 ["Interno"]', '    C --> D', '  end', 'end', 'subgraph Solo', 'E', 'end', 'subgraph "Con espacios"', 'F', 'end'].join('\n'),
    );
    expect(parsed.groups.map((g) => [g.id, g.label, g.parent])).toEqual([
      ['S1', 'Externo', null],
      ['S2', 'Interno', 'S1'],
      ['Solo', 'Solo', null],
      ['subgraph_1', 'Con espacios', null],
    ]);
    expect(parsed.nodes.map((n) => [n.id, n.parent])).toEqual([
      ['A', null],
      ['B', 'S1'],
      ['C', 'S2'],
      ['D', 'S2'],
      ['E', 'Solo'],
      ['F', 'subgraph_1'],
    ]);
  });

  it('applies classDef, class, ::: and style with the right precedence', () => {
    const parsed = parseMermaid(
      ['flowchart TD', 'classDef default color:#333', 'classDef warn fill:#fee2e2,stroke:#dc2626', 'A:::warn --> B', 'class B warn', 'style B fill:#fff,font-size:18px', 'C:::missing'].join('\n'),
    );
    expect(parsed.nodes.find((n) => n.id === 'A')?.style).toEqual({ color: '#333', fill: '#fee2e2', stroke: '#dc2626' });
    expect(parsed.nodes.find((n) => n.id === 'B')?.style).toEqual({ color: '#333', fill: '#fff', stroke: '#dc2626', fontSize: 18 });
    expect(parsed.warnings.map((w) => w.key)).toContain('warn.classUnknown');
  });

  it('applies linkStyle by index and default', () => {
    const parsed = parseMermaid('flowchart TD\nA --> B --> C\nC --> D\nlinkStyle default stroke:#999\nlinkStyle 0,2 stroke:#f00\nlinkStyle 9 stroke:#000');
    expect(parsed.edges.map((e) => e.color)).toEqual(['#f00', '#999', '#f00']);
    expect(parsed.warnings.map((w) => w.key)).toEqual(['warn.linkStyleIndex']);
  });

  it('parses style properties', () => {
    expect(parseStyleProps('fill:#abc, stroke:#000 ,color:red,font-size:14.6px,stroke-width:4px')).toEqual({ fill: '#abc', stroke: '#000', color: 'red', fontSize: 15 });
  });

  it('warns about constructs it cannot represent', () => {
    const parsed = parseMermaid('flowchart TD\nsubgraph G\ndirection LR\nA --> B\nend\nA --> G\nA e1@--> B\nA --o B\nA <--> B\nclick A callback');
    expect(parsed.warnings.map((w) => w.key).sort()).toEqual(
      ['warn.arrowEnding', 'warn.bidirectional', 'warn.clickIgnored', 'warn.edgeId', 'warn.edgeToGroup', 'warn.subgraphDirection'].sort(),
    );
  });

  it('reports errors with message keys and line numbers', () => {
    const expectError = (code: string, key: string, line?: number) => {
      try {
        parseMermaid(code);
        throw new Error('should have failed');
      } catch (error) {
        expect(error).toBeInstanceOf(MermaidSyntaxError);
        expect((error as MermaidSyntaxError).msg.key).toBe(key);
        if (line !== undefined) expect((error as MermaidSyntaxError).line).toBe(line);
      }
    };
    expectError('flowchart TD\nA --> B\nC[sin cerrar', 'parse.unclosedShape', 3);
    expectError('sequenceDiagram\nA->>B: hola', 'parse.otherDiagram', 1);
    expectError('flowchart TD\nA -->', 'parse.missingTarget', 2);
    expectError('', 'parse.empty');
    expectError('flowchart TD\nsubgraph X\nA', 'parse.missingEnd');
    expectError('flowchart TD\nend', 'parse.endWithoutSubgraph', 2);
    expectError('flowchart TD\nA@{ shape: rect', 'parse.unclosedAttributes', 2);
    expectError('flowchart TD\nA[x]\nsubgraph A\nend', 'parse.groupIdTaken', 3);
  });

  it('ignores an invalid layout comment with a warning and reads legacy edge meta', () => {
    expect(parseMermaid('flowchart TD\nA --> B\n%% @layout {roto').warnings[0]?.key).toBe('warn.layoutInvalid');
    const legacy = parseMermaid('flowchart TD\nA --> B\n%% @layout {"nodes":{"A":[1,2]},"edges":{"A->B#0":"bezier"}}');
    expect(legacy.layout?.edges['A->B#0']).toEqual({ t: 'bezier' });
  });
});

describe('mergeParsedGraph', () => {
  it('keeps positions, ids and line types of existing elements and lays out new nodes', () => {
    const edited = serializeToMermaid(sampleDoc, { includeLayout: false }).replace('    N4 --- N5', '    N4 --- N5\n    N5 --> N6[Nuevo]');
    const { doc } = mergeParsedGraph(parseMermaid(edited), sampleDoc);
    for (const original of sampleDoc.nodes) expect(doc.nodes.find((n) => n.id === original.id)?.position).toEqual(original.position);
    const created = doc.nodes.find((n) => n.id === 'N6');
    expect(created?.type).toBe('process');
    expect(created?.position.y).toBeGreaterThan(420);
    const edge = doc.edges.find((e) => e.source === 'N3' && e.target === 'N4');
    expect([edge?.id, edge?.data?.lineType]).toEqual(['e-N3-N4-0', 'straight']);
  });

  it('reuses object identity for untouched elements', () => {
    const { doc } = mergeParsedGraph(parseMermaid(serializeToMermaid(sampleDoc)), sampleDoc);
    for (const node of sampleDoc.nodes) expect(doc.nodes.find((n) => n.id === node.id)).toBe(node);
  });

  it('lays out a fresh import with groups so children sit inside their group', () => {
    const { doc } = mergeParsedGraph(parseMermaid('flowchart TD\nsubgraph G [Grupo]\nA --> B\nend\nB --> C'), empty);
    const group = doc.nodes.find((n) => n.id === 'G');
    expect(doc.nodes[0]?.id).toBe('G');
    for (const id of ['A', 'B']) {
      const child = doc.nodes.find((n) => n.id === id);
      expect(child?.parentId).toBe('G');
      expect(child?.position.x).toBeGreaterThanOrEqual(0);
      expect(child?.position.y).toBeGreaterThanOrEqual(40);
      expect((child?.position.x ?? 0) + 100).toBeLessThanOrEqual(group?.width ?? 0);
    }
  });

  it('skips self loops with a warning', () => {
    const { doc, warnings } = mergeParsedGraph(parseMermaid('flowchart TD\nA --> A'), empty);
    expect(doc.edges).toHaveLength(0);
    expect(warnings.map((w) => w.key)).toEqual(['warn.selfLoops']);
  });
});
