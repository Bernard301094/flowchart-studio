// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { useFlowStore, selectDocument } from '@/store/flowStore';
import { TEMPLATES } from '@/lib/templates';
import { parseMermaid } from '@/lib/mermaid/parse';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { buildProjectFile, parseProjectFile, ProjectFileError } from '@/lib/schema';
import { decodeShare, encodeShare, readHashIntent } from '@/lib/share';
import { diffMaps, documentFromRoom, snapshotDocument } from '@/lib/collab/diff';
import { fitGroupsToChildren, orderByParent } from '@/lib/groups';
import { computeHelperLines } from '@/lib/helperLines';
import { extractMermaid, buildSystemPrompt } from '@/lib/ai/prompt';
import { exportDrawio, importDrawio } from '@/lib/export/drawio';
import { LANGUAGES, DEFAULT_EDGE_DATA, type FlowDocument, type FlowNode } from '@/types/flow';
import { translate } from '@/lib/i18n';
import { es } from '@/lib/i18n/es';
import { pt } from '@/lib/i18n/pt';
import { en } from '@/lib/i18n/en';

const empty: FlowDocument = { nodes: [], edges: [], direction: 'TD' };

const docWith = (nodes: FlowNode[]): FlowDocument => ({ nodes, edges: [], direction: 'TD' });
const node = (id: string, x: number, y: number, extra: Partial<FlowNode> = {}): FlowNode => ({ id, type: 'process', position: { x, y }, data: { label: id }, ...extra });

describe('i18n', () => {
  it('has the same keys in every language and fills params', () => {
    expect(Object.keys(pt).sort()).toEqual(Object.keys(es).sort());
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    expect(translate('en', 'selection.count', { count: 3 })).toBe('3 selected');
    expect(translate('pt', 'code.errorLine', { line: 7 })).toBe('Erro na linha 7');
  });
});

describe('templates', () => {
  it.each(TEMPLATES.map((template) => [template.id, template] as const))('%s builds a valid diagram in every language', (_id, template) => {
    for (const language of LANGUAGES) {
      const parsed = parseMermaid(template.build(language));
      expect(parsed.warnings).toEqual([]);
      const { doc } = mergeParsedGraph(parsed, empty);
      expect(doc.nodes.filter((n) => n.type !== 'group').length).toBeGreaterThanOrEqual(5);
      expect(doc.edges.length).toBeGreaterThanOrEqual(4);
      expect(serializeToMermaid(doc)).toContain('flowchart');
      // Ningún placeholder sin traducir.
      expect(template.build(language)).not.toMatch(/\{[a-zA-Z]+\}/);
    }
  });

  it('lays out swimlanes as aligned bands', () => {
    const template = TEMPLATES.find((t) => t.id === 'approval');
    const { doc } = mergeParsedGraph(parseMermaid(template?.build('es') ?? ''), empty);
    const lanes = doc.nodes.filter((n) => n.type === 'group');
    expect(lanes.map((l) => l.data.variant)).toEqual(['lane', 'lane', 'lane']);
    expect(new Set(lanes.map((l) => l.position.x)).size).toBe(1);
    expect(new Set(lanes.map((l) => l.width)).size).toBe(1);
  });
});

