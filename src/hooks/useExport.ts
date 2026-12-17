import { useCallback } from 'react';
import { useReactFlow } from '@xyflow/react';
import { activeDiagramName, selectDocument, useFlowStore } from '@/store/flowStore';
import { captureDiagram, type ImageFormat } from '@/lib/export/image';
import { dataUrlToBlob, datedFilename, downloadBlob, downloadText, DownloadDeclinedError } from '@/lib/export/download';
import { exportDrawio, importDrawio, DrawioError } from '@/lib/export/drawio';
import { serializeToMermaid } from '@/lib/mermaid/serialize';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { analyzeMermaidCode } from '@/lib/mermaid/analyze';
import { renderMermaidSvg } from '@/lib/mermaid/runtime';
import { buildProjectFile, parseProjectFile, ProjectFileError } from '@/lib/schema';
import { buildShareUrl } from '@/lib/share';
import { translateMessage, type Message } from '@/lib/i18n';
import type { FlowEdge, FlowNode } from '@/types/flow';
import { tNow } from './useT';

const BACKGROUND = { light: '#ffffff', dark: '#0b1120' } as const;

function errorText(error: unknown): string {
  const language = useFlowStore.getState().language;
  if (error instanceof ProjectFileError || error instanceof DrawioError) return translateMessage(language, error.msg);
  return error instanceof Error ? error.message : String(error);
}

function reportExportError(error: unknown, prefixKey: Parameters<typeof tNow>[0]): void {
  const { notify } = useFlowStore.getState();
  if (error instanceof DownloadDeclinedError) notify('info', tNow('export.cancelled'));
  else notify('error', `${tNow(prefixKey)}: ${errorText(error)}`);
}

/** Nombre de archivo a partir del nombre del diagrama (letras, números, espacios, guiones). */
function fileBase(): string {
  const name = activeDiagramName(useFlowStore.getState())
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return name || 'diagrama';
}

const nameFor = (extension: string) => `${fileBase()}-${datedFilename(extension).replace(/^diagrama-/, '')}`;

