import type { JSONContent } from '@tiptap/core';
import type { Note } from './model.ts';
import { localCalendarDate } from './review-calendar.ts';

export const INTERVALS = [1, 3, 7, 14, 30, 60] as const;
export const MAX_STUDY_NOTES = 12;
export type Recall = 'again' | 'hard' | 'remembered';
export type Review = { level: number; due: string };
export type Schedule = Record<string, Review>;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export function studyKey(workspace: string) {
  if (!workspace.trim()) throw Error('The workspace could not be identified.');
  return 'noted-study-v1:' + workspace;
}
export function readSchedule(store: Store, workspace: string): Schedule {
  const raw: unknown = JSON.parse(store.getItem(studyKey(workspace)) ?? '{}');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid refresher data.');
  const result: Schedule = Object.create(null);
  for (const [id, x] of Object.entries(raw)) {
    if (!x || !Number.isInteger(x.level) || x.level < -1 || x.level >= INTERVALS.length || typeof x.due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x.due)) throw Error('Invalid refresher data.');
    result[id] = { level: x.level, due: x.due };
  }
  return result;
}
export function writeSchedule(store: Store, workspace: string, state: Schedule) {
  store.setItem(studyKey(workspace), JSON.stringify(state));
}
function day(date: Date) {
  const today = localCalendarDate(date);
  if (!today) throw Error('Invalid local review date.');
  return today;
}
export const enroll = (date: Date): Review => ({ level: -1, due: day(date) });
export function rateReview(review: Review, recall: Recall, now: Date): Review {
  const level = recall === 'again' ? 0 : recall === 'hard' ? Math.max(0, review.level - 1) : Math.min(INTERVALS.length - 1, review.level + 1);
  const date = new Date(now);
  date.setDate(date.getDate() + INTERVALS[level]!);
  return { level, due: day(date) };
}
export function dueReviews<T extends { id: string; title: string }>(notes: T[], state: Schedule, now: Date) {
  const today = day(now);
  return notes.filter(n => state[n.id] && state[n.id]!.due <= today)
    .sort((a, b) => state[a.id]!.due.localeCompare(state[b.id]!.due) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

export type Question = { noteId: string; title: string; prompt: string; answer: string; source: string; kind: 'blank' | 'recall' };
const plain = (s: string) => s.replace(/\s+/gu, ' ').trim();
const inline = (node: JSONContent): string => node.type === 'text' ? node.text ?? '' : node.type === 'hardBreak' ? ' ' : (node.content ?? []).filter(child => ['text', 'hardBreak'].includes(child.type ?? '')).map(inline).join('');
function blocks(note: Note) {
  const out: { text: string; heading: boolean }[] = [];
  let size = 0;
  const visit = (node: JSONContent) => {
    if (size >= 48000 || out.length >= 240) return;
    if (node.type === 'heading' || node.type === 'paragraph') {
      const text = plain(inline(node)).slice(0, 480);
      if (text) { out.push({ text, heading: node.type === 'heading' }); size += text.length; }
    } else if (['doc', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'column', 'group', 'textBlock'].includes(node.type ?? '')) {
      for (const child of node.content ?? []) { if (size >= 48000 || out.length >= 240) break; visit(child); }
    }
  };
  if (note.document) for (const id of note.document.readingOrder) {
    const object = note.document.objects[id];
    if (object?.kind === 'richText') visit(object.content);
    if (size >= 48000 || out.length >= 240) break;
  } else visit(note.content);
  return out;
}
export const normalizeAnswer = (s: string) => plain(s.normalize('NFKC')).toLocaleLowerCase().replace(/[.!?…]+$/u, '').trim();
export const matchesAnswer = (answer: string, expected: string) => !!normalizeAnswer(answer) && normalizeAnswer(answer) === normalizeAnswer(expected);
function candidates(note: Note): Question[] {
  const lines = blocks(note), result: Question[] = [], blank: Question[] = [], seen = new Set<string>();
  function add(kind: Question['kind'], prompt: string, answer: string, source: string) {
    const key = normalizeAnswer(prompt);
    if (!key || seen.has(key)) return;
    seen.add(key);
    (kind === 'recall' ? result : blank).push({ noteId: note.id, title: note.title || 'Untitled', kind, prompt, answer, source });
  }
  for (let i = 0; i < lines.length; i++) {
    const { text, heading } = lines[i]!;
    if (heading) {
      const next = lines[i + 1];
      if (next && !next.heading && next.text.length >= 25 && text.length <= 100) add('recall', `Explain “${text}” in your own words.`, next.text, next.text);
      continue;
    }
    for (const sentence of text.split(/(?<=[.!?])\s+/u)) {
      if (sentence.length < 30 || sentence.length > 280) continue;
      const def = /^([\p{L}\p{N}][\p{L}\p{N}'’() /-]{1,64}?)\s+(is defined as|is|are|means|refers to)\s+(.+)$/iu.exec(sentence);
      if (def) {
        const [, term, verb, description] = def;
        if (normalizeAnswer(description!).includes(normalizeAnswer(term!))) continue;
        add('blank', `_____ ${verb} ${description}`, term!, sentence);
        continue;
      }
      const match = [...sentence.matchAll(/(?<![\p{L}\p{N}])[\p{L}]{7,}(?![\p{L}\p{N}])/gu)].find(word => word.index! > 4 && !/^(example|following|because|however|therefore|between|without|through|another|includes|different)$/i.test(word[0]) && sentence.toLowerCase().split(word[0].toLowerCase()).length === 2);
      if (match) add('blank', sentence.slice(0, match.index) + '_____' + sentence.slice(match.index! + match[0].length), match[0], sentence);
    }
  }
  return result.length && blank.length ? [...result.slice(0, 1), ...blank, ...result.slice(1)] : [...result, ...blank];
}
export function makeTest(notes: Note[], count: number): Question[] {
  const ids = new Set<string>();
  const decks = notes.filter(n => !ids.has(n.id) && (ids.add(n.id), true)).slice(0, MAX_STUDY_NOTES).map(candidates);
  const limit = Math.max(1, Math.min(24, Math.trunc(count) || 1));
  const questions: Question[] = [], seen = new Set<string>();
  for (let i = 0; questions.length < limit && decks.some(d => d.length > i); i++) for (const deck of decks) {
    const question = deck[i];
    if (!question) continue;
    const key = normalizeAnswer(question.prompt);
    if (seen.has(key)) continue;
    seen.add(key); questions.push(question);
    if (questions.length >= limit) break;
  }
  return questions;
}
