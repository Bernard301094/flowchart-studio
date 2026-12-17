import { ReactFlowProvider } from '@xyflow/react';
import { useMermaidSync } from '@/hooks/useMermaidSync';
import { useThemeEffect } from '@/hooks/useThemeEffect';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { TopBar } from '@/components/layout/TopBar';
import { NodePalette } from '@/components/layout/NodePalette';
import { RightPanel } from '@/components/layout/RightPanel';
import { FlowCanvas } from '@/components/canvas/FlowCanvas';
import { Toast } from '@/components/ui/Toast';

function Workspace() {
  useKeyboardShortcuts();
  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        <NodePalette />
        <main className="relative min-w-0 flex-1" aria-label="Lienzo del diagrama">
          <FlowCanvas />
        </main>
        <RightPanel />
      </div>
      <Toast />
    </div>
  );
}

export default function App() {
  useThemeEffect();
  useMermaidSync();
  return (
    <ReactFlowProvider>
      <Workspace />
    </ReactFlowProvider>
  );
}
