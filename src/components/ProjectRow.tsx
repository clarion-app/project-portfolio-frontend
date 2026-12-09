import { Link } from 'react-router-dom';
import type { ProjectType } from '../types';
import { Badges } from './Badges';
import { formatRelative, formatTimestamp } from './formatting';

export function ProjectRow({ project }: { project: ProjectType }) {
  return (
    <li className="is-flex is-flex-wrap-wrap is-align-items-baseline is-column-gap-4 py-2" style={{ borderTop: '1px solid var(--bulma-border-weak)' }}>
      <Link className="has-text-weight-semibold" to={`/clarion-app/project-portfolio/projects/${project.id}`}>
        {project.name}
      </Link>
      {project.languages.length > 0 && <span className="has-text-grey is-size-7">{project.languages.join(', ')}</span>}
      <span className="is-size-7">Changed {formatRelative(project.last_change_at)}</span>
      <Badges project={project} />
      {project.description && (
        <p
          className="is-size-7"
          style={{ flexBasis: '100%', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, overflow: 'hidden' }}
        >
          {project.description.text}
        </p>
      )}
      {project.latest_change_note && (
        <p
          className="is-size-7"
          title={formatTimestamp(project.latest_change_note.written_at)}
          style={{ flexBasis: '100%', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' }}
        >
          {`Latest change ${formatRelative(project.latest_change_note.written_at)}: ${project.latest_change_note.text}`}
        </p>
      )}
    </li>
  );
}
