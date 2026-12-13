import { api } from './api';

export interface TodayQuestion {
  day: string;
  question: string;
  sourceNoteIds: string[];
  cached?: boolean;
}

export interface WeeklyLetter {
  week: string;
  title: string;
  letter: string;
  noteCount: number;
  cached?: boolean;
}

export const EVENING_STATES = ['平静', '疲惫', '焦虑', '开心', '低落', '复杂'] as const;
export type EveningState = (typeof EVENING_STATES)[number];

export async function getTodayQuestion(): Promise<TodayQuestion> {
  const res = await api.get('/rituals/today-question', { timeout: 40000 });
  return res.data as TodayQuestion;
}

export async function getWeeklyLetter(): Promise<WeeklyLetter> {
  const res = await api.get('/rituals/weekly-letter', { timeout: 70000 });
  return res.data as WeeklyLetter;
}

export async function completeEvening(input: {
  thought: string;
  state: EveningState;
}): Promise<{ noteId: string; state: string; echo: string }> {
  const res = await api.post('/rituals/evening', input, { timeout: 40000 });
  return res.data;
}
