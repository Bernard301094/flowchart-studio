import { ViewportPortal, useViewport } from '@xyflow/react';
import { MousePointer2 } from 'lucide-react';
import { useFlowStore } from '@/store/flowStore';

/** Guías de alineación mientras se arrastra un nodo (en coordenadas del lienzo). */
export function HelperLines() {
  const lines = useFlowStore((state) => state.helperLines);
  const { zoom } = useViewport();
  if (!lines) return null;
  const thickness = 1 / zoom;
  return (
    <ViewportPortal>
      {lines.x !== undefined && (
        <div className="fs-helper-line pointer-events-none absolute" style={{ left: lines.x, top: -100000, width: thickness, height: 200000 }} />
      )}
      {lines.y !== undefined && (
        <div className="fs-helper-line pointer-events-none absolute" style={{ top: lines.y, left: -100000, height: thickness, width: 200000 }} />
      )}
    </ViewportPortal>
  );
}

/** Cursores de las demás personas en una sesión colaborativa. */
export function RemoteCursors() {
  const peers = useFlowStore((state) => state.peers);
  const { zoom } = useViewport();
  if (peers.length === 0) return null;
  return (
    <ViewportPortal>
      {peers
        .filter((peer) => peer.cursor)
        .map((peer) => (
          <div
            key={peer.connectionId}
            className="pointer-events-none absolute z-50"
            style={{ transform: `translate(${peer.cursor?.x ?? 0}px, ${peer.cursor?.y ?? 0}px) scale(${1 / zoom})`, transformOrigin: '0 0' }}
          >
            <MousePointer2 size={20} style={{ color: peer.color, fill: peer.color }} />
            <span className="ml-4 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white" style={{ background: peer.color }}>
              {peer.name}
            </span>
          </div>
        ))}
    </ViewportPortal>
  );
}
