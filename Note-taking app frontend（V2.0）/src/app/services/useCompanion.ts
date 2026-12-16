import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useNotes, type Note } from '../components/context/NoteContext';
import {
  change,
  due,
  initial,
  snapshot,
  type Command,
  type Settings,
  type State,
} from '../../../../shared/companion.mjs';

const key = 'shisi_guest_companion_v1';
function guest(): Settings {
  const p = JSON.parse(localStorage.getItem(key) || 'null') ?? initial();
  const current = JSON.parse(localStorage.getItem('shisi_local_notes_v1') || '[]') as Note[];
  const ids = new Set(current.map((n) => n.id));
  return { ...p, stars: p.stars.filter((id: string) => ids.has(id)) };
}
const loggedIn = () => Boolean(localStorage.getItem('access_token'));
const empty = snapshot([], { ...initial(), learn: false, chat: false });

export function useCompanion(home = false) {
  const { notes, loading, refreshNotes } = useNotes();
  const [state, set] = useState<State>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const account = loggedIn();
  const lock = useRef(false);
  const generation = useRef(0);
  const [reload, bump] = useState(0);
  const local = notes.filter((n) => (account ? !n.localOnly : n.localOnly));

  useEffect(() => {
    function refresh() {
      if (!document.hidden) bump((v) => v + 1);
    }
    function sync(e: StorageEvent) {
      if (e.key === 'user_info' || (e.key === 'access_token' && !e.newValue) || !e.key)
        window.location.reload();
      else if (e.key === key || e.key === 'shisi_local_notes_v1') refreshNotes();
    }
    window.addEventListener('storage', sync);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('storage', sync);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    if (loading || lock.current) return;
    const id = ++generation.current;
    async function load() {
      try {
        const data = account ? (await api.get<State>('/companion')).data : snapshot(local, guest());
        if (id === generation.current && account === loggedIn()) {
          set(data);
          setError('');
        }
      } catch {
        if (id === generation.current) {
          set(undefined);
          setError('档案暂不可用，未使用个人偏好。');
        }
      }
    }
    void load();
    return () => {
      generation.current++;
    };
  }, [notes, account, loading, reload]);

  async function send(command: Command) {
    if (!state || lock.current || loggedIn() !== account) return false;
    lock.current = true;
    const id = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const cmd = { ...command, rev: state.p.rev };
      let data: State;
      if (account) {
        data = (await api.patch<State>('/companion', cmd)).data;
      } else {
        // Use the latest persisted copy so another tab cannot invalidate a preview silently.
        const current: Note[] = JSON.parse(localStorage.getItem('shisi_local_notes_v1') || '[]');
        const next = change(current, guest(), cmd);
        localStorage.setItem(key, JSON.stringify(next));
        data = snapshot(current, next);
      }
      if (id !== generation.current || loggedIn() !== account) return false;
      set(data);
      return true;
    } catch (err) {
      const e = err as { response?: { status: number }; status?: number };
      const stale = (e.response?.status ?? e.status) === 409;
      if (stale) void refreshNotes();
      setError(stale ? '内容已变化，请重新核对。' : '操作未确认，请刷新后核对。');
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
      if (id !== generation.current) bump((v) => v + 1);
    }
  }
  useEffect(() => {
    if (!home || !state || document.hidden) return;
    const offset = new Date().getTimezoneOffset();
    if (due(state.p, state.view, Date.now(), offset)) void send({ type: 'check', offset });
  }, [state, home]);

  return {
    ...(state || empty),
    notes: local,
    account,
    send,
    busy,
    error,
    ready: !!state && !loading,
    retry: () => bump((v) => v + 1),
  };
}
export type Companion = ReturnType<typeof useCompanion>;
