import { useState, type FormEvent } from 'react';
import { useAddProjectMutation } from '../projectPortfolioApi';
import { refusalMessage } from './formatting';

/** Add a project by typing or pasting its directory path (FR-001). */
/** `disabledSentence` is null until the list's meta has loaded (the field is disabled meanwhile). */
export function AddProjectField({ enabled, disabledSentence }: { enabled: boolean; disabledSentence: string | null }) {
  const [path, setPath] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [addProject, { isLoading }] = useAddProjectMutation();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    try {
      await addProject({ path }).unwrap();
      setPath('');
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  return (
    <form onSubmit={submit} className="mb-4">
      <div className="field has-addons">
        <div className="control is-expanded">
          <input
            className="input"
            type="text"
            aria-label="Directory path"
            placeholder="/home/you/code/project"
            value={path}
            disabled={!enabled}
            onChange={(e) => setPath(e.target.value)}
          />
        </div>
        <div className="control">
          <button className="button is-primary" type="submit" disabled={!enabled || isLoading || path.trim() === ''}>
            Add project
          </button>
        </div>
      </div>
      {!enabled && disabledSentence && <p className="help">{disabledSentence}</p>}
      {refusal && <p className="help is-danger">{refusal}</p>}
    </form>
  );
}
