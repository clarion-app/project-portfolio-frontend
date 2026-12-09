import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useListProjectsQuery } from './projectPortfolioApi';
import { AddProjectField } from './components/AddProjectField';
import { AnalysisBanner } from './components/AnalysisBanner';
import { ProjectRow } from './components/ProjectRow';
import { SETTINGS_PATH, matchesSearch, setupSentence } from './components/formatting';
import type { ProjectType } from './types';

const GROUPS: { key: string; title: string; test: (p: ProjectType) => boolean }[] = [
  { key: 'active', title: 'Active', test: (p) => p.activity_state === 'active' },
  { key: 'quiet', title: 'Quiet', test: (p) => p.activity_state === 'quiet' },
  { key: 'dormant', title: 'Dormant', test: (p) => p.activity_state === 'dormant' },
  { key: 'unchecked', title: 'Not checked yet', test: (p) => p.activity_state === null },
];

const ALL_LANGUAGES = '';

/** The user's projects grouped by activity state, with search, a language filter and Add project. */
export function Portfolio() {
  const { data, isLoading, isError } = useListProjectsQuery(undefined, { pollingInterval: 30_000 });
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState(ALL_LANGUAGES);

  const projects: ProjectType[] = data?.data ?? [];
  const languages = useMemo(
    (): string[] =>
      Array.from(new Set<string>(projects.reduce<string[]>((all, p) => all.concat(p.languages), []))).sort((a, b) => a.localeCompare(b)),
    [projects],
  );
  const shown = projects.filter(
    (p) => matchesSearch(p, search) && (language === ALL_LANGUAGES || p.languages.includes(language)),
  );

  return (
    <div className="section">
      <div className="is-flex is-justify-content-space-between is-align-items-baseline">
        <h1 className="title">Portfolio</h1>
        <Link to={SETTINGS_PATH}>Settings</Link>
      </div>

      <AnalysisBanner state={data?.meta.analysis_model} />

      <AddProjectField enabled={data?.meta.adding_enabled ?? false} disabledSentence={data ? setupSentence(data.meta) : null} />

      <div className="field is-grouped mb-4">
        <div className="control is-expanded">
          <input
            className="input"
            type="search"
            aria-label="Search projects"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="control">
          <div className="select">
            <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value={ALL_LANGUAGES}>All languages</option>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {isLoading && <p>Loading…</p>}
      {isError && <p className="has-text-danger">The portfolio could not be loaded.</p>}
      {data && projects.length === 0 && <p>No projects yet. Add a directory to start.</p>}
      {data && projects.length > 0 && shown.length === 0 && <p>No projects match.</p>}

      {GROUPS.map((group) => {
        const members = shown.filter(group.test);
        if (members.length === 0) return null;
        const headingId = `portfolio-group-${group.key}`;
        return (
          <section key={group.key} aria-labelledby={headingId} className="mb-5">
            <h2 id={headingId} className="title is-5">
              {group.title}
            </h2>
            <ul>
              {members.map((p) => (
                <ProjectRow key={p.id} project={p} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
