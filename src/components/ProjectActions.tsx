import type { ProjectType } from '../types';
import { useCheckProjectMutation, usePauseProjectMutation, useResumeProjectMutation } from '../projectPortfolioApi';
import { checkPending } from './formatting';

/** Check now, Pause or Resume: only on the node that holds the project. */
export function ProjectActions({ project }: { project: ProjectType }) {
  const [checkProject, check] = useCheckProjectMutation();
  const [pauseProject, pause] = usePauseProjectMutation();
  const [resumeProject, resume] = useResumeProjectMutation();
  const checking = Boolean(project.location?.checking) || checkPending(project) || check.isLoading;

  return (
    <>
      <button
        className="button is-primary"
        type="button"
        disabled={checking || project.paused}
        onClick={() => void checkProject(project.id)}
      >
        Check now
      </button>
      {project.paused ? (
        <button className="button" type="button" disabled={resume.isLoading} onClick={() => void resumeProject(project.id)}>
          Resume
        </button>
      ) : (
        <button className="button" type="button" disabled={pause.isLoading} onClick={() => void pauseProject(project.id)}>
          Pause
        </button>
      )}
    </>
  );
}
