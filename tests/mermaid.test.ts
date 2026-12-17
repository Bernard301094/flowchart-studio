import { describe, expect, it } from 'vitest';
import { parseMermaid, MermaidSyntaxError } from '@/lib/mermaid/parse';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { decodeLabel, encodeLabel, formatLabel, buildIdMap } from '@/lib/mermaid/text';
import { DEFAULT_EDGE_DATA, type FlowDocument } from '@/types/flow';

const sampleDoc: FlowDocument = {
  direction: 'TD',
  nodes: [
    { id: 'N1', type: 'terminal', position: { x: 0, y: 0 }, data: { label: 'Inicio' } },
    { id: 'N2', type: 'io', position: { x: 0, y: 100 }, data: { label: 'Leer "datos"' } },
    { id: 'N3', type: 'decision', position: { x: 0, y: 200 }, data: { label: '¿Válido?' } },
    { id: 'N4', type: 'process', position: { x: 0, y: 320 }, data: { label: 'Línea 1\nLínea 2 (con #)' } },
    { id: 'N5', type: 'terminal', position: { x: 0, y: 420 }, data: { label: 'Fin' } },
  ],
  edges: [
    { id: 'e-N1-N2-0', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA } },
    { id: 'e-N2-N3-0', type: 'editable', source: 'N2', target: 'N3', data: { ...DEFAULT_EDGE_DATA, stroke: 'dashed' } },
    { id: 'e-N3-N4-0', type: 'editable', source: 'N3', target: 'N4', data: { ...DEFAULT_EDGE_DATA, label: 'sí', lineType: 'straight' } },
    { id: 'e-N3-N2-0', type: 'editable', source: 'N3', target: 'N2', data: { ...DEFAULT_EDGE_DATA, label: 'no | reintentar', stroke: 'thick' } },
    { id: 'e-N4-N5-0', type: 'editable', source: 'N4', target: 'N5', data: { ...DEFAULT_EDGE_DATA, arrow: false } },
  ],
};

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
    expect(map.get('a_b')).toBe('a_b');
    expect(map.get('a-b')).toBe('a_b_2');
    expect(map.get('1x')).toBe('n_1x');
  });
});

describe('serializeToMermaid', () => {
  it('writes shapes, operators and labels', () => {
    const code = serializeToMermaid(sampleDoc, { includeLayout: false });
    expect(code).toBe(
      [
        'flowchart TD',
        '    N1([Inicio])',
        '    N2[/"Leer #quot;datos#quot;"/]',
        '    N3{¿Válido?}',
        '    N4["Línea 1<br/>Línea 2 (con #35;)"]',
        '    N5([Fin])',
        '    N1 --> N2',
        '    N2 -.-> N3',
        '    N3 -->|sí| N4',
        '    N3 ==>|"no #124; reintentar"| N2',
        '    N4 --- N5',
        '',
      ].join('\n'),
    );
  });

  it('round-trips through the parser without losing information', () => {
    const code = serializeToMermaid(sampleDoc);
    const parsed = parseMermaid(code);
    expect(parsed.warnings).toEqual([]);
    const { doc } = mergeParsedGraph(parsed, { nodes: [], edges: [], direction: 'TD' });
    expect(doc.direction).toBe('TD');
    expect(doc.nodes.map((n) => [n.id, n.type, n.data.label, n.position])).toEqual(
      sampleDoc.nodes.map((n) => [n.id, n.type, n.data.label, n.position]),
    );
    expect(doc.edges.map((e) => [e.source, e.target, e.data])).toEqual(
      sampleDoc.edges.map((e) => [e.source, e.target, e.data]),
    );
    expect(serializeToMermaid(doc)).toBe(code);
  });
});

