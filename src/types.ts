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
}

export interface ProjectListMeta {
  node_id: string | null;
  adding_enabled: boolean;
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
