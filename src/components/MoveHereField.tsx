import { useState, type FormEvent } from 'react';
import { useMoveProjectMutation } from '../projectPortfolioApi';
import { refusalMessage } from './formatting';

/**
 * Move the project to this node, or point it at another directory on this
 * node (research R16, U2). A refusal is shown verbatim and changes nothing.
 */
export function MoveHereField({
  projectId,
  intro,
  enabled,
  disabledSentence,
}: {
  projectId: string;
  intro: string;
  enabled: boolean;
  disabledSentence: string;
}) {
  const [path, setPath] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [moveProject, { isLoading }] = useMoveProjectMutation();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    try {
      await moveProject({ id: projectId, path }).unwrap();
      setPath('');
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <form onSubmit={submit} className="box">
      <p className="mb-2">{intro}</p>
      <div className="field has-addons">
        <div className="control is-expanded">
          <input
            className="input"
            type="text"
            aria-label="Directory path on this node"
            value={path}
            disabled={!enabled}
            onChange={(e) => setPath(e.target.value)}
          />
        </div>
        <div className="control">
          <button className="button is-link" type="submit" disabled={!enabled || isLoading || path.trim() === ''}>
            Move here
          </button>
        </div>
      </div>
      {!enabled && disabledSentence && <p className="help">{disabledSentence}</p>}
      {refusal && <p className="help is-danger">{refusal}</p>}
    </form>
  );
}