describe('project files, share links and collaboration diffs', () => {
  const doc: FlowDocument = {
    direction: 'LR',
    nodes: [
      { id: 'G1', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 200, data: { label: 'G', variant: 'group' } },
      node('N1', 20, 50, { parentId: 'G1', data: { label: 'A', style: { fill: '#fff' } } }),
      node('N2', 400, 50, { type: 'database' }),
    ],
    edges: [{ id: 'e-N1-N2-0', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA, color: '#f00', waypoints: [{ x: 350, y: 10 }] } }],
  };

  it('round-trips a project file and rejects invalid ones', () => {
    const result = parseProjectFile(JSON.stringify(buildProjectFile(doc, 'Mi diagrama')));
    expect(result.name).toBe('Mi diagrama');
    expect(result.doc.nodes.map((n) => [n.id, n.type, n.parentId])).toEqual([
      ['G1', 'group', undefined],
      ['N1', 'process', 'G1'],
      ['N2', 'database', undefined],
    ]);
    expect(result.doc.edges[0]?.data?.waypoints).toEqual([{ x: 350, y: 10 }]);
    expect(() => parseProjectFile('{')).toThrow(ProjectFileError);
    expect(() => parseProjectFile('{"app":"otra"}')).toThrow(ProjectFileError);
  });

  it('accepts v1 project files', () => {
    const v1 = { app: 'flowchart-studio', version: 1, document: { direction: 'TD', nodes: [{ id: 'N1', type: 'terminal', position: { x: 0, y: 0 }, data: { label: 'Inicio' } }], edges: [] } };
    expect(parseProjectFile(JSON.stringify(v1)).doc.nodes[0]?.type).toBe('terminal');
  });

  it('encodes and decodes share links', () => {
    const payload = encodeShare(doc, 'Compartido');
    expect(readHashIntent(`#share=${payload}`)).toEqual({ kind: 'share', payload });
    const decoded = decodeShare(payload);
    expect(decoded?.name).toBe('Compartido');
    expect(serializeToMermaid(decoded?.doc ?? empty)).toBe(serializeToMermaid(doc));
    expect(decodeShare('basura')).toBeNull();
    expect(readHashIntent('#room=abc123def')).toEqual({ kind: 'room', roomId: 'abc123def' });
    expect(readHashIntent('#room=<script>')).toBeNull();
  });

  it('diffs element snapshots and rebuilds documents from a room', () => {
    const before = snapshotDocument(doc);
    const moved = { ...doc, nodes: doc.nodes.map((n) => (n.id === 'N2' ? { ...n, position: { x: 500, y: 50 }, selected: true } : n)).filter((n) => n.id !== 'G1' || true) };
    const after = snapshotDocument(moved);
    expect(diffMaps(before.nodes, after.nodes)).toEqual({ set: [['N2', after.nodes.get('N2') as string]], remove: [] });
    const rebuilt = documentFromRoom([...after.nodes.values()].map((json) => JSON.parse(json)), [...after.edges.values()].map((json) => JSON.parse(json)), 'LR');
    expect(rebuilt?.nodes.find((n) => n.id === 'N2')?.position).toEqual({ x: 500, y: 50 });
    expect(documentFromRoom([{ bad: true }, JSON.parse(after.nodes.get('N2') as string)], [], 'TD')?.nodes).toHaveLength(1);
  });
});

describe('groups and helper lines', () => {
  it('orders parents before children and drops dangling parents', () => {
    const ordered = orderByParent([
      node('C', 0, 0, { parentId: 'G' }),
      { id: 'G', type: 'group', position: { x: 0, y: 0 }, width: 200, height: 100, data: { label: 'G' } },
      node('X', 0, 0, { parentId: 'missing' }),
    ]);
    expect(ordered.map((n) => n.id)).toEqual(['G', 'C', 'X']);
    expect(ordered.find((n) => n.id === 'X')?.parentId).toBeUndefined();
  });

  it('grows groups to fit children and shifts when children go negative', () => {
    const fitted = fitGroupsToChildren([
      { id: 'G', type: 'group', position: { x: 100, y: 100 }, width: 240, height: 160, data: { label: 'G' } },
      node('C', -50, 300, { parentId: 'G' }),
    ]);
    const group = fitted.find((n) => n.id === 'G');
    const child = fitted.find((n) => n.id === 'C');
    expect(group?.position.x).toBe(26);
    expect(child?.position.x).toBe(24);
    expect(group?.height).toBeGreaterThanOrEqual(300 + 56 + 24);
  });

  it('snaps to edges and centres of siblings', () => {
    const result = computeHelperLines({ x: 103, y: 500 }, { width: 140, height: 56 }, [{ x: 100, y: 0, width: 140, height: 56 }]);
    expect(result.x).toBe(100);
    expect(result.lineX).toBe(100);
    expect(result.y).toBeUndefined();
  });
});

describe('AI prompt helpers', () => {
  it('extracts Mermaid code from model replies', () => {
    expect(extractMermaid('Aquí está:\n```mermaid\nflowchart TD\nA-->B\n```\nListo')).toBe('flowchart TD\nA-->B\n');
    expect(extractMermaid('graph LR\nA-->B')).toBe('graph LR\nA-->B\n');
    expect(extractMermaid('lo siento')).toBeNull();
    expect(buildSystemPrompt('pt')).toContain('Portuguese');
  });
});

