import { useParams } from 'react-router-dom';

export function Project() {
  const { id } = useParams();

  return (
    <div>
      <h1>Project</h1>
      <span data-testid="project-id">{id}</span>
    </div>
  );
}
