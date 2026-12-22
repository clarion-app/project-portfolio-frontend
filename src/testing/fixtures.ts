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
  NodeSettingsType,
  ProjectType,
  PullStateCode,
  PullType,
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
      diverged: false,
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
    pull: null,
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
  limits_zero: 'Descriptions are turned off on this node because a model request limit is 0. The limits are on the Portfolio settings screen.',
  in_progress: 'A description is being written now.',
  server_backoff: 'The chosen model server failed recently. Descriptions resume after a short pause.',
  once_an_hour: 'A project gets at most one new description an hour.',
  daily_limit: 'This node has made its daily number of model requests. Descriptions continue as the count drops.',
  waiting: 'Waiting for its turn. Model requests are made one at a time, a limited number each minute.',
};

/** A stored failure sentence as `last_failed` carries it (llm-client's fixed sentence). */
export const LAST_FAILED_SENTENCE = 'The model server did not answer in time.';

/** The `eligible_at` of the `once_an_hour` fixture. */
export const ELIGIBLE_AT = '2026-12-10T10:15:02Z';

/** The reason object for `code`, keyed exactly as the API sends it (`eligible_at` only for `once_an_hour`). */
export function pendingReason(code: SummaryPendingCode, message?: string): SummaryPendingReasonType {
  if (code === 'last_failed') return { code, message: message ?? LAST_FAILED_SENTENCE };
  const reason: SummaryPendingReasonType = { code, message: message ?? PENDING_SENTENCES[code] };
  return code === 'once_an_hour' ? { ...reason, eligible_at: ELIGIBLE_AT } : reason;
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
export const NOTE_PENDING_SENTENCES: Record<Exclude<SummaryPendingCode, 'last_failed' | 'once_an_hour'>, string> = {
  assistant_unavailable: 'The assistant is not installed on this node, so change notes cannot be written here.',
  no_model: "No analysis model is chosen on this node. Choose one in the portfolio's Settings.",
  server_gone: "The chosen model server no longer exists on this node. Choose another in the portfolio's Settings.",
  limits_zero: 'Model work is turned off on this node because a model request limit is 0. The limits are on the Portfolio settings screen.',
  in_progress: 'A change note is being written now.',
  server_backoff: 'The chosen model server failed recently. Change notes resume after a short pause.',
  daily_limit: 'This node has made its daily number of model requests. Change notes continue as the count drops.',
  waiting: 'Waiting for its turn. Model requests are made one at a time, a limited number each minute.',
};

/** A stored note failure sentence (`NoteFailures::SAVE_FAILED`). */
export const NOTE_FAILED_SENTENCE = 'The change note could not be saved.';

export type NotePendingCode = Exclude<SummaryPendingCode, 'once_an_hour'>;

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

/* ---- Pulling (`pull` of ProjectResource, PullState, PullReasons, ActionRefusal) ---- */

/** The result codes' sentences, exactly as the API writes them; `{n}`, `{m}`, `{names}`, `{op}` and `{git}` are filled in by `pullMessage()`. */
export const PULL_SENTENCES: Record<string, string> = {
  pulled: 'Pulled {n} commit(s) from its upstream.',
  up_to_date: 'Up to date with its upstream.',
  ahead: 'Ahead of its upstream by {m} (local commits not pushed). Nothing to pull.',
  diverged: 'Diverged from its upstream: behind {n}, ahead {m}. It needs you: Clarion only fast-forwards.',
  uncommitted_in_way: 'Not pulled: uncommitted changes to files the update would change are in the way: {names}.',
  local_file_in_way: 'Not pulled: a local file that is not committed is in the way of a file the update would create: {names}.',
  filtered_files:
    'Not pulled: the update changes files that use a content filter (such as Git LFS), and Clarion does not run filters.',
  no_upstream: 'Not pulled: no upstream branch is set for the current branch.',
  no_remote: 'Not pulled: this repository has no remote.',
  detached: 'Not pulled: the head is detached, so there is no branch to update.',
  unborn: 'Not pulled: the branch has no commits yet.',
  operation_in_progress: 'Not pulled: a {op} is in progress in this repository.',
  upstream_gone: 'Not pulled: the upstream branch no longer exists on the remote.',
  shallow: 'Not pulled: the shallow history does not reach the update, and Clarion does not fetch more history.',
  outside_allowed: 'Not pulled: the project path lies outside the locations this node allows.',
  git_outside_allowed: "Not pulled: this repository's data lies outside the allowed locations.",
  relocated: 'Not pulled: the project directory was moved or replaced by a link.',
  directory_missing: 'Not pulled: the directory is missing.',
  unreadable:
    "Not pulled: that directory cannot be read. The operating system account that runs Clarion's background work needs read access to it.",
  not_writable:
    "Not pulled: the account Clarion's background work runs as cannot write to this directory. A person must give that account write access on this node.",
  other_owner:
    "Not pulled: git refuses this repository because it belongs to another account. A person must resolve the ownership on this node; Clarion does not override git's check.",
  unsupported_remote:
    "Not pulled: the remote's address type is not supported. Clarion pulls over https, http, ssh, git, or from a path inside the allowed locations.",
  unsafe_config:
    "Not pulled: this repository's own git settings name a remote helper, a partial clone, a bundle address, or network or credential settings, which Clarion will not use. A person must remove them on this node.",
  git_missing: 'Not pulled: a program pulling needs (git, timeout, setsid or ssh) is not available on this node.',
  credentials_missing:
    'Not pulled: the remote asked for credentials, and the background account has none it can use without a prompt. A person must set up non-interactive git credentials for that account.',
  credentials_refused:
    "Not pulled: the remote refused the background account's credentials. A person must set up working non-interactive credentials for that account.",
  ssh_key_refused:
    "Not pulled: the remote refused the background account's ssh key. A person must give that account a key the remote accepts that needs no passphrase prompt (for example one held by its ssh agent).",
  unknown_host_key:
    "Not pulled: the remote's host key is not known to the background account. A person must add it to that account's known hosts; Clarion never accepts one itself.",
  unreachable: 'Not pulled: the remote could not be reached.',
  remote_timeout: 'Not pulled: the remote did not answer in time.',
  remote_not_found: 'Not pulled: the remote repository was not found, or the background account may not read it.',
  fetch_failed: 'Not pulled: the fetch failed: {git}',
  update_failed: 'Not pulled: git could not fast-forward the branch, and nothing was changed: {git}',
  pull_failed: 'Not pulled: the pull could not be completed. Nothing was changed.',
  busy: 'Not pulled: another git program was working on this repository. Clarion tries again at the next interval.',
  changed_meanwhile: 'Not pulled: the branch changed while Clarion was checking it. It tries again at the next interval.',
  stopped: 'Not pulled: pulling was switched off, or the project paused, moved or removed, before the update.',
  interrupted:
    'The last pull was interrupted while it updated the branch or files. The repository may need your attention; Clarion will not pull it until it is consistent again.',
};

/** The codes whose result is flagged `needs_setup` (the API's "Setup" column). */
export const PULL_SETUP_CODES = [
  'unreadable',
  'not_writable',
  'other_owner',
  'unsupported_remote',
  'unsafe_config',
  'git_missing',
  'credentials_missing',
  'credentials_refused',
  'ssh_key_refused',
  'unknown_host_key',
];

/** The state sentences (`state_message` of the states that are not a stored result). */
export const PULL_STATE_SENTENCES = {
  off_node: 'Pulling is turned off on this node. It can be turned on under Pulling on the Portfolio settings screen.',
  off: 'Pulling is switched off for this project on this node.',
  paused: 'Not pulled while the project is paused.',
  missing: 'Not pulled while the directory is missing.',
  queued: 'A pull is waiting to start.',
  pulling: 'Pulling now.',
  never: 'Not pulled yet. The first pull is due within the pull interval.',
} as const;

/** The 409 bodies of `PUT projects/{id}/pulling` and `POST projects/{id}/pull` (`ActionRefusal`). */
export const PULL_REFUSALS = {
  pulling_off_node: {
    reason: 'pulling_off_node',
    message: 'Pulling is turned off on this node. It can be turned on under Pulling on the Portfolio settings screen.',
  },
  pulling_off: {
    reason: 'pulling_off',
    message: 'Pulling is switched off for this project on this node. Switch it on to pull.',
  },
  paused: { reason: 'paused', message: 'This project is paused. Resume it to check it.' },
  missing: { reason: 'missing', message: "This project's directory is missing on this node, so it cannot be pulled." },
  not_git: { reason: 'not_git', message: 'Only git repositories can be pulled.' },
} as const;

/** The Project screen's setup note, verbatim. */
export const PULL_SETUP_NOTE =
  "Pulling uses the git credentials of the account Clarion's background work runs as (its ssh keys and agent, and its own git credential helper; helpers that need a desktop keyring do not work there). Clarion keeps none of its own. That account needs write access to this directory, files a pull creates belong to it, and git refuses a repository owned by another account.";

/** `code`'s sentence with its values filled in. */
export function pullMessage(code: string, values: { n?: number; m?: number; names?: string; op?: string; git?: string } = {}): string {
  return (PULL_SENTENCES[code] ?? '')
    .replace('{n}', String(values.n ?? 2))
    .replace('{m}', String(values.m ?? 1))
    .replace('{names}', values.names ?? 'README.md')
    .replace('{op}', values.op ?? 'merge')
    .replace('{git}', values.git ?? 'fatal: unable to access the remote');
}

/** A `result` object as `PullState` builds it, an hour ago. */
export function pullResult(code: string, message?: string, at: string = noteTime(1)): NonNullable<PullType['result']> {
  return { code, message: message ?? pullMessage(code), at, needs_setup: PULL_SETUP_CODES.includes(code) };
}

/** The result code a state shows by default (the states that are a stored result). */
const DEFAULT_RESULT: Partial<Record<PullStateCode, string>> = {
  pulled: 'pulled',
  up_to_date: 'up_to_date',
  ahead: 'ahead',
  diverged: 'diverged',
  refused: 'no_upstream',
  failed: 'unreachable',
  stopped: 'busy',
  interrupted: 'interrupted',
};

/** The states in which Pull now is not offered. */
const NO_PULL_NOW: PullStateCode[] = ['off_node', 'off', 'paused', 'missing', 'queued', 'pulling'];

/** An ISO instant `hours` after now, as `toIso8601String()` writes it. */
export function hoursAhead(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString().replace(/\.\d{3}Z$/, '+00:00');
}

/**
 * A git project held here whose `pull` is in `state`, shaped as `PullState::of()`
 * returns it: the result states carry their default result (overridable); the
 * other states keep an earlier `up_to_date` result (none for `never`) and
 * show their state sentence; `off_node` has `node_enabled` false, `off` has
 * `enabled` false; `paused` and `missing` set the project's flags.
 */
export function pulling(state: PullStateCode, overrides: Partial<PullType> = {}, projectOverrides: Partial<ProjectType> = {}): ProjectType {
  const resultCode = DEFAULT_RESULT[state] ?? (state === 'never' ? null : 'up_to_date');
  const ahead = state === 'never' ? null : state === 'diverged' || state === 'ahead' ? 1 : 0;
  const behind = state === 'never' ? null : state === 'diverged' ? 3 : 0;
  const commits = state === 'pulled' ? 2 : null;
  const values = { n: state === 'diverged' ? (behind ?? 0) : (commits ?? 0), m: ahead ?? 0 };
  const result = resultCode === null ? null : pullResult(resultCode, pullMessage(resultCode, values));
  const stateSentence = (PULL_STATE_SENTENCES as Record<string, string>)[state];
  const pull: PullType = {
    node_enabled: state !== 'off_node',
    enabled: state !== 'off',
    interval_minutes: 60,
    state,
    state_message: stateSentence ?? result?.message ?? '',
    result,
    commits,
    ahead,
    behind,
    fetched_at: state === 'never' ? null : noteTime(1),
    next_attempt_at: state === 'off' || state === 'off_node' ? null : hoursAhead(1),
    backing_off: false,
    can_pull_now: !NO_PULL_NOW.includes(state),
    ...overrides,
  };
  return project({ paused: state === 'paused', missing: state === 'missing', pull, ...projectOverrides });
}

/* ---- Node settings (NodeSettingsResource) ---- */

/** The API's new add/move sentences (`no_allowed_locations`, `outside_allowed`). */
export const NO_ALLOWED_LOCATIONS_SENTENCE =
  'No allowed location on this node exists yet. Add one under Allowed locations on the Portfolio settings screen before adding projects.';
export const OUTSIDE_ALLOWED_SENTENCE =
  'That path lies outside the locations this node allows. They are listed under Allowed locations on the Portfolio settings screen.';

/** `NodeSettingRefusal`: each reason with its fixed sentence. */
export const NODE_SETTING_REFUSALS = {
  node_not_configured: {
    reason: 'node_not_configured',
    message: "This node has no node id yet, so its portfolio settings cannot be changed here. The node owner must finish the node's setup.",
  },
  location_invalid: {
    reason: 'location_invalid',
    message:
      'Enter the full path of a directory, starting with a slash, with no single-dot or double-dot parts and no control characters, at most 4,096 bytes.',
  },
  location_listed: { reason: 'location_listed', message: 'That location is already in the list.' },
  too_many_locations: { reason: 'too_many_locations', message: 'At most 100 allowed locations can be saved on this node.' },
  confirm_whole_disk: {
    reason: 'confirm_whole_disk',
    message: 'This location is the root directory, so it allows the whole disk. Confirm to save it.',
  },
  configured_locations_unsavable: {
    reason: 'configured_locations_unsavable',
    message: "A location in the node's configuration cannot be saved here. The node owner must correct the node's configuration first.",
  },
  location_not_listed: { reason: 'location_not_listed', message: 'That location is no longer in the list.' },
  pull_enabled_invalid: { reason: 'pull_enabled_invalid', message: 'Choose whether pulling is on or off.' },
  pull_interval_invalid: {
    reason: 'pull_interval_invalid',
    message: 'The pull interval must be a whole number of minutes from 60 to 525,600.',
  },
  scan_interval_invalid: {
    reason: 'scan_interval_invalid',
    message: 'The scan interval must be a whole number of minutes from 1 to 525,600.',
  },
  requests_per_run_invalid: {
    reason: 'requests_per_run_invalid',
    message: 'Model requests per run must be a whole number from 0 to 1,000,000.',
  },
  requests_per_day_invalid: {
    reason: 'requests_per_day_invalid',
    message: 'Model requests per day must be a whole number from 0 to 1,000,000.',
  },
} as const;

/** A 64-hex key standing in for sha256 of the entry (the screen treats it as opaque). */
export function locationKey(path: string): string {
  let hex = '';
  for (let i = 0; hex.length < 64; i += 1) {
    hex += ((path.charCodeAt(i % Math.max(path.length, 1)) || 0) + i).toString(16).padStart(2, '0');
  }
  return hex.slice(0, 64);
}

/** One allowed location as the API shows it. */
export function allowedLocation(
  path: string,
  status: 'directory' | 'not_found' | 'not_directory' = 'directory',
): NodeSettingsType['allowed_locations']['locations'][number] {
  return { key: locationKey(path), path, status, whole_disk: path === '/' };
}

/**
 * This node's settings as `GET settings/node` answers them: by default
 * nothing saved, no location allowed, the built-in defaults, all from the
 * node's configuration.
 */
export function nodeSettings(overrides: Partial<NodeSettingsType> = {}): NodeSettingsType {
  return {
    node_configured: true,
    setup_sentence: null,
    changed_at: null,
    allowed_locations: { source: 'configuration', max: 100, locations: [] },
    pull_enabled: { value: true, source: 'configuration' },
    pull_interval_minutes: { value: 60, source: 'configuration', min: 60, max: 525600 },
    scan_interval_minutes: { value: 15, source: 'configuration', min: 1, max: 525600 },
    requests_per_run: { value: 20, source: 'configuration', min: 0, max: 1000000 },
    requests_per_day: { value: 200, source: 'configuration', min: 0, max: 1000000 },
    ...overrides,
  };
}

/** A node with no node id: values from configuration, the setup sentence, nothing changeable. */
export function nodeSettingsNoNode(overrides: Partial<NodeSettingsType> = {}): NodeSettingsType {
  return nodeSettings({
    node_configured: false,
    setup_sentence: NODE_SETTING_REFUSALS.node_not_configured.message,
    ...overrides,
  });
}
