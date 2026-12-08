import type { ReactNode } from 'react';
import type { ProjectType } from '../types';
import { activityLabel, formatTimestamp, kindLabel } from './formatting';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="column is-one-third-desktop is-half-tablet">
      <dt className="has-text-grey is-size-7">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Every fact computed from the directory (contracts/api.md), as plain text. */
export function ProjectFacts({ project }: { project: ProjectType }) {
  const git = project.git;

  return (
    <section aria-labelledby="project-facts-heading" className="mb-4">
      <h2 id="project-facts-heading" className="title is-5">Facts</h2>
      <dl className="columns is-multiline">
        <Fact label="Kind">{kindLabel(project.kind)}</Fact>
        <Fact label="Activity">{activityLabel(project.activity_state)}</Fact>
        {project.at_risk && <Fact label="Uncommitted work">At risk: unchanged for more than 7 days</Fact>}
        <Fact label="Last change">{formatTimestamp(project.last_change_at)}</Fact>
        {project.languages.length > 0 && <Fact label="Languages">{project.languages.join(', ')}</Fact>}
        {project.manifest?.name && <Fact label="Manifest name">{project.manifest.name}</Fact>}
        {project.manifest?.description && <Fact label="Description">{project.manifest.description}</Fact>}
        {project.file_count !== null && (
          <Fact label="Files">{project.file_count_capped ? `${project.file_count} (stopped counting)` : String(project.file_count)}</Fact>
        )}
        {git && (
          <>
            <Fact label="Branch">{git.detached ? 'Detached HEAD' : git.branch ?? '—'}</Fact>
            <Fact label="Upstream">
              {!git.has_upstream
                ? 'No upstream'
                : git.ahead === null || git.behind === null
                  ? 'Not available'
                  : `${git.ahead} ahead, ${git.behind} behind`}
            </Fact>
            {git.uncommitted !== null && <Fact label="Uncommitted">{plural(git.uncommitted, 'uncommitted file', 'uncommitted files')}</Fact>}
            {git.last_commit_subject !== null && <Fact label="Last commit">{git.last_commit_subject}</Fact>}
            {git.last_commit_at !== null && <Fact label="Last commit time">{formatTimestamp(git.last_commit_at)}</Fact>}
            {git.commits_7d !== null && git.commits_30d !== null && (
              <Fact label="Commits">{`${git.commits_7d} in 7 days, ${git.commits_30d} in 30 days`}</Fact>
            )}
          </>
        )}
        {project.plain && <Fact label="Newest file">{formatTimestamp(project.plain.newest_mtime)}</Fact>}
      </dl>
    </section>
  );
}
