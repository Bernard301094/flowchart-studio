import { useState } from 'react';
import { useReactFlow } from '@xyflow/react';
import { Check, Copy, Link2, Loader2, LogOut, Sparkles, Users } from 'lucide-react';
import { activeDiagramName, selectDocument, useFlowStore } from '@/store/flowStore';
import { useT } from '@/hooks/useT';
import { collaborationAvailable } from '@/hooks/useCollaboration';
import { takePendingRoom } from '@/hooks/useHashIntent';
import { AIError, generateDiagram, type AIStatus } from '@/hooks/useAI';
import { analyzeMermaidCode } from '@/lib/mermaid/analyze';
import { mergeParsedGraph } from '@/lib/mermaid/merge';
import { MAX_PROMPT_LENGTH } from '@/lib/ai/prompt';
import { buildRoomUrl, buildShareUrl } from '@/lib/share';
import { randomId } from '@/lib/ids';
import { translateMessage } from '@/lib/i18n';
import type { FlowEdge, FlowNode } from '@/types/flow';
import { inputClass, Modal, PrimaryButton, SecondaryButton } from '@/components/ui/Modal';

/** Renombrar el diagrama activo. */
export function RenameDialog() {
  const setModal = useFlowStore((state) => state.setModal);
  const renameDiagram = useFlowStore((state) => state.renameDiagram);
  const activeId = useFlowStore((state) => state.activeDiagramId);
  const current = useFlowStore(activeDiagramName);
  const [name, setName] = useState(current);
  const t = useT();
  const save = () => {
    if (!name.trim()) return;
    renameDiagram(activeId, name);
    setModal(null);
  };
  return (
    <Modal
      title={t('diagrams.rename')}
      onClose={() => setModal(null)}
      size="sm"
      footer={
        <>
          <SecondaryButton onClick={() => setModal(null)}>{t('action.cancel')}</SecondaryButton>
          <PrimaryButton onClick={save} disabled={!name.trim()}>{t('action.save')}</PrimaryButton>
        </>
      }
    >
      <input
        value={name}
        maxLength={120}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && save()}
        aria-label={t('diagrams.name')}
        className={inputClass}
      />
    </Modal>
  );
}

/** Confirmación antes de borrar el diagrama activo (no se puede deshacer). */
export function DeleteDiagramDialog() {
  const setModal = useFlowStore((state) => state.setModal);
  const deleteDiagram = useFlowStore((state) => state.deleteDiagram);
  const activeId = useFlowStore((state) => state.activeDiagramId);
  const name = useFlowStore(activeDiagramName);
  const { fitView } = useReactFlow<FlowNode, FlowEdge>();
  const t = useT();
  return (
    <Modal
      title={t('diagrams.deleteTitle')}
      onClose={() => setModal(null)}
      size="sm"
      footer={
        <>
          <SecondaryButton onClick={() => setModal(null)}>{t('action.cancel')}</SecondaryButton>
          <PrimaryButton
            className="!bg-red-600 hover:!bg-red-700"
            onClick={() => {
              deleteDiagram(activeId);
              setModal(null);
              useFlowStore.getState().notify('info', t('diagrams.deleted'));
              setTimeout(() => void fitView({ padding: 0.2, duration: 300, maxZoom: 1.25 }), 80);
            }}
          >
            {t('action.delete')}
          </PrimaryButton>
        </>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('diagrams.deleteConfirm', { name })}</p>
    </Modal>
  );
}

/** Nombre visible para los demás participantes de una sesión colaborativa. */
export function CollabNameDialog() {
  const setModal = useFlowStore((state) => state.setModal);
  const setUserName = useFlowStore((state) => state.setUserName);
  const setCollabRoom = useFlowStore((state) => state.setCollabRoom);
  const current = useFlowStore((state) => state.userName);
  const [name, setName] = useState(current);
  const t = useT();
  const join = () => {
    if (!name.trim()) return;
    setUserName(name);
    const room = takePendingRoom() ?? randomId(12);
    setCollabRoom(room);
    setModal(null);
  };
  return (
    <Modal
      title={t('collab.nameTitle')}
      onClose={() => {
        takePendingRoom();
        setModal(null);
      }}
      size="sm"
      footer={<PrimaryButton onClick={join} disabled={!name.trim()}>{t('collab.join')}</PrimaryButton>}
    >
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('collab.nameHint')}</p>
      <input
        value={name}
        maxLength={40}
        placeholder={t('collab.namePlaceholder')}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && join()}
        aria-label={t('collab.namePlaceholder')}
        className={inputClass}
      />
    </Modal>
  );
}

function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const t = useT();
  return (
    <div className="flex gap-2">
      <input readOnly value={value} aria-label={label} onFocus={(event) => event.target.select()} className={`${inputClass} font-mono text-xs`} />
      <SecondaryButton
        aria-label={t('action.copy')}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            useFlowStore.getState().notify('info', t('share.copyManually'));
          }
        }}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </SecondaryButton>
    </div>
  );
}

