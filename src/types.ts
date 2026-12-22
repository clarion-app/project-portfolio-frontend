/** The API's Project object (`ProjectResource`). */

export type ActivityState = 'active' | 'quiet' | 'dormant';

export interface ManifestType {
  kind: string;
  name: string | null;
  description: string | null;
}

export interface GitFactsType {
  branch: string | null;
  detached: boolean;
  has_upstream: boolean;
  ahead: number | null;
  behind: number | null;
  uncommitted: number | null;
  uncommitted_since: string | null;
  last_commit_at: string | null;
  last_commit_subject: string | null;
  commits_7d: number | null;
  commits_30d: number | null;
  /** Ahead and behind both above 0 (on the holding node also after a pull found it diverged). */
  diverged: boolean;
}

export interface PlainFactsType {
  newest_mtime: string | null;
}

export interface CheckErrorType {
  code: string;
  message: string;
}

export interface LocationType {
  path: string;
  last_checked_at: string | null;
  next_check_at: string | null;
  check_requested_at: string | null;
  checking: boolean;
  error: CheckErrorType | null;
}

export interface ProjectType {
  id: string;
  name: string;
  directory_name: string;
  kind: 'git' | 'plain';
  languages: string[];
  manifest: ManifestType | null;
  activity_state: ActivityState | null;
  at_risk: boolean;
  paused: boolean;
  missing: boolean;
  first_seen_at: string | null;
  last_change_at: string | null;
  git: GitFactsType | null;
  plain: PlainFactsType | null;
  file_count: number | null;
  file_count_capped: boolean;
  node_id: string;
  node_name: string | null;
  held_here: boolean;
  needs_re_add: boolean;
  location: LocationType | null;
  description: DescriptionType | null;
  latest_change_note: ChangeNoteType | null;
  summary_pending: boolean;
  summary_pending_reason: SummaryPendingReasonType | null;
  /** Pulling on this node; null unless held here and a git repository. */
  pull: PullType | null;
}

export type PullStateCode =
  | 'never'
  | 'queued'
  | 'pulling'
  | 'pulled'
  | 'up_to_date'
  | 'ahead'
  | 'diverged'
  | 'refused'
  | 'failed'
  | 'stopped'
  | 'interrupted'
  | 'off'
  | 'off_node'
  | 'paused'
  | 'missing';

/** The last pull's result: its code, its sentence, when, and whether a person must set something up on the node. */
export interface PullResultType {
  code: string;
  message: string;
  at: string;
  needs_setup: boolean;
}

/** The Project resource's `pull` object. */
export interface PullType {
  node_enabled: boolean;
  enabled: boolean;
  interval_minutes: number;
  state: PullStateCode;
  state_message: string;
  result: PullResultType | null;
  commits: number | null;
  ahead: number | null;
  behind: number | null;
  fetched_at: string | null;
  next_attempt_at: string | null;
  backing_off: boolean;
  can_pull_now: boolean;
}

/** The shared description: plain text, when it was produced and by which model. */
export interface DescriptionType {
  text: string;
  produced_at: string | null;
  model: string | null;
}

/** What kind of change a note describes. */
export type ChangeKind = 'commits' | 'branch_switched' | 'history_rewritten' | 'uncommitted' | 'files';

/** A change note (`ChangeNoteResource`): plain text, when it was written, the period it covers and the model that wrote it. */
export interface ChangeNoteType {
  id: string;
  text: string;
  written_at: string | null;
  period_start: string | null;
  period_end: string | null;
  model: string;
  change_kind: ChangeKind;
}

/** One page of `GET projects/{id}/change-notes`, newest first; `next_cursor` is null on the last page. */
export interface ChangeNoteListType {
  data: ChangeNoteType[];
  meta: { next_cursor: string | null };
}

export type SummaryPendingCode =
  | 'assistant_unavailable'
  | 'no_model'
  | 'server_gone'
  | 'limits_zero'
  | 'in_progress'
  | 'last_failed'
  | 'server_backoff'
  | 'once_an_hour'
  | 'daily_limit'
  | 'waiting';

/** Why a project held here is still waiting for a description; `eligible_at` only for `once_an_hour`. */
export interface SummaryPendingReasonType {
  code: SummaryPendingCode;
  message: string;
  eligible_at?: string;
}

export type AnalysisModelMeta = 'set' | 'unset' | 'server_gone' | 'unavailable';

export interface ProjectListMeta {
  node_id: string | null;
  adding_enabled: boolean;
  analysis_model: AnalysisModelMeta;
}

export interface ProjectListType {
  data: ProjectType[];
  meta: ProjectListMeta;
}

/** A `422` or `409` body: the fixed reason code and its sentence. */
export interface RefusalBody {
  reason: string;
  message: string;
}

/** A model server the assistant knows on this node: id, name and model names only. */
export interface ModelServerType {
  id: string;
  name: string;
  models: string[];
}

/** This node's analysis model choice; `server_name` is null when the server is gone. */
export interface AnalysisSettingType {
  server_id: string;
  server_name: string | null;
  model: string;
  changed_at: string | null;
  server_exists: boolean;
  model_listed: boolean;
}

/** The body of GET, PUT and DELETE `settings/analysis-model`. */
export interface AnalysisSettingsType {
  available: boolean;
  setting: AnalysisSettingType | null;
  servers: ModelServerType[];
  limits: { per_run: number; per_day: number };
  setup_sentence: string | null;
}

export type ModelTestState = 'queued' | 'running' | 'succeeded' | 'failed' | 'abandoned';

/** The signed-in user's latest Test of a server and model on this node. */
export interface ModelTestType {
  id: string;
  server_id: string;
  server_name: string | null;
  model: string;
  state: ModelTestState;
  message: string;
  queued_at: string | null;
  started_at: string | null;
  finished_at: string | null;
}

/* ---- Node settings (`GET settings/node`) ---- */

/** `settings`: saved on the Portfolio settings screen; `configuration`: the node's configuration or the built-in default. */
export type SettingSource = 'settings' | 'configuration';

/** An allowed location as judged on this node now. */
export type LocationStatus = 'directory' | 'not_found' | 'not_directory';

export type ScalarSettingName =
  | 'pull_enabled'
  | 'pull_interval_minutes'
  | 'scan_interval_minutes'
  | 'requests_per_run'
  | 'requests_per_day';

export type NodeSettingName = ScalarSettingName | 'allowed_locations';

/** One allowed location; `key` is opaque (it identifies the entry in removal requests). */
export interface AllowedLocationType {
  key: string;
  path: string;
  status: LocationStatus;
  whole_disk: boolean;
}

export interface BooleanSettingType {
  value: boolean;
  source: SettingSource;
}

export interface NumberSettingType {
  value: number;
  source: SettingSource;
  min: number;
  max: number;
}

/** This node's portfolio settings in effect, each with its source. */
export interface NodeSettingsType {
  node_configured: boolean;
  setup_sentence: string | null;
  changed_at: string | null;
  allowed_locations: { source: SettingSource; max: number; locations: AllowedLocationType[] };
  pull_enabled: BooleanSettingType;
  pull_interval_minutes: NumberSettingType;
  scan_interval_minutes: NumberSettingType;
  requests_per_run: NumberSettingType;
  requests_per_day: NumberSettingType;
}

/** How many of this node's projects only this location allows. */
export interface LocationRemovalType {
  key: string;
  affected_projects: number;
}
