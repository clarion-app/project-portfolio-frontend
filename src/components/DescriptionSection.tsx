import { Link } from 'react-router-dom';
import type { DescriptionType, ProjectType, SummaryPendingReasonType } from '../types';
import { SETTINGS_PATH, formatRelative, formatTimestamp } from './formatting';

/** Reasons the user can act on in Settings. */
const SETTINGS_REASONS = new Set(['no_model', 'server_gone']);

function writtenBy(description: DescriptionType): string {
  const model = description.model ?? 'an unknown model';
  return description.produced_at ? `Written by ${model}, ${formatRelative(description.produced_at)}` : `Written by ${model}`;
}

function reasonSentence(reason: SummaryPendingReasonType): string {
  if (reason.code === 'once_an_hour' && reason.eligible_at) {
    return `${reason.message} Due after ${formatTimestamp(reason.eligible_at)}.`;
  }
  return reason.message;
}

/** The Project screen's Description: the shared text as plain text, who wrote it, and why one is pending. */
export function DescriptionSection({ project }: { project: ProjectType }) {
  const description = project.description;
  const reason = project.summary_pending ? project.summary_pending_reason : null;

  return (
    <section aria-labelledby="project-description-heading" className="mb-4">
      <h2 id="project-description-heading" className="title is-5">
        Description
      </h2>
      {description ? (
        <>
          <p style={{ whiteSpace: 'pre-wrap' }}>{description.text}</p>
          <p className="is-size-7 has-text-grey">{writtenBy(description)}</p>
        </>
      ) : (
        <p className="has-text-grey">No description yet.</p>
      )}
      {project.summary_pending && (
        <div className="mt-2">
          <span className="tag is-primary is-light">Summary pending</span>
          {reason && <p>{reasonSentence(reason)}</p>}
          {reason && SETTINGS_REASONS.has(reason.code) && (
            <p>
              <Link to={SETTINGS_PATH}>Open Settings</Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