/** Compartir: enlace con una copia del diagrama y sesión colaborativa en tiempo real. */
export function ShareDialog() {
  const setModal = useFlowStore((state) => state.setModal);
  const roomId = useFlowStore((state) => state.collabRoomId);
  const status = useFlowStore((state) => state.collabStatus);
  const peers = useFlowStore((state) => state.peers);
  const userName = useFlowStore((state) => state.userName);
  const setCollabRoom = useFlowStore((state) => state.setCollabRoom);
  const t = useT();
  const shareUrl = useState(() => {
    const state = useFlowStore.getState();
    return buildShareUrl(selectDocument(state), activeDiagramName(state));
  })[0];

  const startSession = () => {
    if (!userName) {
      setModal('collab-name');
      return;
    }
    setCollabRoom(randomId(12));
  };

  return (
    <Modal title={t('share.title')} onClose={() => setModal(null)} size="md">
      <section className="space-y-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Link2 size={16} /> {t('share.linkTitle')}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('share.linkHint')}</p>
        <CopyField value={shareUrl} label={t('share.linkTitle')} />
        {shareUrl.length > 8000 && <p className="text-xs text-amber-600">{t('share.longLink')}</p>}
      </section>

      <section className="mt-6 space-y-2 border-t border-slate-200 pt-5 dark:border-slate-800">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Users size={16} /> {t('collab.title')}
        </h3>
        {!collaborationAvailable ? (
          <p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-950 dark:text-slate-400">{t('collab.notConfigured')}</p>
        ) : roomId ? (
          <>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {status === 'connected' ? t('collab.connected', { count: peers.length }) : status === 'error' ? t('collab.failed') : t('collab.connecting')}
            </p>
            <CopyField value={buildRoomUrl(roomId)} label={t('collab.title')} />
            {peers.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {peers.map((peer) => (
                  <li key={peer.connectionId} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                    <span className="h-2 w-2 rounded-full" style={{ background: peer.color }} />
                    {peer.name}
                  </li>
                ))}
              </ul>
            )}
            <SecondaryButton onClick={() => setCollabRoom(null)}>
              <LogOut size={16} /> {t('collab.leave')}
            </SecondaryButton>
          </>
        ) : (
          <>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('collab.hint')}</p>
            <PrimaryButton onClick={startSession}>
              <Users size={16} /> {t('collab.start')}
            </PrimaryButton>
          </>
        )}
      </section>
    </Modal>
  );
}

/** Generar un diagrama a partir de una descripción en texto (OpenRouter vía función de Vercel). */
export function AIDialog({ status }: { status: AIStatus | null }) {
  const setModal = useFlowStore((state) => state.setModal);
  const language = useFlowStore((state) => state.language);
  const theme = useFlowStore((state) => state.theme);
  const newDiagram = useFlowStore((state) => state.newDiagram);
  const { fitView } = useReactFlow<FlowNode, FlowEdge>();
  const t = useT();
  const [prompt, setPrompt] = useState('');
  const [accessCode, setAccessCode] = useState(() => {
    try {
      return localStorage.getItem('flowchart-studio:ai-code') ?? '';
    } catch {
      return '';
    }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    if (prompt.trim().length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (status?.requiresCode) {
        try {
          localStorage.setItem('flowchart-studio:ai-code', accessCode);
        } catch {
          /* almacenamiento no disponible: el código se pedirá de nuevo la próxima vez */
        }
      }
      const code = await generateDiagram(prompt.trim(), language, accessCode);
      const analysis = await analyzeMermaidCode(code, theme);
      if (!analysis.ok) throw new Error(translateMessage(language, analysis.error.msg));
      const { doc } = mergeParsedGraph(analysis.parsed, { nodes: [], edges: [], direction: analysis.parsed.direction });
      const name = prompt.trim().split(/\s+/).slice(0, 6).join(' ');
      newDiagram(name.length > 48 ? `${name.slice(0, 48)}…` : name, doc);
      setModal(null);
      useFlowStore.getState().notify('success', t('ai.done'));
      setTimeout(() => void fitView({ padding: 0.15, duration: 300, maxZoom: 1.1 }), 80);
    } catch (caught) {
      setError(caught instanceof AIError ? t(caught.key) : caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={t('ai.title')}
      onClose={() => !busy && setModal(null)}
      size="md"
      footer={
        <>
          <SecondaryButton onClick={() => setModal(null)} disabled={busy}>{t('action.cancel')}</SecondaryButton>
          <PrimaryButton onClick={() => void generate()} disabled={busy || prompt.trim().length < 3 || (status?.requiresCode === true && !accessCode)}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {busy ? t('ai.generating') : t('ai.generate')}
          </PrimaryButton>
        </>
      }
    >
      <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="ai-prompt">
        {t('ai.promptLabel')}
      </label>
      <textarea
        id="ai-prompt"
        rows={6}
        maxLength={MAX_PROMPT_LENGTH}
        value={prompt}
        placeholder={t('ai.placeholder')}
        onChange={(event) => setPrompt(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void generate();
        }}
        className={inputClass}
      />
      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        <span>{status?.model ? t('ai.model', { model: status.model }) : ''}</span>
        <span>
          {prompt.length}/{MAX_PROMPT_LENGTH}
        </span>
      </div>
      {status?.requiresCode && (
        <div className="mt-3">
          <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="ai-code">
            {t('ai.accessCode')}
          </label>
          <input id="ai-code" type="password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} className={inputClass} autoComplete="off" />
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t('ai.privacy')}</p>
    </Modal>
  );
}
