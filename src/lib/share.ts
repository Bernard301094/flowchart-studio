import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { FlowDocument } from '@/types/flow';
import { documentSchema, fromPlainDocument, toPlainDocument } from '@/lib/schema';

/**
 * Enlaces compartibles sin servidor: el diagrama viaja comprimido en el fragmento de la URL
 * (`#share=…`), que el navegador nunca envía al servidor.
 */
const SHARE_PREFIX = 'share=';
const ROOM_PREFIX = 'room=';

export function encodeShare(doc: FlowDocument, name: string): string {
  return compressToEncodedURIComponent(JSON.stringify({ v: 1, n: name, d: toPlainDocument(doc) }));
}

export function decodeShare(payload: string): { name: string; doc: FlowDocument } | null {
  try {
    const json = decompressFromEncodedURIComponent(payload);
    if (!json) return null;
    const raw = JSON.parse(json) as { n?: unknown; d?: unknown };
    const parsed = documentSchema.safeParse(raw.d);
    if (!parsed.success) return null;
    return { name: typeof raw.n === 'string' ? raw.n.slice(0, 120) : '', doc: fromPlainDocument(parsed.data).doc };
  } catch {
    return null;
  }
}

export function buildShareUrl(doc: FlowDocument, name: string, base = window.location.href): string {
  const url = new URL(base);
  url.hash = `${SHARE_PREFIX}${encodeShare(doc, name)}`;
  return url.toString();
}

export function buildRoomUrl(roomId: string, base = window.location.href): string {
  const url = new URL(base);
  url.hash = `${ROOM_PREFIX}${roomId}`;
  return url.toString();
}

export type HashIntent = { kind: 'share'; payload: string } | { kind: 'room'; roomId: string } | null;

export function readHashIntent(hash: string): HashIntent {
  const value = hash.replace(/^#/, '');
  if (value.startsWith(SHARE_PREFIX)) return { kind: 'share', payload: value.slice(SHARE_PREFIX.length) };
  if (value.startsWith(ROOM_PREFIX)) {
    const roomId = value.slice(ROOM_PREFIX.length);
    return /^[a-z0-9-]{4,64}$/i.test(roomId) ? { kind: 'room', roomId } : null;
  }
  return null;
}
