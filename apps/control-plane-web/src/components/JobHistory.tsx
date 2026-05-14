import { JOB_HISTORY_INTERACTIONS, JOB_STATUS_LABELS } from '../app-contract';
import type { ControlPlaneJob } from '../lib/api-client';

export function JobHistory({ jobs, onRetry, onDetails }: { jobs: ControlPlaneJob[]; onRetry: (job: ControlPlaneJob) => void; onDetails: (job: ControlPlaneJob) => void }) {
  return (
    <section aria-labelledby="jobs-heading">
      <h2 id="jobs-heading">Job history</h2>
      <p>{JOB_HISTORY_INTERACTIONS.retry}. {JOB_HISTORY_INTERACTIONS.details}.</p>
      <ul data-testid="job-history">
        {jobs.map((job) => (
          <li key={job.id} onDoubleClick={() => job.status === 'failed_needs_review' && onRetry(job)} onContextMenu={(event) => { event.preventDefault(); onDetails(job); }}>
            <strong>{job.customer?.customerName ?? job.id}</strong>
            <span>{JOB_STATUS_LABELS[job.status as keyof typeof JOB_STATUS_LABELS] ?? job.status}</span>
            {job.failure ? <em>{job.failure.message}</em> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
