type Source = { id: string; content: string; createdAt: number; status?: string; updatedAt?: string };
export type Settings = {
  rev: number;
  learn: boolean;
  chat: boolean;
  letters: boolean;
  gap: number;
  style: string;
  pinned: string[];
  excluded: string[];
  stars: string[];
  saved: string[];
  hidden: string[];
  read: string[];
  sent: string[];
  last: number;
  unread: string;
};
type Trace = { topic: string; stable: boolean; pinned: boolean; recent: number; ids: string[] };
type View = { traces: Trace[]; interests: string[]; style: string; styleId?: string };
export type State = { p: Settings; view: View };
export type Command = {
  type: string;
  value?: string | number | boolean;
  id?: string;
  title?: string;
  version?: string;
  offset?: number;
};
export type Response = { text: string; ids: string[]; why: string };
export const topics: string[], styles: string[];
export const stories: {
  id: string;
  tags: string[];
  title: string;
  by: string;
  date: string;
  kind: string;
  body: string;
  idea: string;
  url: string;
}[];
export function initial(): Settings;
export function valid(n: Source): boolean;
export function plain(text: string): string;
export function titleOf(n: Source): string;
export function noteVersion(n: Source): string;
export function snapshot(notes: Source[], p: Settings, now?: number): State;
export function change(notes: Source[], p: Settings, cmd: Command & { rev: number }, now?: number): Settings;
export function rank(p: Settings, view: View): { story: (typeof stories)[number]; matches: string[] }[];
export function due(p: Settings, view: View, now: number, offset: number): string | undefined;
export function route(
  text: string
):
  | { kind: 'go'; path: string }
  | { kind: 'star'; title: string }
  | { kind: 'record' | 'moment' | 'ask' | 'stop' | 'clarify' };
export function answer(
  text: string,
  notes: Source[],
  state: State,
  skip?: boolean,
  moment?: string
): Response;
