import { z } from 'zod';
import { DEFAULT_EDGE_DATA, type FlowDocument, type FlowEdge, type FlowNode } from '@/types/flow';

const shapeSchema = z.enum(['terminal', 'process', 'decision', 'io']);
const directionSchema = z.enum(['TD', 'LR', 'BT', 'RL']);

const nodeSchema = z.object({
  id: z.string().min(1),
  type: shapeSchema,
  position: z.object({ x: z.number().finite(), y: z.number().finite() }),
  data: z.object({ label: z.string() }),
});

const edgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  data: z
    .object({
      label: z.string().default(''),
      lineType: z.enum(['smoothstep', 'bezier', 'straight', 'step']).default(DEFAULT_EDGE_DATA.lineType),
      stroke: z.enum(['solid', 'dashed', 'thick']).default(DEFAULT_EDGE_DATA.stroke),
      arrow: z.boolean().default(DEFAULT_EDGE_DATA.arrow),
    })
    .default({ ...DEFAULT_EDGE_DATA }),
});

export const documentSchema = z.object({
  direction: directionSchema.default('TD'),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
});

export const PROJECT_APP_ID = 'flowchart-studio';
export const PROJECT_VERSION = 1;

export const projectFileSchema = z.object({
  app: z.literal(PROJECT_APP_ID),
  version: z.literal(PROJECT_VERSION),
  exportedAt: z.string().optional(),
  document: documentSchema,
});

export type ProjectFile = z.infer<typeof projectFileSchema>;

/** Elimina el estado transitorio de React Flow (selección, medidas) para guardar o exportar. */
export function toPlainDocument(doc: FlowDocument): z.infer<typeof documentSchema> {
  return {
    direction: doc.direction,
    nodes: doc.nodes.map((node) => ({
      id: node.id,
      type: node.type ?? 'process',
      position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
      data: { label: node.data.label },
    })),
    edges: doc.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      data: { ...DEFAULT_EDGE_DATA, ...edge.data },
    })),
  };
}

export interface DocumentValidation {
  doc: FlowDocument;
  warnings: string[];
}

/** Convierte un documento validado por zod al modelo del editor, descartando referencias rotas. */
export function fromPlainDocument(plain: z.infer<typeof documentSchema>): DocumentValidation {
  const warnings: string[] = [];
  const seen = new Set<string>();
  const nodes: FlowNode[] = [];
  for (const node of plain.nodes) {
    if (seen.has(node.id)) {
      warnings.push(`Nodo duplicado "${node.id}" omitido.`);
      continue;
    }
    seen.add(node.id);
    nodes.push({ id: node.id, type: node.type, position: node.position, data: { label: node.data.label } });
  }
  const edgeIds = new Set<string>();
  const edges: FlowEdge[] = [];
  for (const edge of plain.edges) {
    if (!seen.has(edge.source) || !seen.has(edge.target) || edge.source === edge.target) {
      warnings.push(`Conexión "${edge.id}" omitida: referencia nodos inexistentes o a sí misma.`);
      continue;
    }
    if (edgeIds.has(edge.id)) {
      warnings.push(`Conexión duplicada "${edge.id}" omitida.`);
      continue;
    }
    edgeIds.add(edge.id);
    edges.push({ id: edge.id, type: 'editable', source: edge.source, target: edge.target, data: edge.data });
  }
  return { doc: { nodes, edges, direction: plain.direction }, warnings };
}

export function buildProjectFile(doc: FlowDocument): ProjectFile {
  return {
    app: PROJECT_APP_ID,
    version: PROJECT_VERSION,
    exportedAt: new Date().toISOString(),
    document: toPlainDocument(doc),
  };
}

/** Lee un archivo de proyecto JSON. Lanza un Error con un mensaje legible si no es válido. */
export function parseProjectFile(text: string): DocumentValidation {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es JSON válido.');
  }
  const result = projectFileSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join('.')})` : '';
    throw new Error(`El archivo no es un proyecto de Flowchart Studio válido${where}: ${issue?.message ?? 'formato desconocido'}.`);
  }
  return fromPlainDocument(result.data.document);
}
