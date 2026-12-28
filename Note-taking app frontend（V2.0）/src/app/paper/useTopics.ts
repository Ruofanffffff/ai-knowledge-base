import { useEffect, useMemo, useState } from 'react';
import { useNotes } from '../components/context/NoteContext';
import { wikiService } from '../services/wikiService';
import { buildTopics, connections, type RawPage, safeId } from './topics';

export async function loadPages(cancelled: () => boolean, detail?: string) {
  const pages = new Map<string, RawPage>();
  const limit = 200;
  for (let offset = 0; !cancelled(); offset += limit) {
    const { data } = await wikiService.getPages({ limit, offset });
    if (!data?.success || !Array.isArray(data.data)) throw Error();
    const count = pages.size;
    for (const row of data.data) if (typeof row?.slug === 'string') pages.set(row.slug, row);
    if (data.data.length < limit) break;
    if (pages.size === count) throw Error();
  }
  if (cancelled()) return [];
  // The list includes enriched source refs. Older deep links may only resolve by slug.
  if (detail && safeId(detail) && !pages.has(detail)) {
    const { data } = await wikiService.getPage(detail);
    if (data?.success && data.data?.slug === detail) pages.set(detail, data.data);
  }
  return Array.from(pages.values());
}

export function useTopics(detail?: string) {
  const { notes, loading, error, refreshNotes } = useNotes();
  const account = Boolean(localStorage.getItem('access_token'));
  const [revision, bump] = useState(0);
  const [remote, set] = useState<{ pages: RawPage[]; busy: boolean; failed?: boolean }>({
    pages: [],
    busy: account,
  });
  useEffect(() => {
    if (!account) return;
    let cancelled = false;
    async function load() {
      set((s) => ({ ...s, busy: true, failed: false }));
      try {
        const pages = await loadPages(() => cancelled, detail);
        if (!cancelled) set({ pages, busy: false });
      } catch {
        if (!cancelled) set({ pages: [], busy: false, failed: true });
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [account, revision, detail]);
  const pages = useMemo(
    () =>
      buildTopics(
        account ? remote.pages : [],
        notes.filter((n) => (account ? !n.localOnly : n.localOnly)),
        !account
      ),
    [notes, account, remote.pages]
  );
  const links = useMemo(() => connections(pages), [pages]);
  return {
    pages,
    links,
    account,
    loading: account ? remote.busy : loading,
    failed: account ? remote.failed : !!error,
    reload: () => (account ? bump((n) => n + 1) : void refreshNotes()),
  };
}
