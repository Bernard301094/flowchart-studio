import { useRef } from 'react';
import { useReactFlow } from '@xyflow/react';
import {
  Braces,
  ChevronDown,
  Download,
  FileCode2,
  FileImage,
  FilePlus2,
  Image as ImageIcon,
  LayoutDashboard,
  Maximize,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Sun,
  Undo2,
  Upload,
  Workflow,
} from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';
import { createEmptyDocument, createSampleDocument } from '@/store/initialDocument';
import { useHistory } from '@/hooks/useHistory';
import { useExport } from '@/hooks/useExport';
import { IconButton } from '@/components/ui/IconButton';
import { Menu } from '@/components/ui/Menu';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

function Divider() {
  return <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-800" aria-hidden="true" />;
}

export function TopBar() {
  const { undo, redo, canUndo, canRedo } = useHistory();
  const { fitView } = useReactFlow();
  const theme = useFlowStore((state) => state.theme);
  const toggleTheme = useFlowStore((state) => state.toggleTheme);
  const panelOpen = useFlowStore((state) => state.panelOpen);
  const setPanelOpen = useFlowStore((state) => state.setPanelOpen);
  const autoLayout = useFlowStore((state) => state.autoLayout);
  const { exportImage, exportMermaidSvg, exportMermaidCode, exportProject, importFile } = useExport();
  const fileInput = useRef<HTMLInputElement>(null);

  const refit = () => setTimeout(() => void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 }), 60);

  const startNew = (kind: 'empty' | 'sample') => {
    const store = useFlowStore.getState();
    store.replaceDocument(kind === 'empty' ? createEmptyDocument() : createSampleDocument(), 'canvas');
    store.setCodeStatus({ error: null, warnings: [] });
    store.notify('info', `${kind === 'empty' ? 'Lienzo vacío' : 'Diagrama de ejemplo'} creado. ${MOD}+Z para deshacer.`);
    refit();
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2 sm:px-3 dark:border-slate-800 dark:bg-slate-950">
      <div className="mr-2 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Workflow size={18} />
        </span>
        <h1 className="hidden text-[15px] font-semibold tracking-tight text-slate-900 sm:block dark:text-white">
          Flowchart Studio
        </h1>
      </div>

      <Divider />
      <IconButton label={`Deshacer (${MOD}+Z)`} icon={<Undo2 size={18} />} onClick={undo} disabled={!canUndo} />
      <IconButton label={`Rehacer (${MOD}+Y)`} icon={<Redo2 size={18} />} onClick={redo} disabled={!canRedo} />
      <Divider />
      <IconButton
        label="Reorganizar automáticamente"
        icon={<LayoutDashboard size={18} />}
        onClick={() => {
          autoLayout();
          refit();
        }}
      />
      <IconButton label="Ajustar a la pantalla" icon={<Maximize size={18} />} onClick={refit} className="hidden sm:inline-flex" />

      <div className="ml-auto flex items-center gap-1">
        <Menu
          align="right"
          trigger={({ toggle }) => <IconButton label="Nuevo" icon={<FilePlus2 size={18} />} onClick={toggle} />}
          items={[
            { label: 'Lienzo vacío', onSelect: () => startNew('empty') },
            { label: 'Diagrama de ejemplo', onSelect: () => startNew('sample') },
          ]}
        />
        <IconButton
          label="Importar JSON o .mmd"
          icon={<Upload size={18} />}
          onClick={() => fileInput.current?.click()}
        />
        <input
          ref={fileInput}
          type="file"
          accept=".json,.mmd,.mermaid,.txt,application/json,text/plain"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importFile(file);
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
              <span className="hidden sm:inline">Exportar</span>
              <ChevronDown size={14} className="hidden sm:block" />
            </button>
          )}
          items={[
            { label: 'Imagen PNG', hint: '.png', icon: <ImageIcon size={16} />, onSelect: () => void exportImage('png') },
            { label: 'Imagen SVG (lienzo)', hint: '.svg', icon: <FileImage size={16} />, onSelect: () => void exportImage('svg') },
            { label: 'SVG vectorial (Mermaid)', hint: '.svg', icon: <FileImage size={16} />, onSelect: () => void exportMermaidSvg() },
            { label: 'Código Mermaid', hint: '.mmd', icon: <FileCode2 size={16} />, onSelect: () => void exportMermaidCode() },
            { label: 'Proyecto', hint: '.json', icon: <Braces size={16} />, onSelect: () => void exportProject() },
          ]}
        />
        <Divider />
        <IconButton
          label={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
          icon={theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          onClick={toggleTheme}
        />
        <IconButton
          label={panelOpen ? 'Ocultar panel' : 'Mostrar panel'}
          icon={panelOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
          onClick={() => setPanelOpen(!panelOpen)}
          active={panelOpen}
        />
      </div>
    </header>
  );
}
