import { useState } from 'react';
import { usePullNowMutation, useSetPullingMutation } from '../projectPortfolioApi';
import type { ProjectType, PullStateCode, PullType } from '../types';
import { formatTimestamp, refusalMessage } from './formatting';

const PULL_SETUP_NOTE =
  "Pulling uses the git credentials of the account Clarion's background work runs as (its ssh keys and agent, and its own git credential helper; helpers that need a desktop keyring do not work there). Clarion keeps none of its own. That account needs write access to this directory, files a pull creates belong to it, and git refuses a repository owned by another account.";

/** States whose sentence is shown in place of the last result. */
const STATE_SENTENCE_STATES: PullStateCode[] = ['off', 'off_node', 'paused', 'missing', 'queued', 'pulling', 'never'];

function ResultLine({ pull }: { pull: PullType }) {
  const result = pull.result;
  if (STATE_SENTENCE_STATES.includes(pull.state) || result === null) {
    return <p className="mb-2">{pull.state_message}</p>;
  }

  const colour = pull.state === 'interrupted' ? 'has-text-danger' : result.needs_setup || pull.state === 'diverged' ? 'has-text-warning-dark' : '';
  return (
    <p className={`mb-2 ${colour}`.trim()}>
      {result.needs_setup && <span>Setup needed on this node: </span>}
      {result.message}
      <span className="has-text-grey"> · {formatTimestamp(result.at)}</span>
    </p>
  );
}

function fetchLine(pull: PullType): string | null {
  if (!pull.fetched_at) return null;
  const counts = pull.ahead !== null && pull.behind !== null ? `, ahead ${pull.ahead}, behind ${pull.behind}` : '';
  return `Last fetched: ${formatTimestamp(pull.fetched_at)}${counts}`;
}

/** Pulling from the project's upstream on this node: the switch, Pull now, and the last result. */
export function PullSection({ project }: { project: ProjectType }) {
  const pull = project.pull!;
  const [setPulling, switching] = useSetPullingMutation();
  const [pullNow, requesting] = usePullNowMutation();
  const [refusal, setRefusal] = useState<string | null>(null);

  async function toggle() {
    setRefusal(null);
    try {
      await setPulling({ id: project.id, enabled: !pull.enabled }).unwrap();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  async function requestPull() {
    setRefusal(null);
    try {
      await pullNow(project.id).unwrap();
    } catch (error) {
      setRefusal(refusalMessage(error));
    }
  }

  const fetched = fetchLine(pull);

  return (
    <section aria-labelledby="project-pull-heading" className="mb-4">
      <h2 id="project-pull-heading" className="title is-5">
        Updates from its upstream
      </h2>
      {!pull.node_enabled ? (
        <p>{pull.state_message}</p>
      ) : (
        <>
          <div className="field">
            <label className="checkbox">
              <input type="checkbox" checked={pull.enabled} disabled={switching.isLoading} onChange={() => void toggle()} />{' '}
              Pull updates automatically
            </label>
          </div>
          <ResultLine pull={pull} />
          {fetched && <p className="is-size-7">{fetched}</p>}
          {pull.backing_off && <p className="is-size-7">Next attempt: {formatTimestamp(pull.next_attempt_at)}</p>}
          <p className="is-size-7">Pulls at most once every {pull.interval_minutes} minutes.</p>
          {pull.can_pull_now && (
            <button className="button is-small mt-2" type="button" disabled={requesting.isLoading} onClick={() => void requestPull()}>
              Pull now
            </button>
          )}
          {refusal && <p className="help is-danger">{refusal}</p>}
          <p className="is-size-7 has-text-grey mt-2">{PULL_SETUP_NOTE}</p>
        </>
      )}
    </section>
  );
}
