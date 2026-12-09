import type { ProjectType } from '../types';
import { nodeLabel } from './formatting';

/**
 * Paused, Missing, Check failed (held here only), At risk, the holding node when elsewhere, and
 * Summary pending (left out where the screen shows it with its reason).
 */
export function Badges({ project, showPending = true }: { project: ProjectType; showPending?: boolean }) {
  return (
    <span className="tags is-inline-flex mb-0">
      {project.paused && <span className="tag is-light">Paused</span>}
      {project.missing && <span className="tag is-warning">Missing</span>}
      {project.held_here && project.location?.error && <span className="tag is-danger">Check failed</span>}
      {project.at_risk && <span className="tag is-warning">At risk</span>}
      {!project.held_here && <span className="tag is-info is-light">On node {nodeLabel(project)}</span>}
      {showPending && project.summary_pending && <span className="tag is-primary is-light">Summary pending</span>}
    </span>
  );
}
