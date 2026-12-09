/** The API's Project object (contracts/api.md, `ProjectResource`). */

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
  summary_pending: boolean;
  summary_pending_reason: SummaryPendingReasonType | null;
}

/** The shared description: plain text, when it was produced and by which model. */
export interface DescriptionType {
  text: string;
  produced_at: string | null;
  model: string | null;
}

export type SummaryPendingCode =
  | 'assistant_unavailable'
  | 'no_model'
  | 'server_gone'
  | 'limits_zero'
  | 'in_progress'
  | 'last_failed'
  | 'server_backoff'
  | 'once_a_day'
  | 'daily_limit'
  | 'waiting';

/** Why a project held here is still waiting for a description; `eligible_at` only for `once_a_day`. */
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
