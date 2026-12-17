import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import { selectDocument, useFlowStore } from '@/store/flowStore';
import { captureDiagram, type ImageFormat } from '@/lib/export/image';
import { dataUrlToBlob, datedFilename, downloadBlob, downloadText, DownloadDeclinedError } from '@/lib/export/download';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { analyzeMermaidCode } from '@/lib/mermaid/analyze';
import { renderMermaidSvg } from '@/lib/mermaid/runtime';
import { buildProjectFile, parseProjectFile } from '@/lib/schema';
import type { FlowEdge, FlowNode } from '@/types/flow';

const BACKGROUND = { light: '#ffffff', dark: '#0b1120' } as const;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Avisa del resultado de una exportación; cancelar la confirmación de descarga no es un error. */
function reportExportError(error: unknown, prefix: string): void {
  const { notify } = useFlowStore.getState();
  if (error instanceof DownloadDeclinedError) notify('info', 'Descarga cancelada.');
  else notify('error', `${prefix}: ${errorMessage(error)}`);
}

/** Exportación (PNG, SVG, SVG Mermaid, .mmd, JSON) e importación (JSON de proyecto o .mmd). */
export function useExport() {
  const { getNodes, getNodesBounds, fitView } = useReactFlow<FlowNode, FlowEdge>();

  const exportImage = useCallback(
    async (format: ImageFormat) => {
      const { notify, theme } = useFlowStore.getState();
      const nodes = getNodes();
      if (nodes.length === 0) {
        notify('info', 'El lienzo está vacío: añade nodos antes de exportar.');
        return;
      }
      try {
        // Se deselecciona para que la imagen no incluya halos ni barras de acciones; se esperan dos fotogramas para el repintado.
        useFlowStore.getState().clearSelection();
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))));
        const dataUrl = await captureDiagram({ format, bounds: getNodesBounds(nodes), background: BACKGROUND[theme] });
        await downloadBlob(dataUrlToBlob(dataUrl), datedFilename(format));
        notify('success', `Imagen ${format.toUpperCase()} exportada.`);
      } catch (error) {
        reportExportError(error, 'No se pudo exportar la imagen');
      }
    },
    [getNodes, getNodesBounds],
  );

  const exportMermaidSvg = useCallback(async () => {
    const state = useFlowStore.getState();
    if (state.nodes.length === 0) {
      state.notify('info', 'El lienzo está vacío: añade nodos antes de exportar.');
      return;
    }
    try {
      const code = serializeToMermaid(selectDocument(state), { includeLayout: false });
      const svg = await renderMermaidSvg(code, state.theme);
      await downloadText(svg, datedFilename('mermaid.svg'), 'image/svg+xml');
      state.notify('success', 'SVG renderizado por Mermaid exportado.');
    } catch (error) {
      reportExportError(error, 'No se pudo exportar el SVG de Mermaid');
    }
  }, []);

  const exportMermaidCode = useCallback(async () => {
    const state = useFlowStore.getState();
    try {
      await downloadText(serializeToMermaid(selectDocument(state)), datedFilename('mmd'), 'text/plain');
      state.notify('success', 'Código Mermaid (.mmd) exportado.');
    } catch (error) {
      reportExportError(error, 'No se pudo exportar el código');
    }
  }, []);

  const exportProject = useCallback(async () => {
    const state = useFlowStore.getState();
    try {
      await downloadText(JSON.stringify(buildProjectFile(selectDocument(state)), null, 2), datedFilename('json'), 'application/json');
      state.notify('success', 'Proyecto JSON exportado.');
    } catch (error) {
      reportExportError(error, 'No se pudo exportar el proyecto');
    }
  }, []);

  const importFile = useCallback(
    async (file: File) => {
      const store = useFlowStore.getState();
      try {
        const text = await file.text();
        const looksLikeJson = file.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('{');
        let warnings: string[];
        if (looksLikeJson) {
          const result = parseProjectFile(text);
          store.replaceDocument(result.doc, 'canvas');
          warnings = result.warnings;
        } else {
          const analysis = await analyzeMermaidCode(text, store.theme);
          if (!analysis.ok) throw new Error(analysis.error.message);
          const parsed = analysis.parsed;
          const merged = mergeParsedGraph(parsed, { nodes: [], edges: [], direction: parsed.direction });
          store.replaceDocument(merged.doc, 'canvas');
          warnings = [...parsed.warnings, ...merged.warnings];
        }
        useFlowStore.getState().setCodeStatus({ error: null, warnings });
        const suffix = warnings.length > 0 ? ` (${warnings.length} aviso${warnings.length > 1 ? 's' : ''} en el panel de código)` : '';
        useFlowStore.getState().notify('success', `"${file.name}" importado${suffix}. Ctrl+Z para deshacer.`);
        setTimeout(() => void fitView({ padding: 0.2, duration: 300 }), 60);
      } catch (error) {
        useFlowStore.getState().notify('error', `No se pudo importar "${file.name}": ${errorMessage(error)}`);
      }
    },
    [fitView],
  );

  return { exportImage, exportMermaidSvg, exportMermaidCode, exportProject, importFile };
}