describe('draw.io', () => {
  it('exports and re-imports a diagram without losing shapes, groups or styles', async () => {
    const doc: FlowDocument = {
      direction: 'TD',
      nodes: [
        { id: 'G1', type: 'group', position: { x: 0, y: 0 }, width: 400, height: 260, data: { label: 'Carril', variant: 'lane' } },
        node('N1', 60, 40, { parentId: 'G1', type: 'decision', data: { label: '¿Sí?\n<ok>', style: { fill: '#fee2e2' } } }),
        node('N2', 500, 40, { type: 'multi-document' }),
      ],
      edges: [{ id: 'e1', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA, label: 'sí', stroke: 'dashed', lineType: 'bezier', waypoints: [{ x: 450, y: 20 }] } }],
    };
    const result = await importDrawio(exportDrawio(doc, 'Prueba'));
    expect(result.name).toBe('Prueba');
    expect(result.doc.nodes.map((n) => [n.type, n.data.label, n.data.variant ?? null])).toEqual([
      ['group', 'Carril', 'lane'],
      ['decision', '¿Sí?\n<ok>', null],
      ['multi-document', 'N2', null],
    ]);
    expect(result.doc.nodes[1]?.parentId).toBe(result.doc.nodes[0]?.id);
    expect(result.doc.nodes[1]?.data.style).toEqual({ fill: '#fee2e2' });
    expect(result.doc.edges[0]?.data).toMatchObject({ label: 'sí', stroke: 'dashed', lineType: 'bezier', waypoints: [{ x: 450, y: 20 }] });
  });

  it('maps native draw.io shapes and skips dangling edges', async () => {
    const xml = `<mxfile><diagram name="Nativo"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="a" value="Inicio" style="ellipse;whiteSpace=wrap;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="80" as="geometry"/></mxCell>
      <mxCell id="b" value="&lt;b&gt;Decidir&lt;/b&gt;" style="rhombus;html=1;" vertex="1" parent="1"><mxGeometry x="0" y="120" width="120" height="80" as="geometry"/></mxCell>
      <mxCell id="c" value="BD" style="shape=cylinder3;" vertex="1" parent="1"><mxGeometry x="0" y="240" width="80" height="80" as="geometry"/></mxCell>
      <mxCell id="e1" style="endArrow=none;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>
      <mxCell id="e2" edge="1" parent="1" source="b"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root></mxGraphModel></diagram></mxfile>`;
    const result = await importDrawio(xml);
    expect(result.doc.nodes.map((n) => [n.type, n.data.label])).toEqual([
      ['circle', 'Inicio'],
      ['decision', 'Decidir'],
      ['database', 'BD'],
    ]);
    expect(result.doc.edges[0]?.data?.arrow).toBe(false);
    expect(result.warnings.map((w) => w.key)).toEqual(['warn.drawioDangling']);
  });
});

