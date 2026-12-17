import { z } from 'zod';
import { DEFAULT_EDGE_DATA, type FlowDocument, type FlowEdge, type FlowNode, type FlowNodeType } from '@/types/flow';
import { SHAPE_IDS } from '@/lib/shapes/registry';
import { orderByParent } from '@/lib/groups';
import { msg, type Message } from '@/lib/i18n';

const nodeTypeSchema = z.enum([...SHAPE_IDS, 'group'] as [FlowNodeType, ...FlowNodeType[]]);
const directionSchema = z.enum(['TD', 'LR', 'BT', 'RL']);
const finite = z.number().finite();
const color = z.string().max(64);

const styleSchema = z
  .object({
    fill: color.optional(),
    stroke: color.optional(),
    color: color.optional(),
    fontSize: z.number().int().min(6).max(96).optional(),
  })
  .optional();

const nodeSchema = z.object({
  id: z.string().min(1).max(128),
  type: nodeTypeSchema,
  position: z.object({ x: finite, y: finite }),
  parentId: z.string().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  data: z.object({
    label: z.string(),
    style: styleSchema,
    variant: z.enum(['group', 'lane']).optional(),
    direction: directionSchema.optional(),
  }),
});

const edgeSchema = z.object({
  id: z.string().min(1).max(256),
  source: z.string().min(1),
  target: z.string().min(1),
  data: z
    .object({
      label: z.string().default(''),
      lineType: z.enum(['smoothstep', 'bezier', 'straight', 'step']).default(DEFAULT_EDGE_DATA.lineType),
      stroke: z.enum(['solid', 'dashed', 'thick']).default(DEFAULT_EDGE_DATA.stroke),
      arrow: z.boolean().default(DEFAULT_EDGE_DATA.arrow),
      color: color.optional(),
      waypoints: z.array(z.object({ x: finite, y: finite })).max(64).optional(),
    })
    .default({ ...DEFAULT_EDGE_DATA }),
});

export const documentSchema = z.object({
  direction: directionSchema.default('TD'),
  nodes: z.array(nodeSchema),
  edges: z.array(edgeSchema),
});

export type PlainDocument = z.infer<typeof documentSchema>;

export const PROJECT_APP_ID = 'flowchart-studio';
export const PROJECT_VERSION = 2;

export const projectFileSchema = z.object({
  app: z.literal(PROJECT_APP_ID),
  version: z.union([z.literal(1), z.literal(2)]),
  name: z.string().optional(),
  exportedAt: z.string().optional(),
  document: documentSchema,
});

export type ProjectFile = z.infer<typeof projectFileSchema>;

/** Elimina el estado transitorio de React Flow (selección, medidas) para guardar, compartir o exportar. */
export function toPlainDocument(doc: FlowDocument): PlainDocument {
  return {
    direction: doc.direction,
    nodes: doc.nodes.map((node) => ({
      id: node.id,
      type: node.type ?? 'process',
      position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
      ...(node.parentId ? { parentId: node.parentId } : {}),
      ...(node.type === 'group' && node.width ? { width: Math.round(node.width) } : {}),
      ...(node.type === 'group' && node.height ? { height: Math.round(node.height) } : {}),
      data: {
        label: node.data.label,
        ...(node.data.style && Object.keys(node.data.style).length > 0 ? { style: node.data.style } : {}),
        ...(node.type === 'group' ? { variant: node.data.variant ?? 'group' } : {}),
        ...(node.type === 'group' && node.data.direction ? { direction: node.data.direction } : {}),
      },
    })),
    edges: doc.edges.map((edge) => {
      const data = { ...DEFAULT_EDGE_DATA, ...edge.data };
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        data: {
          label: data.label,
          lineType: data.lineType,
          stroke: data.stroke,
          arrow: data.arrow,
          ...(data.color ? { color: data.color } : {}),
          ...(data.waypoints?.length ? { waypoints: data.waypoints.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) } : {}),
        },
      };
    }),
  };
}

export interface DocumentValidation {
  doc: FlowDocument;
  warnings: Message[];
}

/** Convierte un documento validado al modelo del editor, descartando referencias rotas. */
export function fromPlainDocument(plain: PlainDocument): DocumentValidation {
  const warnings: Message[] = [];
  const seen = new Set<string>();
  const nodes: FlowNode[] = [];
  for (const node of plain.nodes) {
    if (seen.has(node.id)) {
      warnings.push(msg('warn.duplicateNode', { id: node.id }));
      continue;
    }
    seen.add(node.id);
    nodes.push({
      id: node.id,
      type: node.type,
      position: node.position,
      ...(node.parentId ? { parentId: node.parentId } : {}),
      ...(node.type === 'group' ? { width: node.width ?? 240, height: node.height ?? 160 } : {}),
      data: {
        label: node.data.label,
        ...(node.data.style ? { style: node.data.style } : {}),
        ...(node.type === 'group' ? { variant: node.data.variant ?? 'group' } : {}),
        ...(node.type === 'group' && node.data.direction ? { direction: node.data.direction } : {}),
      },
    });
  }
  const edgeIds = new Set<string>();
  const edges: FlowEdge[] = [];
  for (const edge of plain.edges) {
    if (!seen.has(edge.source) || !seen.has(edge.target) || edge.source === edge.target) {
      warnings.push(msg('warn.brokenEdge', { id: edge.id }));
      continue;
    }
    if (edgeIds.has(edge.id)) {
      warnings.push(msg('warn.duplicateEdge', { id: edge.id }));
      continue;
    }
    edgeIds.add(edge.id);
    edges.push({ id: edge.id, type: 'editable', source: edge.source, target: edge.target, data: edge.data });
  }
  return { doc: { nodes: orderByParent(nodes), edges, direction: plain.direction }, warnings };
}

export function buildProjectFile(doc: FlowDocument, name: string): ProjectFile {
  return {
    app: PROJECT_APP_ID,
    version: PROJECT_VERSION,
    name,
    exportedAt: new Date().toISOString(),
    document: toPlainDocument(doc),
  };
}

export class ProjectFileError extends Error {
  readonly msg: Message;
  constructor(message: Message) {
    super(message.key);
    this.msg = message;
  }
}

/** Lee un archivo de proyecto JSON. Lanza ProjectFileError con un mensaje traducible si no es válido. */
export function parseProjectFile(text: string): DocumentValidation & { name?: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError(msg('import.invalidJson'));
  }
  const result = projectFileSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ProjectFileError(msg('import.invalidProject', { path: issue?.path.join('.') || '—', reason: issue?.message ?? '' }));
  }
  return { ...fromPlainDocument(result.data.document), name: result.data.name };
}
