// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { parseMermaid } from '@/lib/mermaid/parse';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { computeLayout } from '@/lib/layout/dagre';
import { buildProjectFile, parseProjectFile } from '@/lib/schema';
import { exportDrawio, importDrawio } from '@/lib/export/drawio';
import { selectDocument, useFlowStore } from '@/store/flowStore';
import { DEFAULT_EDGE_DATA, type FlowDocument } from '@/types/flow';

const empty: FlowDocument = { nodes: [], edges: [], direction: 'TD' };

const SOURCE = [
  'flowchart TD',
  'A[Inicio] --> CICLO',
  'subgraph CICLO["Ciclo"]',
  '    direction LR',
  '    E1 --> E2 --> E3',
  'end',
  'subgraph PILA[Pila]',
  '    P1 --> P2',
  'end',
  'CICLO -. "misma orden" .-> PILA',
  'E3 --> Z[Fin]',
].join('\n');

const center = (box: { x: number; y: number; width: number; height: number } | undefined) => ({
  x: (box?.x ?? 0) + (box?.width ?? 0) / 2,
  y: (box?.y ?? 0) + (box?.height ?? 0) / 2,
});

describe('connections to subgraphs and per-subgraph direction', () => {
  it('parses edges to subgraphs (even before the subgraph is declared) and subgraph direction', () => {
    const parsed = parseMermaid(SOURCE);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.nodes.map((n) => n.id)).not.toContain('CICLO');
    expect(parsed.groups.map((g) => [g.id, g.direction ?? null])).toEqual([
      ['CICLO', 'LR'],
      ['PILA', null],
    ]);
    expect(parsed.edges.map((e) => `${e.source}->${e.target}`)).toEqual(['A->CICLO', 'E1->E2', 'E2->E3', 'P1->P2', 'CICLO->PILA', 'E3->Z']);
    expect(parsed.edges[4]).toMatchObject({ label: 'misma orden', stroke: 'dashed' });
  });

  it('still rejects a subgraph id that is already a declared node', () => {
    expect(() => parseMermaid('flowchart TD\nX[Nodo]\nsubgraph X\nend')).toThrow();
  });

  it('round-trips through the canvas document and back to Mermaid', () => {
    const { doc, warnings } = mergeParsedGraph(parseMermaid(SOURCE), empty);
    expect(warnings).toEqual([]);
    expect(doc.nodes.find((n) => n.id === 'CICLO')?.data.direction).toBe('LR');
    expect(doc.edges.some((e) => e.source === 'CICLO' && e.target === 'PILA')).toBe(true);
    const code = serializeToMermaid(doc);
    expect(code).toContain('subgraph CICLO [Ciclo]\n        direction LR');
    expect(code).toContain('A --> CICLO');
    expect(code).toContain('CICLO -.->|misma orden| PILA');
    const again = mergeParsedGraph(parseMermaid(code), doc);
    const byId = (nodes: FlowDocument['nodes']) => [...nodes].sort((a, b) => a.id.localeCompare(b.id));
    expect(byId(again.doc.nodes)).toEqual(byId(doc.nodes));
    expect(again.doc.edges.map((e) => e.id)).toEqual(doc.edges.map((e) => e.id));
  });

  it('lays out a group with its own direction across, inside a top-down diagram', () => {
    const { doc } = mergeParsedGraph(parseMermaid(SOURCE), empty);
    const boxes = computeLayout(doc.nodes, doc.edges, 'TD');
    const [e1, e2, e3] = ['E1', 'E2', 'E3'].map((id) => center(boxes.get(id)));
    expect(Math.abs((e1?.y ?? 0) - (e3?.y ?? 0))).toBeLessThan(1);
    expect(e1!.x).toBeLessThan(e2!.x);
    expect(e2!.x).toBeLessThan(e3!.x);
    // PILA no tiene dirección propia: hereda TD.
    expect(center(boxes.get('P1')).y).toBeLessThan(center(boxes.get('P2')).y);
    // Las conexiones al grupo ordenan los rangos: A encima de CICLO, CICLO encima de PILA.
    const ciclo = boxes.get('CICLO');
    expect((boxes.get('A')?.y ?? 0) + (boxes.get('A')?.height ?? 0)).toBeLessThanOrEqual(ciclo?.y ?? 0);
    expect((ciclo?.y ?? 0) + (ciclo?.height ?? 0)).toBeLessThanOrEqual(boxes.get('PILA')?.y ?? 0);
    // El contenido queda dentro de su grupo.
    for (const id of ['E1', 'E2', 'E3']) {
      const box = boxes.get(id);
      expect(box!.x).toBeGreaterThanOrEqual(ciclo!.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(ciclo!.x + ciclo!.width);
      expect(box!.y).toBeGreaterThanOrEqual(ciclo!.y);
    }
  });

  it('keeps direction and group edges in project files and draw.io', async () => {
    const { doc } = mergeParsedGraph(parseMermaid(SOURCE), empty);
    const project = parseProjectFile(JSON.stringify(buildProjectFile(doc, 'Ciclo')));
    expect(project.doc.nodes.find((n) => n.id === 'CICLO')?.data.direction).toBe('LR');
    expect(project.doc.edges).toHaveLength(doc.edges.length);

    const imported = await importDrawio(exportDrawio(doc, 'Ciclo'));
    const group = imported.doc.nodes.find((n) => n.data.label === 'Ciclo');
    expect(group?.data.direction).toBe('LR');
    expect(imported.doc.edges).toHaveLength(doc.edges.length);
    expect(imported.doc.edges.some((e) => e.source === group?.id)).toBe(true);
    expect(imported.warnings).toEqual([]);
  });
});

