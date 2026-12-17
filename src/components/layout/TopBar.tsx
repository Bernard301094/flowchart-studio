import { useEffect, useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  Braces,
  ChevronDown,
  ClipboardCopy,
  Command,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  LayoutTemplate,
  Maximize,
  Moon,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Redo2,
  Search,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Workflow,
} from 'lucide-react';
import { activeDiagramName, useFlowStore } from '@/store/flowStore';
import { createEmptyDocument } from '@/store/initialDocument';
import { LANGUAGES, type FlowEdge, type FlowNode } from '@/types/flow';
import type { MessageKey } from '@/lib/i18n';
import { useHistory } from '@/hooks/useHistory';
import { useExport } from '@/hooks/useExport';
import { useT } from '@/hooks/useT';
import { IMPORT_EVENT, MOD } from '@/hooks/useCommands';
import type { AIStatus } from '@/hooks/useAI';
import { IconButton } from '@/components/ui/IconButton';
import { Menu, type MenuItem } from '@/components/ui/Menu';

function Divider() {
  return <span className="mx-1 hidden h-5 w-px bg-slate-200 lg:block dark:bg-slate-800" aria-hidden="true" />;
}

function PeerAvatars() {
  const peers = useFlowStore((state) => state.peers);
  const status = useFlowStore((state) => state.collabStatus);
  const t = useT();
  if (status === 'idle') return null;
  return (
    <div className="hidden items-center gap-1 sm:flex" title={t('collab.title')}>
      <span className={`h-2 w-2 rounded-full ${status === 'connected' ? 'bg-emerald-500' : status === 'error' ? 'bg-red-500' : 'animate-pulse bg-amber-400'}`} />
      <div className="flex -space-x-2">
        {peers.slice(0, 4).map((peer) => (
          <span
            key={peer.connectionId}
            title={peer.name}
            className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[11px] font-semibold text-white dark:border-slate-950"
            style={{ background: peer.color }}
          >
            {peer.name.slice(0, 1).toUpperCase()}
          </span>
        ))}
        {peers.length > 4 && <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[11px] dark:border-slate-950 dark:bg-slate-700">+{peers.length - 4}</span>}
      </div>
    </div>
  );
}

export function TopBar({ aiStatus }: { aiStatus: AIStatus | null }) {
  const { undo, redo, canUndo, canRedo } = useHistory();
  const { fitView } = useReactFlow<FlowNode, FlowEdge>();
  const theme = useFlowStore((state) => state.theme);
  const language = useFlowStore((state) => state.language);
  const panelOpen = useFlowStore((state) => state.panelOpen);
  const library = useFlowStore((state) => state.library);
  const activeId = useFlowStore((state) => state.activeDiagramId);
  const diagramName = useFlowStore(activeDiagramName);
  const store = useFlowStore;
  const exporter = useExport();
  const fileInput = useRef<HTMLInputElement>(null);
  const t = useT();
  const aiEnabled = aiStatus?.enabled === true;

  useEffect(() => {
    const open = () => fileInput.current?.click();
    window.addEventListener(IMPORT_EVENT, open);
    return () => window.removeEventListener(IMPORT_EVENT, open);
  }, []);

  const refit = () => setTimeout(() => void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 }), 60);

  const diagramItems: MenuItem[] = [
    ...Object.values(library)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 12)
      .map((entry) => ({
        label: entry.name,
        checked: entry.id === activeId,
        onSelect: () => {
          store.getState().switchDiagram(entry.id);
          refit();
        },
      })),
    { label: t('diagrams.newBlank'), icon: <FilePlus2 size={16} />, divider: true, onSelect: () => void store.getState().newDiagram(t('diagrams.untitled'), createEmptyDocument()) },
    { label: t('templates.open'), icon: <LayoutTemplate size={16} />, onSelect: () => store.getState().setModal('templates') },
    { label: t('diagrams.rename'), icon: <Pencil size={16} />, divider: true, onSelect: () => store.getState().setModal('rename') },
    { label: t('diagrams.duplicate'), icon: <Copy size={16} />, onSelect: () => void store.getState().duplicateDiagram(activeId) },
    {
      label: t('diagrams.delete'),
      icon: <Trash2 size={16} />,
      danger: true,
      onSelect: () => store.getState().setModal('delete-diagram'),
    },
  ];

  const exportItems: MenuItem[] = [
    { label: t('export.png'), hint: '.png', icon: <ImageIcon size={16} />, onSelect: () => void exporter.exportImage('png') },
    { label: t('export.svg'), hint: '.svg', icon: <FileImage size={16} />, onSelect: () => void exporter.exportImage('svg') },
    { label: t('export.mermaidSvg'), hint: '.svg', icon: <FileImage size={16} />, onSelect: () => void exporter.exportMermaidSvg() },
    { label: t('export.pdf'), hint: '.pdf', icon: <FileText size={16} />, onSelect: () => void exporter.exportPdf() },
    { label: t('export.copyImage'), icon: <ClipboardCopy size={16} />, onSelect: () => void exporter.copyImage() },
    { label: t('export.mmd'), hint: '.mmd', icon: <FileCode2 size={16} />, divider: true, onSelect: () => void exporter.exportMermaidCode() },
    { label: t('export.json'), hint: '.json', icon: <Braces size={16} />, onSelect: () => void exporter.exportProject() },
    { label: t('export.drawio'), hint: '.drawio', icon: <FileCode2 size={16} />, onSelect: () => void exporter.exportDrawioFile() },
  ];

  const languageItems: MenuItem[] = LANGUAGES.map((code) => ({
    label: t(`language.${code}` as MessageKey),
    checked: code === language,
    onSelect: () => store.getState().setLanguage(code),
  }));

  const moreItems: MenuItem[] = [
    { label: t('action.autoLayout'), icon: <LayoutDashboard size={16} />, onSelect: () => { store.getState().autoLayout(); refit(); } },
    { label: t('action.fitView'), icon: <Maximize size={16} />, onSelect: refit },
    { label: t('search.open'), icon: <Search size={16} />, hint: `${MOD}+F`, onSelect: () => store.getState().setSearchOpen(true) },
    { label: t('cmd.title'), icon: <Command size={16} />, hint: `${MOD}+K`, onSelect: () => store.getState().setModal('commands') },
    { label: t('templates.open'), icon: <LayoutTemplate size={16} />, divider: true, onSelect: () => store.getState().setModal('templates') },
    ...(aiEnabled ? [{ label: t('ai.title'), icon: <Sparkles size={16} />, onSelect: () => store.getState().setModal('ai') }] : []),
    { label: t('share.title'), icon: <Share2 size={16} />, onSelect: () => store.getState().setModal('share') },
    { label: t('import.open'), icon: <Upload size={16} />, onSelect: () => fileInput.current?.click() },
    { label: theme === 'dark' ? t('action.lightMode') : t('action.darkMode'), icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />, divider: true, onSelect: () => store.getState().toggleTheme() },
    ...languageItems.map((item) => ({ ...item, icon: <Languages size={16} /> })),
  ];

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 sm:px-3 dark:border-slate-800 dark:bg-slate-950">
      <span className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white" aria-hidden="true">
        <Workflow size={18} />
      </span>
      <Menu
        align="left"
        header={<p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">{t('diagrams.title')}</p>}
        trigger={({ toggle, open }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-label={t('diagrams.title')}
            className="flex max-w-[34vw] min-w-0 items-center gap-1 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100 sm:max-w-64 dark:hover:bg-slate-800"
          >
            <span className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{diagramName || t('diagrams.untitled')}</span>
            <ChevronDown size={14} className="shrink-0 text-slate-400" />
          </button>
        )}
        items={diagramItems}
      />

      <Divider />
      <IconButton label={`${t('action.undo')} (${MOD}+Z)`} icon={<Undo2 size={18} />} onClick={undo} disabled={!canUndo} />
      <IconButton label={`${t('action.redo')} (${MOD}+Y)`} icon={<Redo2 size={18} />} onClick={redo} disabled={!canRedo} />
      <Divider />
      <div className="hidden items-center gap-1 lg:flex">
        <IconButton label={t('action.autoLayout')} icon={<LayoutDashboard size={18} />} onClick={() => { store.getState().autoLayout(); refit(); }} />
        <IconButton label={t('action.fitView')} icon={<Maximize size={18} />} onClick={refit} />
        <IconButton label={`${t('search.open')} (${MOD}+F)`} icon={<Search size={18} />} onClick={() => store.getState().setSearchOpen(true)} />
        <IconButton label={`${t('cmd.title')} (${MOD}+K)`} icon={<Command size={18} />} onClick={() => store.getState().setModal('commands')} />
      </div>

      <div className="ml-auto flex items-center gap-1">
        <PeerAvatars />
        <div className="hidden items-center gap-1 lg:flex">
          <IconButton label={t('templates.open')} icon={<LayoutTemplate size={18} />} onClick={() => store.getState().setModal('templates')} />
          {aiEnabled && <IconButton label={t('ai.title')} icon={<Sparkles size={18} />} onClick={() => store.getState().setModal('ai')} />}
          <IconButton label={t('share.title')} icon={<Share2 size={18} />} onClick={() => store.getState().setModal('share')} />
          <IconButton label={t('import.open')} icon={<Upload size={18} />} onClick={() => fileInput.current?.click()} />
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".json,.mmd,.mermaid,.txt,.drawio,.xml,application/json,text/plain,application/xml"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void exporter.importFile(file);
          }}
        />
        <Menu
          align="right"
          trigger={({ toggle, open }) => (
            <button
              type="button"
              onClick={toggle}
              aria-expanded={open}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:px-3"
            >
              <Download size={17} />
              <span className="hidden sm:inline">{t('export.title')}</span>
              <ChevronDown size={14} className="hidden sm:block" />
            </button>
          )}
          items={exportItems}
        />
        <Divider />
        <div className="hidden items-center gap-1 lg:flex">
          <Menu
            align="right"
            trigger={({ toggle }) => <IconButton label={t('language.label')} icon={<Languages size={18} />} onClick={toggle} />}
            items={languageItems}
          />
          <IconButton
            label={theme === 'dark' ? t('action.lightMode') : t('action.darkMode')}
            icon={theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            onClick={() => store.getState().toggleTheme()}
          />
        </div>
        <div className="lg:hidden">
          <Menu align="right" trigger={({ toggle }) => <IconButton label={t('action.more')} icon={<MoreHorizontal size={18} />} onClick={toggle} />} items={moreItems} />
        </div>
        <IconButton
          label={panelOpen ? t('action.hidePanel') : t('action.showPanel')}
          icon={panelOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
          onClick={() => store.getState().setPanelOpen(!panelOpen)}
          active={panelOpen}
        />
      </div>
    </header>
  );
}
