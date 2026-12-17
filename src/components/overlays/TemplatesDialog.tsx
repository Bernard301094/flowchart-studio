import { memo, useMemo } from 'react';
import { useReactFlow } from '@xyflow/react';
import { FilePlus2 } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { createEmptyDocument } from '@/store/initialDocument';
import { useT } from '@/hooks/useT';
import { TEMPLATES, type Template } from '@/lib/templates';
import { parseMermaid } from '@/lib/mermaid/parse';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { absolutePosition, byId } from '@/lib/groups';
import { getNodeSize } from '@/lib/layout/nodeSize';
import { getShape } from '@/lib/shapes/registry';
import type { FlowDocument, FlowEdge, FlowNode, Language } from '@/types/flow';
import { Modal } from '@/components/ui/Modal';

/** Construye el documento de una plantilla (código Mermaid → grafo → layout). */
export function buildTemplateDocument(template: Template, language: Language): FlowDocument {
  const parsed = parseMermaid(template.build(language));
  return mergeParsedGraph(parsed, { nodes: [], edges: [], direction: parsed.direction }).doc;
}

/** Miniatura dibujada con las mismas formas del lienzo. */
const TemplateThumbnail = memo(function TemplateThumbnail({ doc }: { doc: FlowDocument }) {
  const lookup = byId(doc.nodes);
  const boxes = doc.nodes.map((node) => {
    const abs = absolutePosition(node, lookup);
    const size = node.type === 'group' ? { width: node.width ?? 240, height: node.height ?? 160 } : getNodeSize(node);
    return { node, x: abs.x, y: abs.y, ...size };
  });
  if (boxes.length === 0) return null;
  const minX = Math.min(...boxes.map((box) => box.x)) - 20;
  const minY = Math.min(...boxes.map((box) => box.y)) - 20;
  const maxX = Math.max(...boxes.map((box) => box.x + box.width)) + 20;
  const maxY = Math.max(...boxes.map((box) => box.y + box.height)) + 20;
  const center = new Map(boxes.map((box) => [box.node.id, { x: box.x + box.width / 2, y: box.y + box.height / 2 }]));
  return (
    <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {boxes
        .filter((box) => box.node.type === 'group')
        .map((box) => (
          <rect key={box.node.id} x={box.x} y={box.y} width={box.width} height={box.height} rx={10} className="fs-thumb-group" />
        ))}
      {doc.edges.map((edge) => {
        const from = center.get(edge.source);
        const to = center.get(edge.target);
        return from && to ? <line key={edge.id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="fs-thumb-edge" /> : null;
      })}
      {boxes
        .filter((box) => box.node.type !== 'group')
        .map((box) => {
          const shape = getShape(box.node.type);
          return (
            <g key={box.node.id} transform={`translate(${box.x},${box.y})`}>
              {shape.parts(box.width, box.height).map((part, index) => (
                <path key={index} d={part.d} className={`fs-shape fs-tone-${shape.tone} fs-part-${part.fill} fs-shape-id-${shape.id}`} strokeWidth={3} />
              ))}
            </g>
          );
        })}
    </svg>
  );
});

/** Galería de plantillas listas para usar; cada una se abre como un diagrama nuevo. */
export function TemplatesDialog() {
  const setModal = useFlowStore((state) => state.setModal);
  const language = useFlowStore((state) => state.language);
  const newDiagram = useFlowStore((state) => state.newDiagram);
  const { fitView } = useReactFlow<FlowNode, FlowEdge>();
  const t = useT();
  const docs = useMemo(() => TEMPLATES.map((template) => ({ template, doc: buildTemplateDocument(template, language) })), [language]);

  const open = (name: string, doc: FlowDocument) => {
    newDiagram(name, doc);
    setModal(null);
    setTimeout(() => void fitView({ padding: 0.15, duration: 300, maxZoom: 1.1 }), 80);
  };

  return (
    <Modal title={t('templates.title')} onClose={() => setModal(null)} size="xl">
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">{t('templates.intro')}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => open(t('diagrams.untitled'), createEmptyDocument())}
          className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 p-4 text-slate-500 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-400"
        >
          <FilePlus2 size={28} />
          <span className="text-sm font-medium">{t('diagrams.newBlank')}</span>
        </button>
        {docs.map(({ template, doc }) => (
          <button
            key={template.id}
            type="button"
            onClick={() => open(t(template.nameKey), doc)}
            className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 text-left transition-shadow hover:border-blue-400 hover:shadow-lg dark:border-slate-700"
          >
            <div className="fs-thumb h-32 bg-slate-50 p-2 dark:bg-slate-950">
              <TemplateThumbnail doc={doc} />
            </div>
            <div className="space-y-1 p-3">
              <p className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-300">{t(template.nameKey)}</p>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t(template.descriptionKey)}</p>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
