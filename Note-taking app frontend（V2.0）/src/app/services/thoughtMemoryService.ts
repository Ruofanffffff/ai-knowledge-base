import { api } from './api';

export type ThoughtKind = 'theme' | 'dilemma' | 'value' | 'emotion';

export interface ThoughtMemoryItem {
  id: string;
  kind: ThoughtKind;
  label: string;
  title: string;
  summary: string;
  confidence: number;
  sourceNoteIds: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ThoughtMemoryDraft {
  kind: ThoughtKind;
  title: string;
  summary?: string;
  sourceNoteIds?: string[];
}

export async function listThoughtMemories(): Promise<ThoughtMemoryItem[]> {
  const res = await api.get('/thought-memory');
  const items = res?.data?.items;
  return Array.isArray(items) ? items : [];
}

export async function rebuildThoughtMemories(): Promise<{ items: ThoughtMemoryItem[]; rebuilt: number }> {
  const res = await api.post('/thought-memory/rebuild', {}, { timeout: 120000 });
  return {
    items: Array.isArray(res?.data?.items) ? res.data.items : [],
    rebuilt: Number(res?.data?.rebuilt) || 0,
  };
}

export async function createThoughtMemory(draft: ThoughtMemoryDraft): Promise<ThoughtMemoryItem> {
  const res = await api.post('/thought-memory', draft);
  return res.data.item as ThoughtMemoryItem;
}

export async function updateThoughtMemory(
  id: string,
  patch: Partial<ThoughtMemoryDraft>
): Promise<ThoughtMemoryItem> {
  const res = await api.patch(`/thought-memory/${id}`, patch);
  return res.data.item as ThoughtMemoryItem;
}

export async function deleteThoughtMemory(id: string): Promise<void> {
  await api.delete(`/thought-memory/${id}`);
}
