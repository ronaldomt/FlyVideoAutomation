import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { JobService } from '../services/job-service.js';
import type { UploadQueue } from '../queue/upload-queue.js';
import type { BackgroundUploadWorker } from '../queue/background-upload-worker.js';
import type { ConfigService, ConfigUpdateInput } from '../services/config-service.js';
import type { AuthService } from '../services/auth-service.js';
import type { DetectionService } from '../services/detection-service.js';
import type { BackendSupervisor } from '../runtime/backend-supervisor.js';
import type { OperatorLoopService } from '../services/operator-loop-service.js';
import type { CustomerService } from '../services/customer-service.js';
import { WipeService } from '../services/wipe-service.js';
import { handleConfigRoute } from './routes/config-routes.js';
import { handleAuthRoute } from './routes/auth-routes.js';
import { handleDetectionRoute } from './routes/detection-routes.js';
import { handleRuntimeRoute } from './routes/runtime-routes.js';
import { handleCustomerRoute } from './routes/customer-routes.js';

export interface ControlPlaneApiDeps {
  jobService: JobService;
  uploadQueue?: UploadQueue;
  uploadWorker?: Pick<BackgroundUploadWorker, 'kick'>;
  configService?: ConfigService;
  authService?: AuthService;
  detectionService?: DetectionService;
  runtimeSupervisor?: BackendSupervisor;
  operatorLoopService?: OperatorLoopService;
  wipeService?: WipeService;
  customerService?: CustomerService;
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

export interface ControlPlaneServer {
  server: Server;
  start(port?: number): Promise<{ url: string; port: number }>;
  stop(): Promise<void>;
}

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

export function isLocalHost(host: string): boolean {
  const normalized = host.split(':')[0]?.replace(/^\[|\]$/g, '').toLowerCase() ?? '';
  return LOCAL_HOSTS.has(normalized);
}

export function createControlPlaneServer(deps: ControlPlaneApiDeps, host = '127.0.0.1'): ControlPlaneServer {
  if (!isLocalHost(host)) throw new Error(`Control plane must bind to localhost only; got ${host}`);
  const server = createServer(async (request, response) => {
    if (request.method === 'OPTIONS') {
      writeJson(response, 204, {});
      return;
    }
    const result = await handleControlPlaneRequest(request, deps);
    writeJson(response, result.status, result.body);
  });
  return {
    server,
    start(port = 0) {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          const address = server.address() as AddressInfo;
          resolve({ url: `http://${host}:${address.port}`, port: address.port });
        });
      });
    },
    stop() {
      return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  };
}

export async function handleControlPlaneRequest(request: Pick<IncomingMessage, 'method' | 'url'>, deps: ControlPlaneApiDeps): Promise<ApiResponse> {
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

  try {
    if (method === 'GET' && url.pathname === '/health') return ok({ ok: true, scope: 'local-only' });
    if (method === 'GET' && url.pathname === '/api/readiness') return ok(await deps.jobService.readiness());
    if (url.pathname === '/api/config') return deps.configService ? handleConfigRoute(method, deps.configService, queryConfigUpdate(url)) : unavailable('Config service is not configured');
    if (url.pathname === '/api/auth') return deps.authService ? handleAuthRoute(method, deps.authService, url.searchParams.get('action'), url.searchParams.get('code')) : unavailable('Auth service is not configured');
    if (url.pathname === '/api/detection') return deps.detectionService ? handleDetectionRoute(method, deps.detectionService, url.searchParams.get('enabled') === 'true') : unavailable('Detection service is not configured');
    if (url.pathname === '/api/customers') return deps.customerService ? handleCustomerRoute(method, deps.customerService, url.searchParams.get('date')) : unavailable('Customer calendar service is not configured');
    if (url.pathname === '/api/runtime') return deps.runtimeSupervisor ? handleRuntimeRoute(method, deps.runtimeSupervisor) : unavailable('Runtime supervisor is not configured');
    if (method === 'GET' && url.pathname === '/api/queue') return ok({ jobs: deps.uploadQueue ? await deps.uploadQueue.queuedJobs() : [] });
    if (method === 'GET' && url.pathname === '/api/jobs') return ok({ jobs: await deps.jobService.history() });
    if (method === 'POST' && url.pathname === '/api/import') return handleImportRoute(url, deps);
    if (parts[0] === 'api' && parts[1] === 'jobs' && parts[2]) {
      const jobId = parts[2];
      if (method === 'GET' && parts.length === 3) {
        const job = await deps.jobService.jobDetails(jobId);
        return job ? ok({ job }) : notFound(`Unknown job: ${jobId}`);
      }
      if (method === 'GET' && parts[3] === 'wipe-eligibility') {
        const job = await deps.jobService.jobDetails(jobId);
        if (!job) return notFound(`Unknown job: ${jobId}`);
        const wipe = await (deps.wipeService ?? new WipeService()).verify(job);
        await deps.jobService.recordWipeEligibility?.(jobId, wipe);
        return ok({ wipe });
      }
      if (method === 'POST' && parts[3] === 'retry') {
        if (!deps.uploadQueue) return unavailable('Upload queue is not configured');
        const job = await deps.uploadQueue.enqueue(jobId);
        if (job.status === 'queued') deps.uploadWorker?.kick();
        return ok({ job });
      }
    }
    return notFound(`No route for ${method} ${url.pathname}`);
  } catch (error) {
    return { status: 500, body: { error: error instanceof Error ? error.message : String(error) } };
  }
}

