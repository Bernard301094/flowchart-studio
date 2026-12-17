import { useEffect } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { useFlowStore } from '@/store/flowStore';
import { useMermaidSync } from '@/hooks/useMermaidSync';
import { useThemeEffect } from '@/hooks/useThemeEffect';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useCollaboration } from '@/hooks/useCollaboration';
import { useHashIntent } from '@/hooks/useHashIntent';
import { useAIStatus } from '@/hooks/useAI';
import { TopBar } from '@/components/layout/TopBar';
import { NodePalette } from '@/components/layout/NodePalette';
import { RightPanel } from '@/components/layout/RightPanel';
import { FlowCanvas } from '@/components/canvas/FlowCanvas';
import { Toast } from '@/components/ui/Toast';
import { ContextMenu } from '@/components/overlays/ContextMenu';
import { CommandPalette } from '@/components/overlays/CommandPalette';
import { TemplatesDialog } from '@/components/overlays/TemplatesDialog';
import { AIDialog, CollabNameDialog, DeleteDiagramDialog, RenameDialog, ShareDialog } from '@/components/overlays/Dialogs';
import { ErrorBoundary } from '@/components/ErrorBoundary';

function Modals({ aiEnabled, aiStatus }: { aiEnabled: boolean; aiStatus: ReturnType<typeof useAIStatus> }) {
  const modal = useFlowStore((state) => state.modal);
  switch (modal) {
    case 'commands':
      return <CommandPalette aiEnabled={aiEnabled} />;
    case 'templates':
      return <TemplatesDialog />;
    case 'share':
      return <ShareDialog />;
    case 'rename':
      return <RenameDialog />;
    case 'collab-name':
      return <CollabNameDialog />;
    case 'delete-diagram':
      return <DeleteDiagramDialog />;
    case 'ai':
      return aiEnabled ? <AIDialog status={aiStatus} /> : null;
    default:
      return null;
  }
}

function Workspace() {
  useKeyboardShortcuts();
  const aiStatus = useAIStatus();
  const aiEnabled = aiStatus?.enabled === true;
  const language = useFlowStore((state) => state.language);

  useEffect(() => {
    document.documentElement.lang = language === 'pt' ? 'pt-BR' : language;
  }, [language]);

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopBar aiStatus={aiStatus} />
      <div className="relative flex min-h-0 flex-1">
        <NodePalette />
        <main className="relative min-w-0 flex-1">
          <FlowCanvas />
        </main>
        <RightPanel />
      </div>
      <ContextMenu />
      <Modals aiEnabled={aiEnabled} aiStatus={aiStatus} />
      <Toast />
    </div>
  );
}

export default function App() {
  useThemeEffect();
  useMermaidSync();
  useCollaboration();
  useHashIntent();
  return (
    <ErrorBoundary>
      <ReactFlowProvider>
        <Workspace />
      </ReactFlowProvider>
    </ErrorBoundary>
  );
}
