/**
 * Test support (excluded from the build): Project objects shaped exactly as
 * the API returns them, one factory per state the screens
 * distinguish.
 */
import type {
  AnalysisModelMeta,
  ChangeKind,
  ChangeNoteType,
  AnalysisSettingsType,
  ModelServerType,
  ModelTestState,
  ModelTestType,
  ProjectType,
  SummaryPendingCode,
  SummaryPendingReasonType,
} from '../types';

export const THIS_NODE = '11111111-1111-4111-8111-111111111111';
export const OTHER_NODE = '22222222-2222-4222-8222-222222222222';

let counter = 0;

export function project(overrides: Partial<ProjectType> = {}): ProjectType {
  counter += 1;
  const id = overrides.id ?? `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
  return {
    id,
    name: `project-${counter}`,
    directory_name: `project-${counter}`,
    kind: 'git',
    languages: ['PHP'],
    manifest: { kind: 'composer', name: 'acme/project', description: 'A project' },
    activity_state: 'active',
    at_risk: false,
    paused: false,
    missing: false,
    first_seen_at: '2026-12-01T10:00:00Z',
    last_change_at: '2026-12-07T09:00:00Z',
    git: {
      branch: 'main',
      detached: false,
      has_upstream: true,
      ahead: 1,
      behind: 2,
      uncommitted: 3,
      uncommitted_since: '2026-12-07T09:00:00Z',
      last_commit_at: '2026-12-06T08:00:00Z',
      last_commit_subject: 'Fix parser',
      commits_7d: 4,
      commits_30d: 19,
    },
    plain: null,
    file_count: 812,
    file_count_capped: false,
    node_id: THIS_NODE,
    node_name: 'workstation',
    held_here: true,
    needs_re_add: false,
    location: {
      path: `/home/dev/code/project-${counter}`,
      last_checked_at: '2026-12-08T10:15:02Z',
      next_check_at: '2026-12-08T10:30:02Z',
      check_requested_at: null,
      checking: false,
      error: null,
    },
    description: null,
    latest_change_note: null,
    summary_pending: false,
    summary_pending_reason: null,
    ...overrides,
  };
}

/** Held by another node: no location, node named or not. */
export function elsewhere(overrides: Partial<ProjectType> = {}): ProjectType {
  return project({ node_id: OTHER_NODE, node_name: 'laptop', held_here: false, location: null, ...overrides });
}

export function failed(code: string, message: string, overrides: Partial<ProjectType> = {}): ProjectType {
  const base = project(overrides);
  return { ...base, location: { ...base.location!, error: { code, message } } };
}

export function listOf(data: ProjectType[], addingEnabled = true, analysisModel: AnalysisModelMeta = 'set') {
  return { status: 200, data: { data, meta: { node_id: THIS_NODE, adding_enabled: addingEnabled, analysis_model: analysisModel } } };
}

/* ---- Descriptions and "Summary pending" (ProjectResource, DescriptionState) ---- */

/** An ISO instant `hours` before now, as the API writes it (no milliseconds). */
export function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** A project held here with a description and nothing pending. */
export function described(text: string, overrides: Partial<ProjectType> = {}): ProjectType {
  return project({
    description: { text, produced_at: hoursAgo(2), model: 'gpt-4.1-mini' },
    ...overrides,
  });
}

/** The pending reasons' fixed sentences, exactly as `DescriptionState::SENTENCES` holds them. */
export const PENDING_SENTENCES: Record<Exclude<SummaryPendingCode, 'last_failed'>, string> = {
  assistant_unavailable: 'The assistant is not installed on this node, so descriptions cannot be written here.',
  no_model: "No analysis model is chosen on this node. Choose one in the portfolio's Settings.",
  server_gone: "The chosen model server no longer exists on this node. Choose another in the portfolio's Settings.",
  limits_zero: 'Descriptions are turned off on this node by its configuration.',
  in_progress: 'A description is being written now.',
  server_backoff: 'The chosen model server failed recently. Descriptions resume after a short pause.',
  once_a_day: 'A project gets at most one new description a day.',
  daily_limit: 'This node has made its daily number of model requests. Descriptions continue as the count drops.',
  waiting: 'Waiting for its turn. Model requests are made one at a time, a limited number each minute.',
};

/** A stored failure sentence as `last_failed` carries it (llm-client's fixed sentence). */
export const LAST_FAILED_SENTENCE = 'The model server did not answer in time.';

/** The `eligible_at` of the `once_a_day` fixture. */
export const ELIGIBLE_AT = '2026-12-10T10:15:02Z';

/** The reason object for `code`, keyed exactly as the API sends it (`eligible_at` only for `once_a_day`). */
export function pendingReason(code: SummaryPendingCode, message?: string): SummaryPendingReasonType {
  if (code === 'last_failed') return { code, message: message ?? LAST_FAILED_SENTENCE };
  const reason: SummaryPendingReasonType = { code, message: message ?? PENDING_SENTENCES[code] };
  return code === 'once_a_day' ? { ...reason, eligible_at: ELIGIBLE_AT } : reason;
}

/** Held here and pending for `code`. */
export function pending(code: SummaryPendingCode, overrides: Partial<ProjectType> = {}): ProjectType {
  return project({ summary_pending: true, summary_pending_reason: pendingReason(code), ...overrides });
}

/** Held by another node with no description: pending, never with a reason. */
export function elsewherePending(overrides: Partial<ProjectType> = {}): ProjectType {
  return elsewhere({ summary_pending: true, summary_pending_reason: null, ...overrides });
}

/** Held by another node with a description: not pending. */
export function elsewhereDescribed(text: string, overrides: Partial<ProjectType> = {}): ProjectType {
  return elsewhere({
    description: { text, produced_at: hoursAgo(5), model: 'gpt-4.1' },
    summary_pending: false,
    summary_pending_reason: null,
    ...overrides,
  });
}

/* ---- Analysis model settings (AnalysisSettingsResource, ModelTestResource) ---- */

export const HOSTED_SERVER = '33333333-3333-4333-8333-333333333333';
export const LOCAL_SERVER = '44444444-4444-4444-8444-444444444444';
export const GONE_SERVER = '55555555-5555-4555-8555-555555555555';

export function servers(): ModelServerType[] {
  return [
    { id: HOSTED_SERVER, name: 'Hosted', models: ['gpt-4.1-mini', 'gpt-4.1'] },
    { id: LOCAL_SERVER, name: 'Local', models: ['llama3'] },
  ];
}

/** The API's setup sentences and the screen-independent refusal and test sentences. */
export const NO_SERVERS_SENTENCE =
  "No model server is registered with the assistant on this node. Registering one, for example a hosted OpenAI-compatible server, is a setup step done on the node in the assistant's model server settings. Then refresh its model list and come back here.";
export const UNAVAILABLE_SENTENCE = 'The assistant is not installed on this node, so no analysis model can be chosen here.';
export const NO_NODE_SENTENCE =
  "This node has no node id yet, so no analysis model can be chosen here. The node owner must finish the node's setup.";

export const REFUSALS = {
  invalid: { reason: 'invalid', message: 'Choose a model server and a model.' },
  unknown_server: { reason: 'unknown_server', message: 'That model server is not known to the assistant on this node.' },
  model_too_long: { reason: 'model_too_long', message: 'The model name must be at most 255 characters.' },
  model_not_listed: {
    reason: 'model_not_listed',
    message: "That model is not listed on the chosen server. Refresh the server's model list in the assistant's settings.",
  },
  node_not_configured: { reason: 'node_not_configured', message: NO_NODE_SENTENCE },
  test_in_progress: { reason: 'test_in_progress', message: 'A test you started is still running. Wait for its result.' },
} as const;

export const LIMITS = { per_run: 7, per_day: 31 };

function settingsBody(overrides: Partial<AnalysisSettingsType>): AnalysisSettingsType {
  return { available: true, setting: null, servers: servers(), limits: { ...LIMITS }, setup_sentence: null, ...overrides };
}

/** Servers to choose from, nothing chosen. */
export function settingsUnset(overrides: Partial<AnalysisSettingsType> = {}): AnalysisSettingsType {
  return settingsBody(overrides);
}

/** Hosted · gpt-4.1-mini chosen two hours ago. */
export function settingsSet(overrides: Partial<AnalysisSettingsType> = {}): AnalysisSettingsType {
  return settingsBody({
    setting: {
      server_id: HOSTED_SERVER,
      server_name: 'Hosted',
      model: 'gpt-4.1-mini',
      changed_at: hoursAgo(2),
      server_exists: true,
      model_listed: true,
    },
    ...overrides,
  });
}

/** The chosen server was deleted: no name, `server_exists` false. */
export function settingsServerGone(): AnalysisSettingsType {
  return settingsBody({
    setting: {
      server_id: GONE_SERVER,
      server_name: null,
      model: 'gpt-4.1-mini',
      changed_at: hoursAgo(30),
      server_exists: false,
      model_listed: false,
    },
  });
}

/** The chosen server no longer lists the chosen model. */
export function settingsModelNotListed(): AnalysisSettingsType {
  return settingsBody({
    setting: {
      server_id: HOSTED_SERVER,
      server_name: 'Hosted',
      model: 'gpt-3.5-retired',
      changed_at: hoursAgo(30),
      server_exists: true,
      model_listed: false,
    },
  });
}

/** The assistant has no model server on this node. */
export function settingsNoServers(): AnalysisSettingsType {
  return settingsBody({ servers: [], setup_sentence: NO_SERVERS_SENTENCE });
}

/** llm-client is not installed on this node. */
export function settingsUnavailable(): AnalysisSettingsType {
  return settingsBody({ available: false, servers: [], setup_sentence: UNAVAILABLE_SENTENCE });
}

export const TEST_MESSAGES = {
  testing: 'Testing…',
  succeeded: 'The model answered. This choice works.',
  abandoned: 'The test did not finish. Try again.',
} as const;

/** A test object as `ModelTestResource` builds it. */
export function modelTest(state: ModelTestState, overrides: Partial<ModelTestType> = {}): ModelTestType {
  const message =
    state === 'queued' || state === 'running'
      ? TEST_MESSAGES.testing
      : state === 'succeeded'
        ? TEST_MESSAGES.succeeded
        : state === 'abandoned'
          ? TEST_MESSAGES.abandoned
          : LAST_FAILED_SENTENCE;
  return {
    id: '66666666-6666-4666-8666-666666666666',
    server_id: HOSTED_SERVER,
    server_name: 'Hosted',
    model: 'gpt-4.1-mini',
    state,
    message,
    queued_at: hoursAgo(0),
    started_at: state === 'queued' ? null : hoursAgo(0),
    finished_at: state === 'queued' || state === 'running' ? null : hoursAgo(0),
    ...overrides,
  };
}

/* ---- Change notes (ChangeNoteResource, NoteState) ---- */

/** An instant `hours` before now, as `toIso8601String()` writes it ("+00:00", no milliseconds). */
export function noteTime(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

let noteCounter = 0;

/** A change note shaped exactly as `ChangeNoteResource::shape()` returns it, written two hours ago. */
export function changeNote(overrides: Partial<ChangeNoteType> = {}): ChangeNoteType {
  noteCounter += 1;
  return {
    id: `99999999-9999-4999-8999-${String(noteCounter).padStart(12, '0')}`,
    text: 'Three commits tightened the scan\'s time limit and added tests for rewritten history.',
    written_at: noteTime(2),
    period_start: noteTime(3),
    period_end: noteTime(2.01),
    model: 'gpt-4.1-mini',
    change_kind: 'commits',
    ...overrides,
  };
}

/**
 * `count` notes, newest first, one an hour, the newest `startHours` ago; note
 * `n` (from 1) has the text "Note {n} text." and covers the hour before it.
 */
export function notes(count: number, startHours = 1, kind: ChangeKind = 'commits'): ChangeNoteType[] {
  return Array.from({ length: count }, (_, i) =>
    changeNote({
      text: `Note ${i + 1} text.`,
      written_at: noteTime(startHours + i),
      period_start: noteTime(startHours + i + 1),
      period_end: noteTime(startHours + i + 0.01),
      change_kind: kind,
    }),
  );
}

/** A project held here whose latest change note is `note`. */
export function withLatestNote(note: ChangeNoteType, overrides: Partial<ProjectType> = {}): ProjectType {
  return project({ latest_change_note: note, ...overrides });
}

/** The pending reasons' fixed sentences when the reason comes from a note, exactly as `NoteState::SENTENCES` holds them. */
export const NOTE_PENDING_SENTENCES: Record<Exclude<SummaryPendingCode, 'last_failed' | 'once_a_day'>, string> = {
  assistant_unavailable: 'The assistant is not installed on this node, so change notes cannot be written here.',
  no_model: "No analysis model is chosen on this node. Choose one in the portfolio's Settings.",
  server_gone: "The chosen model server no longer exists on this node. Choose another in the portfolio's Settings.",
  limits_zero: 'Model work is turned off on this node by its configuration.',
  in_progress: 'A change note is being written now.',
  server_backoff: 'The chosen model server failed recently. Change notes resume after a short pause.',
  daily_limit: 'This node has made its daily number of model requests. Change notes continue as the count drops.',
  waiting: 'Waiting for its turn. Model requests are made one at a time, a limited number each minute.',
};

/** A stored note failure sentence (`NoteFailures::SAVE_FAILED`). */
export const NOTE_FAILED_SENTENCE = 'The change note could not be saved.';

export type NotePendingCode = Exclude<SummaryPendingCode, 'once_a_day'>;

/** A described project held here with a change note owed: pending, the reason from `NoteState`. */
export function notePending(code: NotePendingCode, overrides: Partial<ProjectType> = {}): ProjectType {
  const message = code === 'last_failed' ? NOTE_FAILED_SENTENCE : NOTE_PENDING_SENTENCES[code];
  return project({
    description: { text: 'Already described.', produced_at: hoursAgo(30), model: 'gpt-4.1-mini' },
    latest_change_note: changeNote({ written_at: noteTime(3) }),
    summary_pending: true,
    summary_pending_reason: { code, message },
    ...overrides,
  });
}