describe('store', () => {
  beforeEach(() => {
    const store = useFlowStore.getState();
    store.newDiagram('Pruebas', empty);
  });

  const s = () => useFlowStore.getState();

  it('copies, pastes and duplicates with new ids and preserved edges', () => {
    s().replaceDocument({ direction: 'TD', nodes: [node('N1', 0, 0, { selected: true }), node('N2', 0, 100, { selected: true })], edges: [{ id: 'e-N1-N2-0', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA } }] }, 'canvas');
    expect(s().copySelection()).toBe(2);
    expect(s().paste()).toBe(2);
    expect(s().nodes.map((n) => n.id)).toEqual(['N1', 'N2', 'N3', 'N4']);
    expect(s().nodes.find((n) => n.id === 'N3')?.position).toEqual({ x: 32, y: 32 });
    expect(s().edges.map((e) => `${e.source}-${e.target}`)).toEqual(['N1-N2', 'N3-N4']);
    expect(s().duplicateSelection()).toBe(2);
    expect(s().nodes).toHaveLength(6);
    s().undo();
    expect(s().nodes).toHaveLength(4);
  });

  it('groups a selection, reparents and ungroups keeping absolute positions', () => {
    s().replaceDocument(docWith([node('N1', 100, 100, { selected: true }), node('N2', 300, 100, { selected: true }), node('N3', 900, 900)]), 'canvas');
    const groupId = s().groupSelection('group');
    const group = s().nodes.find((n) => n.id === groupId);
    expect(s().nodes[0]?.id).toBe(groupId);
    expect(s().nodes.find((n) => n.id === 'N1')?.parentId).toBe(groupId);
    expect((group?.position.x ?? 0) + (s().nodes.find((n) => n.id === 'N1')?.position.x ?? 0)).toBe(100);
    s().reparent(['N3'], groupId ?? null);
    expect(s().nodes.find((n) => n.id === 'N3')?.parentId).toBe(groupId);
    expect((s().nodes.find((n) => n.id === groupId)?.height ?? 0)).toBeGreaterThan(800);
    s().ungroup(groupId ?? '');
    expect(s().nodes.find((n) => n.id === 'N1')).toMatchObject({ position: { x: 100, y: 100 } });
    expect(s().nodes.some((n) => n.type === 'group')).toBe(false);
  });

  it('deletes a group with its descendants and connected edges', () => {
    s().replaceDocument(
      {
        direction: 'TD',
        nodes: [{ id: 'G1', type: 'group', position: { x: 0, y: 0 }, width: 300, height: 200, data: { label: 'G' } }, node('N1', 10, 50, { parentId: 'G1' }), node('N2', 500, 0)],
        edges: [{ id: 'e', type: 'editable', source: 'N1', target: 'N2', data: { ...DEFAULT_EDGE_DATA } }],
      },
      'canvas',
    );
    s().deleteElements(['G1'], []);
    expect(s().nodes.map((n) => n.id)).toEqual(['N2']);
    expect(s().edges).toHaveLength(0);
  });

  it('aligns and distributes', () => {
    s().replaceDocument(docWith([node('A', 0, 0, { selected: true }), node('B', 50, 200, { selected: true }), node('C', 400, 90, { selected: true })]), 'canvas');
    s().alignSelection('top');
    expect(s().nodes.map((n) => n.position.y)).toEqual([0, 0, 0]);
    s().distributeSelection('horizontal');
    const xs = s().nodes.map((n) => n.position.x);
    expect(xs[1] as number - (xs[0] as number)).toBe((xs[2] as number) - (xs[1] as number));
  });

  it('adds a connected child below in TD and starts editing it', () => {
    s().replaceDocument(docWith([node('N1', 0, 0)]), 'canvas');
    const id = s().addChildNode('N1');
    const child = s().nodes.find((n) => n.id === id);
    expect(child?.position.y).toBeGreaterThan(56);
    expect(s().edges[0]).toMatchObject({ source: 'N1', target: id });
    expect(s().editingNodeId).toBe(id);
  });

  it('navigates to neighbours with Alt+arrows logic', () => {
    s().replaceDocument(docWith([node('A', 0, 0, { selected: true }), node('B', 0, 200), node('C', 300, 0)]), 'canvas');
    s().selectNeighbor('down');
    expect(s().nodes.find((n) => n.selected)?.id).toBe('B');
    s().selectNeighbor('up');
    s().selectNeighbor('right');
    expect(s().nodes.find((n) => n.selected)?.id).toBe('C');
  });

  it('reconnects and reverses edges', () => {
    s().replaceDocument({ direction: 'TD', nodes: [node('A', 0, 0), node('B', 0, 200), node('C', 300, 0)], edges: [{ id: 'e-A-B-0', type: 'editable', source: 'A', target: 'B', data: { ...DEFAULT_EDGE_DATA } }] }, 'canvas');
    s().reconnectEdge('e-A-B-0', 'target', 'C');
    expect(s().edges[0]).toMatchObject({ source: 'A', target: 'C' });
    s().reverseEdge(s().edges[0]?.id ?? '');
    expect(s().edges[0]).toMatchObject({ source: 'C', target: 'A' });
  });

  it('coalesces rapid style changes into a single undo step', () => {
    s().replaceDocument(docWith([node('A', 0, 0)]), 'canvas');
    const before = s().past.length;
    s().updateNodeStyle(['A'], { fill: '#111111' });
    s().updateNodeStyle(['A'], { fill: '#222222' });
    s().updateNodeStyle(['A'], { fill: '#333333' });
    expect(s().past.length).toBe(before + 1);
    expect(s().nodes[0]?.data.style).toEqual({ fill: '#333333' });
    s().updateNodeStyle(['A'], null);
    expect(s().nodes[0]?.data.style).toBeUndefined();
  });

  it('manages the diagram library', () => {
    s().replaceDocument(docWith([node('A', 0, 0)]), 'canvas');
    const first = s().activeDiagramId;
    const second = s().newDiagram('Segundo', docWith([node('Z', 0, 0)]));
    expect(s().nodes.map((n) => n.id)).toEqual(['Z']);
    s().switchDiagram(first);
    expect(s().nodes.map((n) => n.id)).toEqual(['A']);
    s().renameDiagram(first, '  Renombrado ');
    expect(s().library[first]?.name).toBe('Renombrado');
    const copy = s().duplicateDiagram(second);
    expect(s().activeDiagramId).toBe(copy);
    expect(s().nodes.map((n) => n.id)).toEqual(['Z']);
    s().deleteDiagram(copy ?? '');
    expect(s().library[copy ?? '']).toBeUndefined();
    expect(selectDocument(s()).nodes.length).toBeGreaterThan(0);
  });

  it('applies remote documents without touching history or local selection', () => {
    s().replaceDocument(docWith([node('A', 0, 0, { selected: true })]), 'canvas');
    const history = s().past.length;
    s().applyRemoteDocument(docWith([node('A', 50, 50), node('B', 0, 0)]));
    expect(s().past.length).toBe(history);
    expect(s().nodes.find((n) => n.id === 'A')).toMatchObject({ position: { x: 50, y: 50 }, selected: true });
    expect(s().lastOrigin).toBe('remote');
  });
});
