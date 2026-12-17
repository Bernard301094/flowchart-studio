import { useMemo } from 'react';
import { useReactFlow } from '@xyflow/react';
import { useFlowStore } from '@/store/flowStore';
import { createEmptyDocument } from '@/store/initialDocument';
import { DIRECTIONS, LANGUAGES, type FlowEdge, type FlowNode } from '@/types/flow';
import { SHAPE_IDS } from '@/lib/shapes/registry';
import type { MessageKey } from '@/lib/i18n';
import { useExport } from './useExport';
import { useNodePlacement } from './useNodePlacement';
import { useT } from './useT';
import { collaborationAvailable } from './useCollaboration';

export interface Command {
  id: string;
  label: string;
  section: string;
  shortcut?: string;
  keywords?: string;
  run: () => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';

/** Evento para abrir el selector de archivos de importación desde cualquier parte. */
export const IMPORT_EVENT = 'flowchart-studio:import';
export function requestImport(): void {
  window.dispatchEvent(new Event(IMPORT_EVENT));
}

/** Todas las acciones de la app, para la paleta de comandos (Ctrl+K). */
export function useCommands(aiEnabled: boolean): Command[] {
  const t = useT();
  const store = useFlowStore;
  const library = useFlowStore((state) => state.library);
  const activeId = useFlowStore((state) => state.activeDiagramId);
  const { fitView, zoomIn, zoomOut } = useReactFlow<FlowNode, FlowEdge>();
  const exporter = useExport();
  const { placeAtViewportCenter } = useNodePlacement();

  return useMemo(() => {
    const s = () => store.getState();
    const section = (key: MessageKey) => t(key);
    const refit = () => setTimeout(() => void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 }), 60);
    const commands: Command[] = [
      { id: 'undo', section: section('cmd.section.edit'), label: t('action.undo'), shortcut: `${MOD}+Z`, run: () => s().undo() },
      { id: 'redo', section: section('cmd.section.edit'), label: t('action.redo'), shortcut: `${MOD}+Y`, run: () => s().redo() },
      { id: 'copy', section: section('cmd.section.edit'), label: t('action.copy'), shortcut: `${MOD}+C`, run: () => void s().copySelection() },
      { id: 'cut', section: section('cmd.section.edit'), label: t('action.cut'), shortcut: `${MOD}+X`, run: () => void s().cutSelection() },
      { id: 'paste', section: section('cmd.section.edit'), label: t('action.paste'), shortcut: `${MOD}+V`, run: () => void s().paste() },
      { id: 'duplicate', section: section('cmd.section.edit'), label: t('action.duplicate'), shortcut: `${MOD}+D`, run: () => void s().duplicateSelection() },
      { id: 'select-all', section: section('cmd.section.edit'), label: t('action.selectAll'), shortcut: `${MOD}+A`, run: () => s().selectAll() },
      { id: 'delete', section: section('cmd.section.edit'), label: t('action.delete'), shortcut: 'Supr', run: () => s().deleteSelected() },
      { id: 'group', section: section('cmd.section.edit'), label: t('group.groupSelection'), shortcut: `${MOD}+G`, run: () => void s().groupSelection('group') },
      { id: 'lane', section: section('cmd.section.edit'), label: t('group.laneSelection'), run: () => void s().groupSelection('lane') },
      {
        id: 'ungroup',
        section: section('cmd.section.edit'),
        label: t('group.ungroup'),
        shortcut: `${MOD}+⇧+G`,
        run: () => {
          const group = s().nodes.find((node) => node.selected && node.type === 'group');
          if (group) s().ungroup(group.id);
        },
      },
      {
        id: 'add-child',
        section: section('cmd.section.edit'),
        label: t('action.addChild'),
        shortcut: 'Tab',
        run: () => {
          const node = s().nodes.find((candidate) => candidate.selected && candidate.type !== 'group');
          if (node) s().addChildNode(node.id);
        },
      },
      { id: 'search', section: section('cmd.section.edit'), label: t('search.open'), shortcut: `${MOD}+F`, run: () => s().setSearchOpen(true) },

      { id: 'fit', section: section('cmd.section.view'), label: t('action.fitView'), shortcut: '⇧+1', run: refit },
      { id: 'zoom-in', section: section('cmd.section.view'), label: t('action.zoomIn'), shortcut: '+', run: () => void zoomIn({ duration: 200 }) },
      { id: 'zoom-out', section: section('cmd.section.view'), label: t('action.zoomOut'), shortcut: '-', run: () => void zoomOut({ duration: 200 }) },
      {
        id: 'layout',
        section: section('cmd.section.view'),
        label: t('action.autoLayout'),
        shortcut: '⇧+L',
        run: () => {
          s().autoLayout();
          refit();
        },
      },
      { id: 'snap', section: section('cmd.section.view'), label: t('canvas.snap'), run: () => s().toggleSnapToGrid() },
      { id: 'panel', section: section('cmd.section.view'), label: t('action.togglePanel'), run: () => s().setPanelOpen(!s().panelOpen) },
      { id: 'tab-code', section: section('cmd.section.view'), label: t('panel.code'), run: () => s().setPanelTab('code') },
      { id: 'tab-props', section: section('cmd.section.view'), label: t('panel.properties'), run: () => s().setPanelTab('properties') },
      {
        id: 'preview',
        section: section('cmd.section.view'),
        label: t('code.preview'),
        run: () => {
          s().setPanelTab('code');
          s().togglePreview();
        },
      },

      {
        id: 'new',
        section: section('cmd.section.file'),
        label: t('diagrams.newBlank'),
        run: () => {
          s().newDiagram(t('diagrams.untitled'), createEmptyDocument());
        },
      },
      { id: 'templates', section: section('cmd.section.file'), label: t('templates.open'), run: () => s().setModal('templates') },
      { id: 'rename', section: section('cmd.section.file'), label: t('diagrams.rename'), run: () => s().setModal('rename') },
      { id: 'duplicate-diagram', section: section('cmd.section.file'), label: t('diagrams.duplicate'), run: () => void s().duplicateDiagram(s().activeDiagramId) },
      { id: 'import', section: section('cmd.section.file'), label: t('import.open'), run: requestImport },
      { id: 'share', section: section('cmd.section.file'), label: t('share.title'), run: () => s().setModal('share') },
      ...(aiEnabled ? [{ id: 'ai', section: section('cmd.section.file'), label: t('ai.title'), run: () => s().setModal('ai') }] : []),
      ...(collaborationAvailable ? [{ id: 'collab', section: section('cmd.section.file'), label: t('collab.start'), run: () => s().setModal('share') }] : []),

      { id: 'export-png', section: section('cmd.section.export'), label: t('export.png'), run: () => void exporter.exportImage('png') },
      { id: 'export-svg', section: section('cmd.section.export'), label: t('export.svg'), run: () => void exporter.exportImage('svg') },
      { id: 'export-mermaid-svg', section: section('cmd.section.export'), label: t('export.mermaidSvg'), run: () => void exporter.exportMermaidSvg() },
      { id: 'export-pdf', section: section('cmd.section.export'), label: t('export.pdf'), run: () => void exporter.exportPdf() },
      { id: 'copy-image', section: section('cmd.section.export'), label: t('export.copyImage'), run: () => void exporter.copyImage() },
      { id: 'export-mmd', section: section('cmd.section.export'), label: t('export.mmd'), run: () => void exporter.exportMermaidCode() },
      { id: 'export-json', section: section('cmd.section.export'), label: t('export.json'), run: () => void exporter.exportProject() },
      { id: 'export-drawio', section: section('cmd.section.export'), label: t('export.drawio'), run: () => void exporter.exportDrawioFile() },
      { id: 'share-link', section: section('cmd.section.export'), label: t('share.copyLink'), run: () => void exporter.copyShareLink() },

      { id: 'add-group', section: section('cmd.section.shapes'), label: `${t('palette.add')}: ${t('group.group')}`, run: () => void placeAtViewportCenter('group:group') },
      { id: 'add-lane', section: section('cmd.section.shapes'), label: `${t('palette.add')}: ${t('group.lane')}`, run: () => void placeAtViewportCenter('group:lane') },
      ...SHAPE_IDS.map((shape) => ({
        id: `add-${shape}`,
        section: section('cmd.section.shapes'),
        label: `${t('palette.add')}: ${t(`shape.${shape}` as MessageKey)}`,
        keywords: shape,
        run: () => void placeAtViewportCenter(shape),
      })),

      ...Object.values(library)
        .filter((entry) => entry.id !== activeId)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((entry) => ({
          id: `open-${entry.id}`,
          section: section('cmd.section.diagrams'),
          label: `${t('diagrams.open')}: ${entry.name}`,
          run: () => {
            s().switchDiagram(entry.id);
            refit();
          },
        })),

      { id: 'theme', section: section('cmd.section.preferences'), label: t('action.toggleTheme'), run: () => s().toggleTheme() },
      ...LANGUAGES.map((language) => ({
        id: `lang-${language}`,
        section: section('cmd.section.preferences'),
        label: `${t('language.label')}: ${t(`language.${language}` as MessageKey)}`,
        run: () => s().setLanguage(language),
      })),
      ...DIRECTIONS.map((direction) => ({
        id: `dir-${direction}`,
        section: section('cmd.section.preferences'),
        label: `${t('props.direction')}: ${t(`direction.${direction}` as MessageKey)}`,
        run: () => s().setDirection(direction),
      })),
    ];
    return commands;
  }, [t, store, library, activeId, fitView, zoomIn, zoomOut, exporter, placeAtViewportCenter, aiEnabled]);
}
