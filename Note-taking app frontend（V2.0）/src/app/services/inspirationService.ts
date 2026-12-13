import { api } from './api';

export interface StaleInspiration {
  id: string;
  content: string;
  excerpt: string;
  createdAt: string;
  ageHours: number;
}

export async function listStaleInspirations(): Promise<StaleInspiration[]> {
  const res = await api.get('/inspiration/stale');
  return Array.isArray(res?.data?.items) ? res.data.items : [];
}

export async function mergeInspirations(noteIds: string[]): Promise<{
  note: { id: string };
  mergedCount: number;
  title: string;
}> {
  const res = await api.post('/inspiration/merge', { noteIds }, { timeout: 70000 });
  return res.data;
}

export async function followUpInspiration(
  noteId: string,
  response: string
): Promise<{ noteId: string; originalId: string }> {
  const res = await api.post('/inspiration/follow-up', { noteId, response });
  return res.data;
}
