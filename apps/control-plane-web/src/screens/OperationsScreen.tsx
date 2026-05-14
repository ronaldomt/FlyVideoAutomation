import { JobHistory } from '../components/JobHistory';
import type { ControlPlaneSnapshot } from '../lib/api-client';

export function OperationsScreen({ snapshot, onDetection, onRetry, onDetails }: { snapshot: ControlPlaneSnapshot; onDetection: (enabled: boolean) => void; onRetry: (id: string) => void; onDetails: (id: string) => void }) {
  return (
    <main>
      <h1>FLY Video Control Plane</h1>
      <section aria-labelledby="setup-heading"><h2 id="setup-heading">Setup and Google auth</h2><pre>{JSON.stringify(snapshot.readiness ?? {}, null, 2)}</pre></section>
      <section aria-labelledby="detection-heading"><h2 id="detection-heading">Media detection</h2><button onClick={() => onDetection(true)}>Start detection</button><button onClick={() => onDetection(false)}>Stop detection</button><pre>{JSON.stringify(snapshot.detection ?? {}, null, 2)}</pre></section>
      <section aria-labelledby="queue-heading"><h2 id="queue-heading">Background upload queue</h2><p>{snapshot.queue.length} queued job(s). Uploads run one at a time.</p></section>
      <JobHistory jobs={snapshot.jobs} onRetry={(job) => onRetry(job.id)} onDetails={(job) => onDetails(job.id)} />
      <section aria-labelledby="wipe-heading"><h2 id="wipe-heading">Optional wipe</h2><p>Wipe is available only after deterministic local-ready verification passes.</p></section>
    </main>
  );
}
