import { api } from './api';

type Source = { ref: string; type: string; label: string; noteId?: string };
export type AgentResult = { steps: string[]; sources: Source[] } & (
  | { kind: 'answer' | 'clarify' | 'capture'; text: string }
  | { kind: 'page'; page: string; path: string }
  | { kind: 'bookmark'; title: string }
);
export const emptyConsent = { consent: false, library: false, profile: false };
export async function agentAvailable(signal: AbortSignal) {
  const res = await api.get('/voice-agent/tools', { signal });
  return res.data?.enabled === true;
}
export async function askAgent(
  input: string,
  consent: typeof emptyConsent,
  signal: AbortSignal,
  followUp?: { previousInputs: string[]; consent: true }
) {
  if (!consent.consent) throw new Error('Missing turn consent');
  const response = await api.post<AgentResult>(
    '/voice-agent/turn',
    {
      input,
      ...consent,
      ...(followUp ? { followUp } : {}),
      offset: new Date().getTimezoneOffset(),
    },
    { timeout: 36000, signal }
  );
  return response.data;
}