/** Exportación (PNG, SVG, PDF, portapapeles, Mermaid, JSON, draw.io) e importación de archivos. */
export function useExport() {
  const { getNodes, getNodesBounds, fitView } = useReactFlow<FlowNode, FlowEdge>();

  const capture = useCallback(
    async (format: ImageFormat, pixelRatio = 2) => {
      const nodes = getNodes();
      if (nodes.length === 0) throw new Error(tNow('export.empty'));
      // Se deselecciona para que la imagen no incluya halos ni barras de acciones.
      useFlowStore.getState().clearSelection();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))));
      const bounds = getNodesBounds(nodes);
      const dataUrl = await captureDiagram({ format, bounds, background: BACKGROUND[useFlowStore.getState().theme], pixelRatio });
      return { dataUrl, bounds };
    },
    [getNodes, getNodesBounds],
  );

  const exportImage = useCallback(
    async (format: ImageFormat) => {
      try {
        const { dataUrl } = await capture(format);
        await downloadBlob(dataUrlToBlob(dataUrl), nameFor(format));
        useFlowStore.getState().notify('success', tNow('export.imageDone', { format: format.toUpperCase() }));
      } catch (error) {
        reportExportError(error, 'export.imageFailed');
      }
    },
    [capture],
  );

  const exportPdf = useCallback(async () => {
    try {
      const { dataUrl, bounds } = await capture('png', 2);
      const { jsPDF } = await import('jspdf');
      const padding = 40;
      const width = Math.ceil(bounds.width + padding * 2);
      const height = Math.ceil(bounds.height + padding * 2);
      const pdf = new jsPDF({ orientation: width >= height ? 'landscape' : 'portrait', unit: 'px', format: [width, height], hotfixes: ['px_scaling'] });
      pdf.setProperties({ title: activeDiagramName(useFlowStore.getState()), creator: 'Flowchart Studio' });
      pdf.addImage(dataUrl, 'PNG', 0, 0, width, height);
      await downloadBlob(pdf.output('blob'), nameFor('pdf'));
      useFlowStore.getState().notify('success', tNow('export.pdfDone'));
    } catch (error) {
      reportExportError(error, 'export.pdfFailed');
    }
  }, [capture]);

  const copyImage = useCallback(async () => {
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error(tNow('export.clipboardUnsupported'));
      // Safari exige crear el ClipboardItem dentro del gesto: se le pasa una promesa del Blob.
      const blob = capture('png').then(({ dataUrl }) => dataUrlToBlob(dataUrl));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      useFlowStore.getState().notify('success', tNow('export.copied'));
    } catch (error) {
      reportExportError(error, 'export.copyFailed');
    }
  }, [capture]);

  const exportMermaidSvg = useCallback(async () => {
    const state = useFlowStore.getState();
    try {
      if (state.nodes.length === 0) throw new Error(tNow('export.empty'));
      const svg = await renderMermaidSvg(serializeToMermaid(selectDocument(state), { includeLayout: false }), state.theme);
      await downloadText(svg, nameFor('mermaid.svg'), 'image/svg+xml');
      state.notify('success', tNow('export.mermaidSvgDone'));
    } catch (error) {
      reportExportError(error, 'export.mermaidSvgFailed');
    }
  }, []);

  const exportMermaidCode = useCallback(async () => {
    try {
      await downloadText(serializeToMermaid(selectDocument(useFlowStore.getState())), nameFor('mmd'), 'text/plain');
      useFlowStore.getState().notify('success', tNow('export.mmdDone'));
    } catch (error) {
      reportExportError(error, 'export.fileFailed');
    }
  }, []);

  const exportProject = useCallback(async () => {
    const state = useFlowStore.getState();
    try {
      await downloadText(JSON.stringify(buildProjectFile(selectDocument(state), activeDiagramName(state)), null, 2), nameFor('json'), 'application/json');
      state.notify('success', tNow('export.jsonDone'));
    } catch (error) {
      reportExportError(error, 'export.fileFailed');
    }
  }, []);

  const exportDrawioFile = useCallback(async () => {
    const state = useFlowStore.getState();
    try {
      await downloadText(exportDrawio(selectDocument(state), activeDiagramName(state)), nameFor('drawio'), 'application/xml');
      state.notify('success', tNow('export.drawioDone'));
    } catch (error) {
      reportExportError(error, 'export.fileFailed');
    }
  }, []);

  const copyShareLink = useCallback(async (): Promise<string | null> => {
    const state = useFlowStore.getState();
    const url = buildShareUrl(selectDocument(state), activeDiagramName(state));
    try {
      await navigator.clipboard.writeText(url);
      state.notify('success', tNow('share.linkCopied'));
    } catch {
      state.notify('info', tNow('share.copyManually'));
    }
    return url;
  }, []);

  const importFile = useCallback(
    async (file: File) => {
      const store = useFlowStore.getState();
      try {
        const text = await file.text();
        const lower = file.name.toLowerCase();
        let warnings: Message[] = [];
        const baseName = file.name.replace(/\.[^.]+$/, '');
        if (lower.endsWith('.drawio') || lower.endsWith('.xml') || text.trimStart().startsWith('<')) {
          const result = await importDrawio(text);
          store.newDiagram(result.name && result.name !== 'draw.io' ? result.name : baseName, result.doc);
          warnings = result.warnings;
        } else if (lower.endsWith('.json') || text.trimStart().startsWith('{')) {
          const result = parseProjectFile(text);
          store.newDiagram(result.name || baseName, result.doc);
          warnings = result.warnings;
        } else {
          const analysis = await analyzeMermaidCode(text, store.theme);
          if (!analysis.ok) throw new Error(translateMessage(store.language, analysis.error.msg));
          const merged = mergeParsedGraph(analysis.parsed, { nodes: [], edges: [], direction: analysis.parsed.direction });
          store.newDiagram(baseName, merged.doc);
          warnings = [...analysis.parsed.warnings, ...merged.warnings];
        }
        useFlowStore.getState().setCodeStatus({ error: null, warnings });
        useFlowStore.getState().notify(
          'success',
          warnings.length > 0 ? tNow('import.doneWithWarnings', { name: file.name, count: warnings.length }) : tNow('import.done', { name: file.name }),
        );
        setTimeout(() => void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 }), 80);
      } catch (error) {
        useFlowStore.getState().notify('error', tNow('import.failed', { name: file.name, reason: errorText(error) }));
      }
    },
    [fitView],
  );

  return { exportImage, exportPdf, copyImage, exportMermaidSvg, exportMermaidCode, exportProject, exportDrawioFile, copyShareLink, importFile };
}