describe('parseMermaid', () => {
  it('supports graph header, semicolons, chains and ampersands', () => {
    const parsed = parseMermaid('graph LR; A[Uno] --> B & C --> D{Dos};');
    expect(parsed.direction).toBe('LR');
    expect(parsed.nodes.map((n) => n.id)).toEqual(['A', 'B', 'C', 'D']);
    expect(parsed.edges.map((e) => `${e.source}${e.target}`)).toEqual(['AB', 'AC', 'BD', 'CD']);
    expect(parsed.nodes.find((n) => n.id === 'D')?.shape).toBe('decision');
  });

  it('parses inline link labels in all stroke styles', () => {
    const parsed = parseMermaid(
      ['flowchart TB', 'A -- sí --> B', 'B -. quizá .-> C', 'C == "fuerte" ==> D', 'D -- sin flecha --- E'].join('\n'),
    );
    expect(parsed.direction).toBe('TD');
    expect(parsed.edges.map((e) => [e.label, e.stroke, e.arrow])).toEqual([
      ['sí', 'solid', true],
      ['quizá', 'dashed', true],
      ['fuerte', 'thick', true],
      ['sin flecha', 'solid', false],
    ]);
  });

  it('parses long operators and open links', () => {
    const parsed = parseMermaid('flowchart TD\nA ---> B\nB ---- C\nC -.- D\nD ===> E');
    expect(parsed.edges.map((e) => [e.stroke, e.arrow])).toEqual([
      ['solid', true],
      ['solid', false],
      ['dashed', false],
      ['thick', true],
    ]);
  });

  it('later definitions override shape and label', () => {
    const parsed = parseMermaid('flowchart TD\nA --> B\nB{¿Seguro?}');
    expect(parsed.nodes.find((n) => n.id === 'B')).toEqual({ id: 'B', shape: 'decision', label: '¿Seguro?' });
    expect(parsed.nodes.find((n) => n.id === 'A')).toEqual({ id: 'A', shape: 'process', label: 'A' });
  });

  it('warns about unsupported constructs without failing', () => {
    const parsed = parseMermaid(
      ['flowchart TD', 'subgraph G [Grupo]', '  direction LR', '  A((Círculo)) --> B[[Sub]]', 'end', 'style A fill:#f00', 'classDef x fill:#0f0', 'A:::x --o C'].join('\n'),
    );
    expect(parsed.nodes.map((n) => [n.id, n.shape])).toEqual([
      ['A', 'terminal'],
      ['B', 'process'],
      ['C', 'process'],
    ]);
    expect(parsed.warnings.length).toBeGreaterThanOrEqual(5);
  });

  it('reports errors with line numbers', () => {
    expect(() => parseMermaid('flowchart TD\nA --> B\nC[sin cerrar')).toThrowError(MermaidSyntaxError);
    try {
      parseMermaid('flowchart TD\nA --> B\nC[sin cerrar');
    } catch (error) {
      expect((error as MermaidSyntaxError).line).toBe(3);
    }
    expect(() => parseMermaid('sequenceDiagram\nA->>B: hola')).toThrowError(/diagramas de flujo/);
    expect(() => parseMermaid('flowchart TD\nA -->')).toThrowError(/destino/);
    expect(() => parseMermaid('')).toThrowError(/vacío/);
  });

  it('ignores an invalid layout comment with a warning', () => {
    const parsed = parseMermaid('flowchart TD\nA --> B\n%% @layout {roto');
    expect(parsed.layout).toBeNull();
    expect(parsed.warnings[0]).toMatch(/@layout/);
  });
});

describe('mergeParsedGraph', () => {
  it('keeps positions and edge ids of existing elements and lays out new nodes', () => {
    const edited = serializeToMermaid(sampleDoc, { includeLayout: false }).replace(
      '    N4 --- N5',
      '    N4 --- N5\n    N5 --> N6[Nuevo]',
    );
    const { doc } = mergeParsedGraph(parseMermaid(edited), sampleDoc);
    for (const original of sampleDoc.nodes) {
      expect(doc.nodes.find((n) => n.id === original.id)?.position).toEqual(original.position);
    }
    const created = doc.nodes.find((n) => n.id === 'N6');
    expect(created?.type).toBe('process');
    expect(created?.position.y).toBeGreaterThan(420);
    expect(doc.edges.find((e) => e.source === 'N3' && e.target === 'N4')?.id).toBe('e-N3-N4-0');
    expect(doc.edges.find((e) => e.source === 'N3' && e.target === 'N4')?.data?.lineType).toBe('straight');
    expect(doc.edges.find((e) => e.source === 'N5' && e.target === 'N6')?.id).toBe('e-N5-N6-0');
  });

  it('reuses object identity for untouched nodes', () => {
    const code = serializeToMermaid(sampleDoc);
    const { doc } = mergeParsedGraph(parseMermaid(code), sampleDoc);
    doc.nodes.forEach((node, index) => expect(node).toBe(sampleDoc.nodes[index]));
  });

  it('skips self loops with a warning', () => {
    const { doc, warnings } = mergeParsedGraph(parseMermaid('flowchart TD\nA --> A'), {
      nodes: [],
      edges: [],
      direction: 'TD',
    });
    expect(doc.edges).toHaveLength(0);
    expect(warnings).toHaveLength(1);
  });
});
