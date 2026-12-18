import type { JSONContent } from '@tiptap/core';
import type { NotedDocumentV2 } from './document-model';

export type SchemaId = 'default' | 'compact' | 'outline';
export interface Folder { id: string; name: string; parentId: string | null; schemaReference?: import('./document-schema').SchemaReference | null }
export interface NoteSummary {
  id: string; title: string; folderId: string | null; tags: string[];
  revision: number; createdAt: string; updatedAt: string;
}
export interface Note extends NoteSummary {
  formatVersion: 1 | 2; revisionToken: string; content: JSONContent; document?: NotedDocumentV2;
  presentation: { schemaId: SchemaId };
}
export interface WorkspaceStatus { path: string; warnings: string[]; indexing?: boolean }
export interface ImageAsset { id: string; mime: string; byteLength: number; width: number; height: number }
export interface ImageAssetData extends ImageAsset { bytes: number[] }
export interface Page<T> { items: T[]; nextCursor: number | null; total: number }
export interface PairState { a: string; b: string; connected: boolean; dismissed: boolean; revision: number; strength: number }
/** Directional counts read from A to B and B to A. Only saved connections have strength. */
export interface DashboardEdge { a: string; b: string; strength: number | null; forward: number; reverse: number }
export interface PairMutation { state: PairState; previous: PairState; changed: boolean }
export interface PickerNote { note: NoteSummary; connected: boolean }
export type ConnectionSearchScope = 'connected' | 'workspace';
export interface ConnectionSearchPage extends Page<PickerNote> { semanticPending: boolean; semanticAvailable: boolean; generation: number }
export interface ConnectionEntry { noteId: string; note: NoteSummary | null; state: PairState }
export interface ReferenceEntry { noteId: string; note: NoteSummary | null; outgoing: number; incoming: number }
export interface RelatedNote { note: NoteSummary; reasons: string[]; score: number }

/** Serializes writes and preserves edits made while a previous revision is saving. */
export class NoteSession {
  private generation = 0;
  private savedGeneration = 0;
  private pending: Promise<void> | null = null;
  public note: Note;
  private write: (note: Note, expectedRevision: number) => Promise<Note>;
  private changed: () => void;
  private beforeSnapshot: (note: Note) => void;
  constructor(note: Note, write: (note: Note, expectedRevision: number) => Promise<Note>, changed: () => void = () => {}, beforeSnapshot: (note: Note) => void = () => {}) {
    this.note = note; this.write = write; this.changed = changed; this.beforeSnapshot = beforeSnapshot;
  }
  get dirty() { return this.generation !== this.savedGeneration; }
  get saving() { return this.pending !== null; }
  edit(update: (note: Note) => void) { update(this.note); this.generation++; this.changed(); }
  flush(): Promise<void> {
    if (this.pending) return this.pending;
    if (!this.dirty) return Promise.resolve();
    this.pending = this.drain().finally(() => { this.pending = null; this.changed(); });
    this.changed();
    return this.pending;
  }
  private async drain() {
    while (this.dirty) {
      const generation = this.generation;
      this.beforeSnapshot(this.note);
      const snapshot = structuredClone(this.note);
      const saved = await this.write(snapshot, snapshot.revision);
      // Never replace the live content with a stale snapshot returned by a save.
      this.note.revision = saved.revision;
      this.note.revisionToken = saved.revisionToken;
      this.note.updatedAt = saved.updatedAt;
      this.savedGeneration = generation;
      this.changed();
    }
  }
}