function queryConfigUpdate(url: URL): ConfigUpdateInput {
  return {
    localImportRoot: url.searchParams.get('localImportRoot') ?? undefined,
    driveRootFolder: url.searchParams.get('driveRootFolder') ?? undefined,
    timezone: url.searchParams.get('timezone') ?? undefined,
    ffmpegPath: url.searchParams.get('ffmpegPath') ?? undefined,
    statePath: url.searchParams.get('statePath') ?? undefined,
    googleAuth: {
      mode: optionalAuthMode(url.searchParams.get('googleAuth.mode')),
      profile: url.searchParams.get('googleAuth.profile') ?? undefined,
      credentialsPath: url.searchParams.get('googleAuth.credentialsPath') ?? undefined,
      clientCredentialsPath: url.searchParams.get('googleAuth.clientCredentialsPath') ?? undefined,
      tokenPath: url.searchParams.get('googleAuth.tokenPath') ?? undefined,
      subjectEmail: url.searchParams.get('googleAuth.subjectEmail') ?? undefined
    },
    watcher: {
      mountRoots: optionalCsv(url.searchParams.get('watcher.mountRoots')),
      debounceMs: optionalNumber(url.searchParams.get('watcher.debounceMs')),
      stabilityMs: optionalNumber(url.searchParams.get('watcher.stabilityMs')),
      pollIntervalMs: optionalNumber(url.searchParams.get('watcher.pollIntervalMs'))
    },
    calendar: {
      calendarId: url.searchParams.get('calendar.calendarId') ?? undefined
    },
    uploadLog: {
      localPath: url.searchParams.get('uploadLog.localPath') ?? undefined,
      driveFileName: url.searchParams.get('uploadLog.driveFileName') ?? undefined
    }
  };
}

function optionalCsv(value: string | null): string[] | undefined {
  if (value === null) return undefined;
  return value.split(',').map((part) => part.trim()).filter(Boolean);
}

function optionalNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function optionalAuthMode(value: string | null): 'oauth' | 'service_account' | undefined {
  return value === 'oauth' || value === 'service_account' ? value : undefined;
}

async function handleImportRoute(url: URL, deps: ControlPlaneApiDeps): Promise<ApiResponse> {
  if (!deps.operatorLoopService || !deps.detectionService) return unavailable('Import service is not configured');
  const sourceId = url.searchParams.get('sourceId');
  const customerName = url.searchParams.get('customerName')?.trim();
  const eventId = url.searchParams.get('eventId')?.trim();
  const deleteSourceFiles = parseBooleanParam(url.searchParams.get('deleteSourceFiles'));
  if (!sourceId) return { status: 400, body: { error: 'sourceId is required' } };
  if (!customerName && !eventId) return { status: 400, body: { error: 'customerName or eventId is required' } };
  if (deleteSourceFiles === undefined) return { status: 400, body: { error: 'deleteSourceFiles decision is required before importing media' } };

  const detection = await deps.detectionService.state();
  const source = detection.sources.sources.find((candidate) => candidate.id === sourceId);
  if (!source) return notFound(`Detected source not found: ${sourceId}`);

  const operatingDate = new Date().toISOString().slice(0, 10);
  const prepared = deps.customerService
    ? await deps.customerService.prepareSelection({ eventId, customerName, date: operatingDate })
    : { customer: { customerName: customerName!, customerFolderName: customerName!, operatingDate }, localJobPath: undefined };
  const result = await deps.operatorLoopService.processSource(source, {
    ...prepared,
    queueUpload: true,
    deleteSourceFiles
  });
  if (result.job?.status === 'queued') deps.uploadWorker?.kick();
  return ok(result);
}

function parseBooleanParam(value: string | null): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function ok(body: unknown): ApiResponse {
  return { status: 200, body };
}

function unavailable(error: string): ApiResponse {
  return { status: 503, body: { error } };
}

function notFound(error: string): ApiResponse {
  return { status: 404, body: { error } };
}

function writeJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type'
  });
  response.end(status === 204 ? '' : `${JSON.stringify(body)}\n`);
}