describe('store with group connections', () => {
  const s = () => useFlowStore.getState();
  beforeEach(() => {
    s().newDiagram('Grupos', empty);
    s().replaceDocument(
      {
        direction: 'TD',
        nodes: [
          { id: 'G1', type: 'group', position: { x: 0, y: 0 }, width: 400, height: 300, data: { label: 'G', variant: 'group' } },
          { id: 'N1', type: 'process', parentId: 'G1', position: { x: 40, y: 60 }, data: { label: 'Uno' } },
          { id: 'N2', type: 'process', parentId: 'G1', position: { x: 40, y: 160 }, data: { label: 'Dos' } },
          { id: 'N3', type: 'process', position: { x: 600, y: 0 }, data: { label: 'Fuera' } },
        ],
        edges: [{ id: 'e1', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA } }],
      },
      'canvas',
    );
  });

  it('connects and reconnects to a group', () => {
    s().onConnect({ source: 'N3', target: 'G1', sourceHandle: null, targetHandle: null });
    const edge = s().edges.find((e) => e.source === 'N3');
    expect(edge?.target).toBe('G1');
    s().reconnectEdge(edge?.id ?? '', 'target', 'N1');
    expect(s().edges.find((e) => e.source === 'N3')?.target).toBe('N1');
  });

  it('removes connections to a group when it is ungrouped', () => {
    s().onConnect({ source: 'N3', target: 'G1', sourceHandle: null, targetHandle: null });
    s().ungroup('G1');
    expect(s().edges.map((e) => e.id)).toEqual(['e1']);
  });

  it('sets a group direction, rearranges its content and undoes in one step', () => {
    const groupBefore = s().nodes.find((n) => n.id === 'G1');
    s().setGroupDirection('G1', 'LR');
    const n1 = s().nodes.find((n) => n.id === 'N1');
    const n2 = s().nodes.find((n) => n.id === 'N2');
    expect(s().nodes.find((n) => n.id === 'G1')?.data.direction).toBe('LR');
    expect(s().nodes.find((n) => n.id === 'G1')?.position).toEqual(groupBefore?.position);
    expect(n1!.position.x).toBeLessThan(n2!.position.x);
    expect(Math.abs(n1!.position.y - n2!.position.y)).toBeLessThan(2);
    expect(serializeToMermaid(selectDocument(s()))).toContain('direction LR');
    s().undo();
    expect(s().nodes.find((n) => n.id === 'G1')?.data.direction).toBeUndefined();
    s().setGroupDirection('G1', null);
    expect(s().nodes.find((n) => n.id === 'G1')?.data.direction).toBeUndefined();
  });
});
