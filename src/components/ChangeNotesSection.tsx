import { useEffect, useRef, useState } from 'react';
import { useLazyListChangeNotesQuery, useListChangeNotesQuery } from '../projectPortfolioApi';
import type { ChangeKind, ChangeNoteType, ProjectType } from '../types';
import { formatRelative, formatTimestamp } from './formatting';

const KIND_LABELS: Record<ChangeKind, string> = {
  commits: 'Commits',
  branch_switched: 'Branch switched',
  history_rewritten: 'History rewritten',
  uncommitted: 'Uncommitted files',
  files: 'Files changed',
};

const LOAD_FAILED = 'Change notes could not be loaded.';

/** `first` then `rest`, each note once (the first occurrence wins), in that order. */
function mergeNotes(first: ChangeNoteType[], rest: ChangeNoteType[]): ChangeNoteType[] {
  const seen = new Set<string>();
  return [...first, ...rest].filter((note) => {
    if (seen.has(note.id)) return false;
    seen.add(note.id);
    return true;
  });
}

function writtenLine(note: ChangeNoteType): string {
  return `Written ${formatRelative(note.written_at)} by ${note.model} · covers ${formatTimestamp(note.period_start)} – ${formatTimestamp(note.period_end)}`;
}

function NoteItem({ note }: { note: ChangeNoteType }) {
  return (
    <li className="mb-3">
      <p style={{ whiteSpace: 'pre-wrap' }}>{note.text}</p>
      <p className="is-size-7 has-text-grey">
        <span>{writtenLine(note)}</span> <span className="tag is-light">{KIND_LABELS[note.change_kind] ?? note.change_kind}</span>
      </p>
    </li>
  );
}

/**
 * The Project screen's Change notes, newest first. The first page is fetched again when the
 * polled project names a newer latest note; every note already shown stays below it.
 */
export function ChangeNotesSection({ project }: { project: ProjectType }) {
  const id = project.id;
  const latestId = project.latest_change_note?.id ?? null;
  const firstPage = useListChangeNotesQuery({ id });
  const [fetchOlder, older] = useLazyListChangeNotesQuery();
  const [shown, setShown] = useState<ChangeNoteType[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [olderFailed, setOlderFailed] = useState(false);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    const page = firstPage.data;
    if (!page) return;
    const before = shownRef.current;
    // Older pages already shown keep their own cursor; only a first look takes the page's.
    if (before.length === 0) setCursor(page.meta.next_cursor);
    setShown(mergeNotes(page.data, before));
  }, [firstPage.data]);

  const previousLatest = useRef(latestId);
  const { refetch } = firstPage;
  useEffect(() => {
    if (previousLatest.current === latestId) return;
    previousLatest.current = latestId;
    if (latestId !== null && shownRef.current[0]?.id !== latestId) void refetch();
  }, [latestId, refetch]);

  async function showOlder() {
    if (!nextCursor) return;
    setOlderFailed(false);
    try {
      const page = await fetchOlder({ id, before: nextCursor }).unwrap();
      setShown((current) => mergeNotes(current, page.data));
      setCursor(page.meta.next_cursor);
    } catch {
      setOlderFailed(true);
    }
  }

  // Until the effect above has merged a newly arrived first page, show it from the query itself.
  const notes = firstPage.data ? mergeNotes(firstPage.data.data, shown) : shown;
  const nextCursor = shown.length === 0 ? (firstPage.data?.meta.next_cursor ?? null) : cursor;

  let body;
  if (notes.length > 0) {
    body = (
      <>
        <ul>
          {notes.map((note) => (
            <NoteItem key={note.id} note={note} />
          ))}
        </ul>
        {nextCursor && (
          <button className="button is-small" type="button" disabled={older.isFetching} onClick={() => void showOlder()}>
            Show older notes
          </button>
        )}
        {olderFailed && <p className="has-text-danger">{LOAD_FAILED}</p>}
      </>
    );
  } else if (firstPage.data) {
    body = <p className="has-text-grey">No change notes yet.</p>;
  } else if (firstPage.isError) {
    body = <p className="has-text-danger">{LOAD_FAILED}</p>;
  } else {
    body = <p className="has-text-grey">Loading change notes…</p>;
  }

  return (
    <section aria-labelledby="project-change-notes-heading" className="mb-4">
      <h2 id="project-change-notes-heading" className="title is-5">
        Change notes
      </h2>
      {body}
    </section>
  );
}
