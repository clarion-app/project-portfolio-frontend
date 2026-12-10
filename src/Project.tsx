import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  useGetProjectQuery,
  useListProjectsQuery,
  useRemoveProjectMutation,
  useRenameProjectMutation,
} from './projectPortfolioApi';
import { Badges } from './components/Badges';
import { ChangeNotesSection } from './components/ChangeNotesSection';
import { DescriptionSection } from './components/DescriptionSection';
import { MoveHereField } from './components/MoveHereField';
import { ProjectActions } from './components/ProjectActions';
import { ProjectFacts } from './components/ProjectFacts';
import { PullSection } from './components/PullSection';
import { RemoveDialog } from './components/RemoveDialog';
import {
  NEEDS_RE_ADD,
  PORTFOLIO_PATH,
  formatTimestamp,
  nodeLabel,
  projectPollingInterval,
  refusalMessage,
  setupSentence,
} from './components/formatting';
import type { ProjectType } from './types';

const MOVE_INTRO = 'Move this project here: it will be checked from this node, and the other node will stop checking it.';
const RE_ADD_INTRO = 'Give the directory on this node to resume checking it here.';
const REPOINT_INTRO = "Use this when the project's folder was renamed or moved on this node.";

function RenameForm({ project }: { project: ProjectType }) {
  const [name, setName] = useState(project.name);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [renameProject, { isLoading }] = useRenameProjectMutation();

  useEffect(() => setName(project.name), [project.name]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    try {
      await renameProject({ id: project.id, name }).unwrap();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <form onSubmit={submit} className="mb-4">
      <div className="field has-addons">
        <div className="control is-expanded">
          <input className="input" type="text" aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="control">
          <button className="button" type="submit" disabled={isLoading}>
            Save name
          </button>
        </div>
      </div>
      {refusal && <p className="help is-danger">{refusal}</p>}
    </form>
  );
}

function Location({ project }: { project: ProjectType }) {
  const location = project.location!;
  return (
    <div className="mb-4">
      <p>
        <span className="has-text-grey">Directory: </span>
        <span>{location.path}</span>
      </p>
      <p>
        <span className="has-text-grey">Last checked: </span>
        {formatTimestamp(location.last_checked_at)}
      </p>
      {location.error && <p className="has-text-danger">{location.error.message}</p>}
    </div>
  );
}

function ChangeDirectory({ project, enabled, disabledSentence }: { project: ProjectType; enabled: boolean; disabledSentence: string }) {
  const urgent = project.missing || project.location?.error?.code === 'relocated';
  const [open, setOpen] = useState(urgent);
  useEffect(() => {
    if (urgent) setOpen(true);
  }, [urgent]);

  return (
    <div className="mt-4">
      {!urgent && (
        <button className="button is-small is-text" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          Change directory
        </button>
      )}
      {open && <MoveHereField projectId={project.id} intro={REPOINT_INTRO} enabled={enabled} disabledSentence={disabledSentence} />}
    </div>
  );
}

/** One project: its facts, its directory and the actions this node can take. */
export function PortfolioProject() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [pollingInterval, setPollingInterval] = useState(30_000);
  const { data: project, error, isLoading } = useGetProjectQuery(id, { pollingInterval });
  const { data: list } = useListProjectsQuery();
  const [removeProject, remove] = useRemoveProjectMutation();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => setPollingInterval(projectPollingInterval(project)), [project]);

  if (isLoading) return <div className="section"><p>Loading…</p></div>;
  if ((error as { status?: number } | undefined)?.status === 404) {
    return <div className="section"><p>Project not found.</p></div>;
  }
  if (!project && error) {
    return <div className="section"><p className="has-text-danger">The project could not be loaded.</p></div>;
  }
  if (!project) return null;

  const addingEnabled = list?.meta.adding_enabled ?? true;
  const disabledSentence = list ? setupSentence(list.meta) : '';
  const heldHere = project.held_here && project.location !== null && !project.needs_re_add;

  async function confirmRemove() {
    try {
      await removeProject(project!.id).unwrap();
      setConfirming(false);
      navigate(PORTFOLIO_PATH);
    } catch {
      setConfirming(false);
    }
  }

  return (
    <div className="section">
      <h1 className="title">{project.name}</h1>
      <p className="mb-4">
        <Badges project={project} showPending={false} />
      </p>

      <DescriptionSection project={project} />

      <ChangeNotesSection key={project.id} project={project} />

      <RenameForm project={project} />

      {!project.held_here && <p className="mb-4">Checked on node {nodeLabel(project)}</p>}
      {project.needs_re_add && <p className="mb-4 has-text-warning-dark">{NEEDS_RE_ADD}</p>}
      {heldHere && <Location project={project} />}

      <ProjectFacts project={project} />

      {heldHere && project.pull !== null && <PullSection project={project} />}

      <div className="buttons">
        {heldHere && <ProjectActions project={project} />}
        <button className="button is-danger is-outlined" type="button" onClick={() => setConfirming(true)}>
          Remove
        </button>
      </div>

      {heldHere ? (
        <ChangeDirectory project={project} enabled={addingEnabled} disabledSentence={disabledSentence} />
      ) : (
        <MoveHereField
          projectId={project.id}
          intro={project.held_here ? RE_ADD_INTRO : MOVE_INTRO}
          enabled={addingEnabled}
          disabledSentence={disabledSentence}
        />
      )}

      {confirming && (
        <RemoveDialog name={project.name} busy={remove.isLoading} onConfirm={() => void confirmRemove()} onCancel={() => setConfirming(false)} />
      )}
    </div>
  );
}
