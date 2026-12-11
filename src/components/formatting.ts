import type { ActivityState, ProjectListMeta, ProjectType } from '../types';

export const PORTFOLIO_PATH = '/clarion-app/project-portfolio';
export const SETTINGS_PATH = '/clarion-app/project-portfolio/settings';

/** The API's setup sentences, shown when adding is not enabled. */
export const NODE_NOT_CONFIGURED =
  "This node has no node id yet, so it cannot hold projects. The node owner must finish the node's setup.";
export const NO_ALLOWED_LOCATIONS =
  'No allowed location on this node exists yet. Add one under Allowed locations on the Portfolio settings screen before adding projects.';
export const NEEDS_RE_ADD =
  "This node no longer has this project's directory on record. Add the same path again to resume checking.";

export function setupSentence(meta: ProjectListMeta | undefined): string {
  return meta?.node_id ? NO_ALLOWED_LOCATIONS : NODE_NOT_CONFIGURED;
}

/** The holding node by name, or the first 8 characters of its id. */
export function nodeLabel(project: ProjectType): string {
  return project.node_name ?? project.node_id.slice(0, 8);
}

export const ACTIVITY_LABELS: Record<ActivityState, string> = {
  active: 'Active',
  quiet: 'Quiet',
  dormant: 'Dormant',
};

export function activityLabel(state: ActivityState | null): string {
  return state === null ? 'Not checked yet' : ACTIVITY_LABELS[state];
}

export function kindLabel(kind: ProjectType['kind']): string {
  return kind === 'git' ? 'Git repository' : 'Plain directory';
}

export function formatTimestamp(iso: string | null): string {
  if (!iso) return 'never';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? 'unknown' : date.toLocaleString();
}

/** "3 days ago", "5 hours ago", "just now". */
export function formatRelative(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'never';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'unknown';
  const seconds = Math.max(0, Math.round((now.getTime() - then) / 1000));
  const units: [number, string][] = [
    [86_400 * 365, 'year'],
    [86_400 * 30, 'month'],
    [86_400, 'day'],
    [3_600, 'hour'],
    [60, 'minute'],
  ];
  for (const [size, name] of units) {
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      return `${n} ${name}${n === 1 ? '' : 's'} ago`;
    }
  }
  return 'just now';
}

/** A check was asked for and has not finished yet. */
export function checkPending(project: ProjectType | undefined): boolean {
  const location = project?.location;
  if (!location?.check_requested_at) return false;
  if (!location.last_checked_at) return true;
  return new Date(location.last_checked_at).getTime() < new Date(location.check_requested_at).getTime();
}

/** A description of this project is being written now. */
export function describing(project: ProjectType | undefined): boolean {
  return project?.summary_pending === true && project.summary_pending_reason?.code === 'in_progress';
}

/** A pull of this project is waiting to start or running now. */
export function pullActive(project: ProjectType | undefined): boolean {
  const state = project?.pull?.state;
  return state === 'queued' || state === 'pulling';
}

/**
 * Poll the Project screen every 5 s while a requested check is pending, a description is being
 * written or a pull is queued or running, otherwise every 30 s.
 */
export function projectPollingInterval(project: ProjectType | undefined): number {
  return checkPending(project) || describing(project) || pullActive(project) ? 5_000 : 30_000;
}

/** The `message` of a refusal body, from an RTK Query error. */
export function refusalMessage(error: unknown): string {
  const data = (error as { data?: { message?: unknown } } | undefined)?.data;
  return typeof data?.message === 'string' ? data.message : 'Something went wrong. Try again.';
}

/** The search haystack: name, manifest name, manifest description, directory name. */
export function matchesSearch(project: ProjectType, term: string): boolean {
  const needle = term.trim().toLowerCase();
  if (needle === '') return true;
  return [project.name, project.manifest?.name, project.manifest?.description, project.directory_name]
    .some((value) => typeof value === 'string' && value.toLowerCase().includes(needle));
}
