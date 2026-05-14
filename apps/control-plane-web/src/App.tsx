import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { CONTROL_PLANE_API_ORIGIN } from './app-contract';
import {
  importSource,
  loadSnapshot,
  completeOAuth,
  requestAuthAction,
  retryJob,
  saveConfig,
  setDetection,
  verifyWipeEligibility,
  type ControlPlaneAuth,
  type ControlPlaneConfig,
  type ControlPlaneCustomers,
  type ControlPlaneDetection,
  type ControlPlaneJob,
  type ControlPlaneReadiness,
  type ControlPlaneRuntime,
  type ControlPlaneAuthAction,
  type WipeEligibility
} from './lib/api-client';
import { applyLocalImportRootChange, cloneConfig, isConfigDirty, syncConfigDraft } from './lib/config-draft';
import './styles.css';

type StatusColor = 'green' | 'blue' | 'yellow' | 'red' | 'muted';

type UiJob = {
  id: string;
  customerName: string;
  status: string;
  fileCount: number;
  createdAt: string;
  driveUrl: string | null;
  error: string | null;
  progressPct?: number;
  wipe?: WipeEligibility;
  sourceDeletion?: ControlPlaneJob['sourceDeletion'];
};

const STATUS_CFG: Record<string, { label: string; short: string; color: StatusColor }> = {
  detected: { label: 'Detected', short: 'Detected', color: 'muted' },
  copying: { label: 'Copying locally', short: 'Copying', color: 'blue' },
  copied: { label: 'Copied locally', short: 'Copied', color: 'blue' },
  extracting_frames: { label: 'Extracting JPG frames', short: 'Extracting', color: 'blue' },
  frames_extracted: { label: 'Frames extracted', short: 'Frames', color: 'blue' },
  local_ready: { label: 'Local files ready — safe to remove media', short: 'Local ready', color: 'green' },
  queued: { label: 'Queued for background upload', short: 'Queued', color: 'muted' },
  uploading: { label: 'Uploading in background', short: 'Uploading', color: 'blue' },
  uploaded: { label: 'Uploaded', short: 'Uploaded', color: 'green' },
  sharing: { label: 'Verifying public sharing', short: 'Sharing', color: 'blue' },
  complete: { label: 'Complete', short: 'Complete', color: 'green' },
  failed_needs_review: { label: 'Failed — double-click to retry', short: 'Failed', color: 'red' },
  pending_retry: { label: 'Pending retry', short: 'Retry', color: 'yellow' }
};

const EMPTY_CONFIG: ControlPlaneConfig = {
  localImportRoot: '',
  driveRootFolder: '',
  driveRootFolderId: '',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  googleAuthMode: 'oauth',
  googleAuth: { mode: 'oauth', profile: 'default' },
  ffmpegPath: 'ffmpeg',
  statePath: '',
  watcher: { mountRoots: [], debounceMs: 1500, stabilityMs: 2000, pollIntervalMs: 250 },
  calendar: { calendarId: 'primary' },
  uploadLog: { localPath: '', driveFileName: 'fly-video-upload-log.csv' }
};

const EMPTY_AUTH: ControlPlaneAuth = { mode: 'service_account', authenticated: false, actionRequired: 'credentials_missing' };
const EMPTY_RUNTIME: ControlPlaneRuntime = { status: 'unknown', version: '0.1.0', platform: navigator.platform || 'unknown', uptime: 0, detectionCapable: false };
const EMPTY_DETECTION: ControlPlaneDetection = { enabled: false, status: 'disabled', sources: [], issues: [], supported: false, platform: 'unknown' };
const EMPTY_READINESS: ControlPlaneReadiness = { ready: false, checks: [] };
const EMPTY_CUSTOMERS: ControlPlaneCustomers = { choices: [], issues: [], date: new Date().toISOString().slice(0, 10) };

function formatUptime(secs: number) {
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${secs % 60}s`;
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
}

function toUiJob(job: ControlPlaneJob): UiJob {
  return {
    id: job.id,
    customerName: job.customer?.customerName || job.customer?.customerFolderName || 'Unassigned customer',
    status: job.status,
    fileCount: job.videos?.length ?? 0,
    createdAt: job.createdAt,
    driveUrl: job.publicLink ?? null,
    error: job.failure?.message ?? null,
    progressPct: job.status === 'uploading' ? 50 : undefined,
    wipe: job.wipeEligibility,
    sourceDeletion: job.sourceDeletion
  };
}

function isLocallySafeStatus(status: string) {
  return status === 'local_ready' || status === 'queued' || status === 'uploading' || status === 'complete';
}

function detectionPresentation(detection: ControlPlaneDetection): { label: string; color: StatusColor; title: string; subtitle: string; active: boolean } {
  const source = detection.sources[0];
  if (detection.status === 'unsupported') return { label: 'Unsupported', color: 'yellow', title: 'Media detection unsupported', subtitle: detection.unsupportedReason || detection.issues[0] || 'This machine cannot run media detection yet.', active: false };
  if (detection.status === 'error') return { label: 'Error', color: 'red', title: 'Could not start detection', subtitle: detection.lastError || detection.issues[0] || 'Check the backend logs and try again.', active: false };
  if (detection.status === 'starting') return { label: 'Starting', color: 'blue', title: 'Starting media watcher', subtitle: 'Preparing local SD/GoPro watcher…', active: true };
  if (detection.status === 'stopping') return { label: 'Stopping', color: 'yellow', title: 'Stopping media watcher', subtitle: 'Closing the local watcher…', active: true };
  if (detection.status === 'source_detected' && source) return { label: 'Source detected', color: 'blue', title: 'Source detected', subtitle: `Detected ${source.rootPath}`, active: true };
  if (detection.status === 'watching' || detection.enabled) return { label: 'Watching', color: 'blue', title: 'Watching for SD/GoPro', subtitle: 'Insert an SD card or connect a GoPro.', active: true };
  return { label: 'Off', color: 'muted', title: 'Start watching for media', subtitle: 'Turn on to begin detecting media.', active: false };
}

const Dot = ({ color = 'muted' }: { color?: StatusColor }) => <span className={`dot dot-${color}`} />;
const Pill = ({ label, color = 'muted', showDot = true }: { label: string; color?: StatusColor; showDot?: boolean }) => (
  <span className={`pill pill-${color}`}>{showDot && <Dot color={color} />}{label}</span>
);
const Badge = ({ children, color = 'muted' }: { children: ReactNode; color?: StatusColor }) => <span className={`cp-nav-badge badge-${color}`}>{children}</span>;
const Toggle = ({ on, onChange, disabled = false }: { on: boolean; onChange: (value: boolean) => void; disabled?: boolean }) => (
  <button className={`toggle toggle-${on ? 'on' : 'off'}`} onClick={() => onChange(!on)} role="switch" aria-checked={on} disabled={disabled}>
    <span className="toggle-thumb" />
  </button>
);
const ProgressBar = ({ pct }: { pct: number }) => <div className="prog-wrap"><div className="prog-fill" style={{ width: `${pct}%` }} /></div>;

function ContextMenu({ x, y, job, onDetails, onRetry, onClose }: { x: number; y: number; job: UiJob; onDetails: (job: UiJob) => void; onRetry: (jobId: string) => void; onClose: () => void }) {
  return <>
    <div className="ctx-wrap" onClick={onClose} onContextMenu={e => { e.preventDefault(); onClose(); }} />
    <div className="ctx-menu" style={{ left: Math.min(x, window.innerWidth - 190), top: Math.min(y, window.innerHeight - 140) }}>
      <button className="ctx-item" onClick={() => { onDetails(job); onClose(); }}>Open details</button>
      {job.status === 'failed_needs_review' && <button className="ctx-item" onClick={() => { onRetry(job.id); onClose(); }}>Retry upload</button>}
      <div className="ctx-sep" />
      <button className="ctx-item txt-muted" onClick={() => { navigator.clipboard?.writeText(job.id).catch(() => {}); onClose(); }}>Copy job ID</button>
      {job.driveUrl && <button className="ctx-item" onClick={() => { window.open(job.driveUrl, '_blank'); onClose(); }}>Open in Drive ↗</button>}
    </div>
  </>;
}

function DetailDrawer({ job, onClose, onRetry }: { job: UiJob | null; onClose: () => void; onRetry: (jobId: string) => void }) {
  if (!job) return null;
  const cfg = STATUS_CFG[job.status] || { label: job.status, short: job.status, color: 'muted' as StatusColor };
  return <>
    <div className="drawer-overlay" onClick={onClose} />
    <aside className="drawer">
      <div className="drawer-hd"><span className="drawer-title">Job Details</span><button className="btn-icon" onClick={onClose}>✕</button></div>
      <div className="drawer-body">
        <div className="detail-row"><span className="detail-k">Job ID</span><span className="detail-v-mono">{job.id}</span></div>
        <div className="detail-row"><span className="detail-k">Customer</span><span className="detail-v">{job.customerName}</span></div>
        <div className="detail-row"><span className="detail-k">Status</span><div><Pill label={cfg.short} color={cfg.color} /><div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{cfg.label}</div></div></div>
        <div className="detail-row"><span className="detail-k">Files</span><span className="detail-v" style={{ fontVariantNumeric: 'tabular-nums' }}>{job.fileCount > 0 ? job.fileCount : '—'}</span></div>
        <div className="detail-row"><span className="detail-k">Created</span><span className="detail-v-mono">{fmtDate(job.createdAt)}</span></div>
        {job.driveUrl && <div className="detail-row"><span className="detail-k">Drive</span><a href={job.driveUrl} target="_blank" className="detail-link">Open folder ↗</a></div>}
        {job.sourceDeletion && <div className="detail-row"><span className="detail-k">Source delete</span><span className="detail-v">{job.sourceDeletion.requested ? `Requested — ${job.sourceDeletion.status.replaceAll('_', ' ')}` : 'No'}</span></div>}
        {isLocallySafeStatus(job.status) && <div className="detail-lr"><strong style={{ display: 'block', marginBottom: 4 }}>Safe to remove media</strong>Files verified locally by the runtime. Upload can continue in the background queue.</div>}
        {job.error && <div className="detail-error"><span className="detail-error-lbl">Error</span><p className="detail-error-msg">{job.error}</p></div>}
        {job.status === 'failed_needs_review' && <div className="detail-footer"><button className="btn btn-primary" onClick={() => { onRetry(job.id); onClose(); }}>Retry upload</button></div>}
      </div>
    </aside>
  </>;
}

function SetupSection({ auth, readiness, authAction, busy, onAuthAction, onOAuthComplete }: { auth: ControlPlaneAuth; readiness: ControlPlaneReadiness; authAction: ControlPlaneAuthAction | null; busy: boolean; onAuthAction: () => void; onOAuthComplete: (code: string) => void }) {
  const driveState = auth.authenticated ? 'connected' : 'disconnected';
  const [oauthCode, setOauthCode] = useState('');
  const authCommand = authAction?.command?.join(' ');
  return <div className="sec" id="setup">
    <div className="sec-hd"><span className="sec-title">Setup &amp; Auth</span><Pill label={readiness.ready ? 'Ready' : 'Needs setup'} color={readiness.ready ? 'green' : 'yellow'} /></div>
    <div className="sec-body">
      <div className="auth-row"><span className="auth-k">Google Drive</span><Pill label={auth.authenticated ? 'Connected' : 'Disconnected'} color={auth.authenticated ? 'green' : 'red'} /><span className="auth-v">{auth.mode}</span></div>
      <div className="auth-row"><span className="auth-k">Credential path</span><span className="auth-v">{auth.credentialsPath || auth.tokenPath || 'not configured'}</span></div>
      <div className="auth-row"><span className="auth-k">Action required</span><span className="auth-v">{auth.actionRequired || 'none'}</span></div>
      {!auth.authenticated && <div className="btn-row" style={{ marginTop: 10 }}><button className="btn btn-primary" disabled={busy} onClick={onAuthAction}>{busy ? 'Checking…' : 'Connect Google Drive'}</button></div>}
      {!auth.authenticated && authAction?.message && <div className="settings-note">{authAction.message}</div>}
      {!auth.authenticated && authAction?.authUrl && <div className="inline-alert auth-action">
        <span className="detail-error-lbl">Google OAuth</span>
        <p className="detail-error-msg">Open Google consent, approve Drive + Calendar access, then paste the returned authorization code or full localhost redirect URL here.</p>
        <div className="btn-row"><button className="btn btn-primary" onClick={() => window.open(authAction.authUrl, '_blank')}>Open Google consent ↗</button><button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(authAction.authUrl!).catch(() => {})}>Copy URL</button></div>
        <div className="input-row auth-code-row"><span className="input-lbl">Auth code or URL</span><input className="cp-input" value={oauthCode} onChange={e => setOauthCode(e.target.value)} placeholder="Paste Google code or http://localhost/?code=…" /></div>
        <button className="btn btn-primary" disabled={!oauthCode.trim() || busy} onClick={() => { onOAuthComplete(oauthCode); setOauthCode(''); }}>Save Google token</button>
      </div>}
      {!auth.authenticated && authCommand && <div className="inline-alert auth-action">
        <span className="detail-error-lbl">Fallback command</span>
        <p className="detail-error-msg">If browser OAuth cannot run with the configured client, use this deterministic fallback:</p>
        <code className="auth-command">{authCommand}</code>
        <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(authCommand).catch(() => {})}>Copy command</button>
      </div>}
      <div className="sec-divider" />
      <div style={{ marginBottom: 6, fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--subtle)' }}>Readiness</div>
      {readiness.checks.map(c => <div key={c.name} className="check-row"><span className={c.ok ? 'check-ok' : 'check-fail'}>{c.ok ? '✓' : '✗'}</span><span className="check-lbl">{c.name}</span></div>)}
      <span style={{ display: 'none' }}>{driveState}</span>
    </div>
  </div>;
}

function DetectionSection({ detection, customers, localReadyJobs, busy, onImport }: { detection: ControlPlaneDetection; customers: ControlPlaneCustomers; localReadyJobs: UiJob[]; busy: boolean; onImport: (sourceId: string, selection: { customerName?: string; eventId?: string; deleteSourceFiles: boolean }) => void }) {
  const [name, setName] = useState('');
  const [deleteSourceFiles, setDeleteSourceFiles] = useState<boolean | null>(null);
  const source = detection.sources[0];
  const presentation = detectionPresentation(detection);
  const hasProblem = detection.status === 'unsupported' || detection.status === 'error';
  return <div className="sec" id="media-detection">
    <div className="sec-hd"><span className="sec-title">Media Detection</span><Pill label={presentation.label} color={presentation.color} /></div>
    <div className="sec-body">
      {localReadyJobs.length > 0 && <div className="lr-callout"><div className="lr-callout-hd"><Dot color="green" />{localReadyJobs.length === 1 ? '1 job locally safe' : `${localReadyJobs.length} jobs locally safe`}</div><div className="scroll-box scroll-box-compact local-ready-list">{localReadyJobs.map(j => <div key={j.id} className="lr-callout-body"><strong>{j.customerName}</strong> — safe to remove media. Start next customer.<div className="lr-job">{j.id}</div></div>)}</div></div>}
      <div className="detection-status-row" style={{ marginBottom: 14 }}><Dot color={presentation.color} /><div><div className="toggle-label">{presentation.title}</div><div className="toggle-sub">Use the Media Detection button in the sidebar to turn watching on or off. {presentation.subtitle}</div></div></div>
      {hasProblem && <div className={detection.status === 'error' ? 'detail-error inline-alert' : 'wipe-warn'}>{detection.status === 'error' ? <><span className="detail-error-lbl">Detection error</span><p className="detail-error-msg">{detection.lastError || detection.issues[0] || 'Could not start media detection.'}</p></> : detection.unsupportedReason || detection.issues[0] || 'Media detection is not supported on this machine.'}</div>}
      {detection.enabled && detection.sources.length > 0 && <div className="scroll-box source-list">{detection.sources.map(candidate => <div key={candidate.id} className="source-card"><span className="source-path">{candidate.rootPath}</span><span className="source-meta">{candidate.label}<span className="sep">·</span>{candidate.videos.length} files<span className="sep">·</span>{(candidate.videos.reduce((sum, v) => sum + v.size, 0) / 1024 / 1024 / 1024).toFixed(1)} GB</span></div>)}</div>}
      {detection.enabled && detection.sources.length > 1 && <div className="wipe-warn">Multiple media sources detected. Choose one source before importing; the backend will not auto-process multiple sources.</div>}
      {detection.enabled && source && <div className="customer-prompt"><div className="customer-prompt-hd">Who do these files belong to?</div><div className="customer-prompt-sub">Choose from today's calendar events. This creates the local customer folder, copies videos into VIDEOS, extracts JPGs into FOTOS, then queues upload.</div><div className="delete-decision"><div className="customer-prompt-hd">Delete files from SD/GoPro after local verification?</div><div className="customer-prompt-sub">The UI records this decision before import. If you choose Yes, the backend deletes only source video files that were copied locally and verified by name/size; if verification fails, deletion is blocked.</div><div className="delete-choice-row"><button type="button" className={`delete-choice ${deleteSourceFiles === true ? 'delete-choice-active' : ''}`} aria-pressed={deleteSourceFiles === true} onClick={() => setDeleteSourceFiles(true)}>Yes, after local verification</button><button type="button" className={`delete-choice ${deleteSourceFiles === false ? 'delete-choice-active' : ''}`} aria-pressed={deleteSourceFiles === false} onClick={() => setDeleteSourceFiles(false)}>No, keep source files</button></div></div>{customers.issues.length > 0 && <div className="err-row">Calendar unavailable: {customers.issues[0]}</div>}{customers.choices.length > 0 && <div className="scroll-box customer-choice-list">{customers.choices.map(choice => <button key={choice.id} type="button" className="customer-choice" disabled={busy || detection.sources.length > 1 || deleteSourceFiles === null} onClick={() => onImport(source.id, { eventId: choice.id, deleteSourceFiles })}><strong>{choice.customerName}</strong><span>{[choice.start, choice.summary].filter(Boolean).join(' — ')}</span></button>)}</div>}<div className="input-row"><span className="input-lbl">Manual customer</span><input className="cp-input" placeholder="Only if not on calendar…" value={name} onChange={e => setName(e.target.value)} /></div><div className="btn-row"><button className="btn btn-primary" disabled={!name.trim() || busy || detection.sources.length > 1 || deleteSourceFiles === null} onClick={() => { onImport(source.id, { customerName: name.trim(), deleteSourceFiles }); setName(''); }}>Import manually →</button></div>{deleteSourceFiles === null && <div className="settings-note">Choose yes or no before importing. The import buttons stay disabled until this safety decision is explicit.</div>}</div>}
      {detection.enabled && !source && !hasProblem && <div className="empty" style={{ padding: '12px 0' }}>No media source detected. Insert SD card or connect GoPro.</div>}
    </div>
  </div>;
}

function QueueSection({ uploadingJob, queuedJobs }: { uploadingJob?: UiJob; queuedJobs: UiJob[] }) {
  const total = queuedJobs.length + (uploadingJob ? 1 : 0);
  return <div className="sec" id="queue"><div className="sec-hd"><span className="sec-title">Background Upload Queue</span>{total > 0 ? <Pill label={`${total} job${total > 1 ? 's' : ''} · serial`} color="blue" showDot={false} /> : <Pill label="Idle" color="muted" showDot={false} />}</div><div className="sec-body">
    <div className="scroll-box queue-list">
    {!uploadingJob && total === 0 && <div className="empty">No jobs queued. Uploads run one at a time.</div>}
    {uploadingJob && <div className="queue-active"><div className="queue-active-hd"><span className="job-id">{uploadingJob.id}</span><span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{uploadingJob.customerName}</span><span className="job-files">{uploadingJob.fileCount} files</span></div><ProgressBar pct={uploadingJob.progressPct ?? 50} /><div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontSize: 11, color: 'var(--accent)' }}>Uploading to Google Drive…</span><span style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{uploadingJob.progressPct ?? 50}%</span></div></div>}
    {queuedJobs.map(job => <div key={job.id} className="queue-row"><span className="job-id">{job.id}</span><span className="job-customer">{job.customerName}</span><span className="job-files">{job.fileCount} files</span><Pill label="Queued for background upload" color="muted" showDot={false} /></div>)}
    </div>
    {total > 0 && <div style={{ fontSize: 11, color: 'var(--subtle)', marginTop: 8 }}>Uploads run one at a time. Local processing continues in parallel.</div>}
  </div></div>;
}

function HistorySection({ jobs, onRetry, onCtxMenu, onDblClick }: { jobs: UiJob[]; onRetry: (id: string) => void; onCtxMenu: (x: number, y: number, job: UiJob) => void; onDblClick: (id: string) => void }) {
  return <div className="sec" id="job-history"><div className="sec-hd"><span className="sec-title">Job History</span><span className="sec-hint">right-click for details · double-click failed to retry</span></div><div className="sec-body">
    {jobs.length === 0 ? <div className="empty">No jobs recorded yet.</div> : <div className="scroll-box table-scroll"><table className="cp-table"><thead><tr><th>Job ID</th><th>Customer</th><th style={{ textAlign: 'right' }}>Files</th><th>Status</th><th>Created</th><th></th></tr></thead><tbody>{jobs.map(job => {
      const cfg = STATUS_CFG[job.status] || { label: job.status, short: job.status, color: 'muted' as StatusColor };
      const isFailed = job.status === 'failed_needs_review';
      return <tr key={job.id} style={{ cursor: 'pointer' }} onContextMenu={e => { e.preventDefault(); onCtxMenu(e.clientX, e.clientY, job); }} onDoubleClick={() => isFailed && onDblClick(job.id)} title={isFailed ? 'Double-click to retry · right-click for details' : 'Right-click for details'}><td><span className="job-id">{job.id}</span></td><td style={{ fontSize: 13 }}>{job.customerName}</td><td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{job.fileCount > 0 ? job.fileCount : '—'}</td><td><Pill label={cfg.short} color={cfg.color} showDot={false} /></td><td className="mono txt-muted" style={{ fontSize: 11 }}>{fmtDate(job.createdAt)}</td><td style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{job.driveUrl && <button className="btn btn-ghost btn-sm" onClick={() => window.open(job.driveUrl!, '_blank')}>Drive ↗</button>}{isFailed && <button className="btn btn-ghost btn-sm" onClick={() => onRetry(job.id)}>Retry</button>}</td></tr>;
    })}</tbody></table></div>}
  </div></div>;
}

function WipeSection({ localReadyJobs, onVerify }: { localReadyJobs: UiJob[]; onVerify: (jobId: string) => void }) {
  return <div className="sec" id="wipe-eligibility"><div className="sec-hd"><span className="sec-title">Wipe Eligibility</span>{localReadyJobs.length > 0 ? <Pill label={`${localReadyJobs.length} eligible for verification`} color="yellow" showDot={false} /> : <Pill label="None eligible" color="muted" showDot={false} />}</div><div className="sec-body">
    <div className="wipe-warn">⚠&nbsp;&nbsp;Destructive wipe is not performed by this UI. This panel only asks the deterministic backend to verify whether local files are safe.</div>
    {localReadyJobs.length === 0 ? <div className="empty" style={{ paddingTop: 4 }}>No jobs ready for wipe verification.</div> : <div className="scroll-box wipe-list">{localReadyJobs.map(job => <div key={job.id} className="wipe-row"><span className="job-id">{job.id}</span><span style={{ flex: 1, fontSize: 13 }}>{job.customerName}</span><span className="job-files">{job.fileCount} files</span>{job.wipe && <span className={job.wipe.eligible ? 'verify-ok' : 'txt-red'}>{job.wipe.eligible ? '✓ verified' : `✗ ${job.wipe.reasons[0] || 'not eligible'}`}</span>}<Pill label="Local safe" color="yellow" showDot={false} /><button className="btn btn-danger btn-sm" onClick={() => onVerify(job.id)}>Verify local files</button></div>)}</div>}
  </div></div>;
}

function SettingsSection({ config, runtime, onSave }: { config: ControlPlaneConfig; runtime: ControlPlaneRuntime; onSave: (cfg: ControlPlaneConfig) => Promise<ControlPlaneConfig> }) {
  const [local, setLocal] = useState<ControlPlaneConfig>(cloneConfig(config));
  const [saveError, setSaveError] = useState<string | null>(null);
  const dirty = useMemo(() => isConfigDirty(config, local), [config, local]);

  useEffect(() => {
    setLocal(current => syncConfigDraft(config, current, isConfigDirty(config, current)));
  }, [config]);

  const upd = (k: keyof ControlPlaneConfig) => (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSaveError(null);
    setLocal(p => k === 'localImportRoot' ? applyLocalImportRootChange(p, value) : { ...p, [k]: value });
  };
  const updAuth = (k: keyof ControlPlaneConfig['googleAuth']) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setSaveError(null);
    setLocal(p => ({ ...p, googleAuth: { ...p.googleAuth, [k]: e.target.value } }));
  };
  const updWatcherText = (k: keyof ControlPlaneConfig['watcher']) => (e: ChangeEvent<HTMLInputElement>) => {
    setSaveError(null);
    setLocal(p => ({ ...p, watcher: { ...p.watcher, [k]: k === 'mountRoots' ? e.target.value.split(',').map(v => v.trim()).filter(Boolean) : Number(e.target.value) } }));
  };
  const updCalendar = (k: keyof ControlPlaneConfig['calendar']) => (e: ChangeEvent<HTMLInputElement>) => {
    setSaveError(null);
    setLocal(p => ({ ...p, calendar: { ...p.calendar, [k]: e.target.value } }));
  };
  const updUploadLog = (k: keyof ControlPlaneConfig['uploadLog']) => (e: ChangeEvent<HTMLInputElement>) => {
    setSaveError(null);
    setLocal(p => ({ ...p, uploadLog: { ...p.uploadLog, [k]: e.target.value } }));
  };
  const resetDraft = () => {
    setSaveError(null);
    setLocal(cloneConfig(config));
  };
  const saveDraft = async () => {
    try {
      setSaveError(null);
      const saved = await onSave(local);
      setLocal(cloneConfig(saved));
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  return <div className="sec" id="settings"><div className="sec-hd"><span className="sec-title">Settings &amp; Configuration</span></div><div className="sec-body">
    <div className="input-row"><span className="input-lbl">Local import root</span><input className="cp-input" value={local.localImportRoot} onChange={upd('localImportRoot')} /></div>
    <div className="input-row"><span className="input-lbl">Drive root folder</span><input className="cp-input" value={local.driveRootFolder} onChange={upd('driveRootFolder')} /></div>
    <div className="input-row"><span className="input-lbl">Timezone</span><input className="cp-input" value={local.timezone} onChange={upd('timezone')} /></div>
    <div className="input-row"><span className="input-lbl">FFmpeg path</span><input className="cp-input" value={local.ffmpegPath} onChange={upd('ffmpegPath')} /></div>
    <div className="input-row"><span className="input-lbl">State file</span><input className="cp-input" value={local.statePath} onChange={upd('statePath')} /></div>
    <div className="sec-divider" /><div className="settings-subhead">Google</div>
    <div className="input-row"><span className="input-lbl">Auth mode</span><select className="cp-input" value={local.googleAuth.mode} onChange={updAuth('mode')}><option value="oauth">OAuth user account</option><option value="service_account">Service account</option></select></div>
    <div className="input-row"><span className="input-lbl">Auth profile</span><input className="cp-input" value={local.googleAuth.profile} onChange={updAuth('profile')} /></div>
    {local.googleAuth.mode === 'oauth' ? <>
      <div className="input-row"><span className="input-lbl">OAuth client JSON</span><input className="cp-input" value={local.googleAuth.clientCredentialsPath ?? ''} onChange={updAuth('clientCredentialsPath')} /></div>
      <div className="input-row"><span className="input-lbl">OAuth token file</span><input className="cp-input" value={local.googleAuth.tokenPath ?? ''} onChange={updAuth('tokenPath')} /></div>
    </> : <>
      <div className="input-row"><span className="input-lbl">Service JSON</span><input className="cp-input" value={local.googleAuth.credentialsPath ?? ''} onChange={updAuth('credentialsPath')} /></div>
      <div className="input-row"><span className="input-lbl">Subject email</span><input className="cp-input" value={local.googleAuth.subjectEmail ?? ''} onChange={updAuth('subjectEmail')} /></div>
    </>}
    <div className="sec-divider" /><div className="settings-subhead">Calendar, watcher, and logs</div>
    <div className="input-row"><span className="input-lbl">Calendar ID</span><input className="cp-input" value={local.calendar.calendarId} onChange={updCalendar('calendarId')} /></div>
    <div className="input-row"><span className="input-lbl">Mount roots</span><input className="cp-input" value={local.watcher.mountRoots.join(', ')} onChange={updWatcherText('mountRoots')} /></div>
    <div className="input-row"><span className="input-lbl">Debounce ms</span><input className="cp-input" type="number" value={local.watcher.debounceMs} onChange={updWatcherText('debounceMs')} /></div>
    <div className="input-row"><span className="input-lbl">Stability ms</span><input className="cp-input" type="number" value={local.watcher.stabilityMs} onChange={updWatcherText('stabilityMs')} /></div>
    <div className="input-row"><span className="input-lbl">Poll ms</span><input className="cp-input" type="number" value={local.watcher.pollIntervalMs} onChange={updWatcherText('pollIntervalMs')} /></div>
    <div className="input-row"><span className="input-lbl">Upload log path</span><input className="cp-input" value={local.uploadLog.localPath} onChange={updUploadLog('localPath')} /></div>
    <div className="input-row"><span className="input-lbl">Drive log filename</span><input className="cp-input" value={local.uploadLog.driveFileName} onChange={updUploadLog('driveFileName')} /></div>
    <div className="btn-row"><button className="btn btn-primary" onClick={() => void saveDraft()}>Save configuration</button><button className="btn btn-ghost" onClick={resetDraft}>Reset</button></div>
    {dirty && <div className="settings-note">Unsaved changes stay in this form while the rest of the control plane keeps refreshing every 3 seconds.</div>}
    {saveError && <div className="detail-error inline-alert"><span className="detail-error-lbl">Could not save settings</span><p className="detail-error-msg">{saveError}</p></div>}
    <div className="settings-note">Saved settings are written to the backend config file. Runtime services that already opened paths or watchers may need the app restarted before those path changes affect active jobs.</div>
    <div className="sec-divider" /><div style={{ marginBottom: 8, fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--subtle)' }}>System</div>
    <div className="sys-row"><span className="sys-k">API origin</span><span className="sys-v">{CONTROL_PLANE_API_ORIGIN}</span></div>
    <div className="sys-row"><span className="sys-k">Runtime</span><span className="sys-v">v{runtime.version}</span></div>
    <div className="sys-row"><span className="sys-k">Platform</span><span className="sys-v">{runtime.platform === 'darwin' ? 'macOS' : runtime.platform}</span></div>
    <div className="sys-row"><span className="sys-k">Runtime status</span><Pill label={runtime.status} color={runtime.status === 'healthy' ? 'green' : 'yellow'} /></div>
    <div className="sys-row"><span className="sys-k">Uptime</span><span className="sys-v">{formatUptime(runtime.uptime)}</span></div>
    <div className="sys-row"><span className="sys-k">Detection</span><span className="sys-v">{runtime.detectionCapable ? 'Capable' : 'Not available'}</span></div>
  </div></div>;
}

function Sidebar({ auth, detection, jobs, runtime, busy, onDetectionToggle }: { auth: ControlPlaneAuth; detection: ControlPlaneDetection; jobs: UiJob[]; runtime: ControlPlaneRuntime; busy: boolean; onDetectionToggle: (enabled: boolean) => void }) {
  const uploadingJob = jobs.find(j => j.status === 'uploading');
  const queuedJobs = jobs.filter(j => j.status === 'queued');
  const localReadyJobs = jobs.filter(j => isLocallySafeStatus(j.status));
  const failedCount = jobs.filter(j => j.status === 'failed_needs_review').length;
  const queueCount = queuedJobs.length + (uploadingJob ? 1 : 0);
  const detectionUi = detectionPresentation(detection);
  const detectionBusy = busy || detection.status === 'starting' || detection.status === 'stopping';
  return <aside className="cp-sb"><div className="cp-sb-group"><div className="cp-sb-lbl">Navigation</div>
    <a href="#setup" className="cp-nav"><span className="cp-nav-dot"><Dot color={auth.authenticated ? 'green' : 'yellow'} /></span><span className="cp-nav-text">Setup &amp; Auth</span><Badge color={auth.authenticated ? 'green' : 'yellow'}>{auth.authenticated ? '●' : '!'}</Badge></a>
    <button type="button" className="cp-nav cp-nav-button" role="switch" aria-checked={detectionUi.active} aria-label={`${detectionUi.active ? 'Turn off' : 'Turn on'} media detection`} disabled={detectionBusy} onClick={() => onDetectionToggle(!detectionUi.active)}><span className="cp-nav-dot"><Dot color={detectionUi.color} /></span><span className="cp-nav-text">Media Detection</span><Badge color={detectionUi.color}>{detectionBusy ? 'Working' : detectionUi.active ? 'On' : 'Off'}</Badge></button>
    <a href="#queue" className="cp-nav"><span className="cp-nav-dot"><Dot color={queueCount > 0 ? 'blue' : 'muted'} /></span><span className="cp-nav-text">Upload Queue</span>{queueCount > 0 && <Badge color="blue">{queueCount}</Badge>}</a>
    <a href="#job-history" className="cp-nav"><span className="cp-nav-dot"><Dot color={failedCount > 0 ? 'red' : 'muted'} /></span><span className="cp-nav-text">Job History</span><Badge color={failedCount > 0 ? 'red' : 'muted'}>{jobs.length}</Badge></a>
    <a href="#wipe-eligibility" className="cp-nav"><span className="cp-nav-dot"><Dot color={localReadyJobs.length > 0 ? 'yellow' : 'muted'} /></span><span className="cp-nav-text">Wipe Eligibility</span>{localReadyJobs.length > 0 && <Badge color="yellow">{localReadyJobs.length}</Badge>}</a>
    <a href="#settings" className="cp-nav"><span className="cp-nav-dot"><Dot color="muted" /></span><span className="cp-nav-text">Settings</span></a>
  </div><div className="cp-sb-group"><div className="cp-sb-lbl">Runtime</div><div className="cp-sys-row"><span className="cp-sys-k">Status</span><Pill label={runtime.status} color={runtime.status === 'healthy' ? 'green' : 'yellow'} /></div><div className="cp-sys-row"><span className="cp-sys-k">Uptime</span><span className="cp-sys-v">{formatUptime(runtime.uptime)}</span></div><div className="cp-sys-row"><span className="cp-sys-k">Jobs today</span><span className="cp-sys-v">{jobs.length}</span></div>{failedCount > 0 && <div className="cp-sys-row"><span className="cp-sys-k">Failed</span><span className="cp-sys-v txt-red">{failedCount}</span></div>}</div><div className="cp-sb-foot">FLY Video · v{runtime.version} · {CONTROL_PLANE_API_ORIGIN.replace('http://', '')}</div></aside>;
}

function Header({ auth, detection, runtime }: { auth: ControlPlaneAuth; detection: ControlPlaneDetection; runtime: ControlPlaneRuntime }) {
  return <header className="cp-hd"><div className="cp-hd-logo"><span className="cp-hd-fly">FLY</span><span className="cp-hd-name">Video Control Plane</span></div><div className="cp-hd-sep" /><span className="cp-hd-env">{CONTROL_PLANE_API_ORIGIN.replace('http://', '')}</span><div className="cp-hd-right"><div className="cp-hd-stat"><Dot color={auth.authenticated ? 'green' : 'red'} />Drive</div><div className="cp-hd-stat"><Dot color={detectionPresentation(detection).color} />Detection · {detectionPresentation(detection).label}</div><div className="cp-hd-stat"><Dot color={runtime.status === 'healthy' ? 'green' : 'yellow'} />Runtime<span className="cp-hd-ver">v{runtime.version}</span></div></div></header>;
}

export function App() {
  const [snapshot, setSnapshot] = useState({ auth: EMPTY_AUTH, config: EMPTY_CONFIG, runtime: EMPTY_RUNTIME, detection: EMPTY_DETECTION, readiness: EMPTY_READINESS, customers: EMPTY_CUSTOMERS, jobs: [] as ControlPlaneJob[], queue: [] as ControlPlaneJob[] });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [authAction, setAuthAction] = useState<ControlPlaneAuthAction | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; job: UiJob } | null>(null);
  const [detailJob, setDetailJob] = useState<UiJob | null>(null);
  const [wipeByJob, setWipeByJob] = useState<Record<string, WipeEligibility>>({});

  const refresh = useCallback(async () => {
    try {
      const next = await loadSnapshot();
      setSnapshot(next);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, 3000);
    return () => window.clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { setCtxMenu(null); setDetailJob(null); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);

  const jobs = useMemo(() => snapshot.jobs.map(toUiJob).map(job => ({ ...job, wipe: wipeByJob[job.id] })), [snapshot.jobs, wipeByJob]);
  const localReadyJobs = jobs.filter(j => isLocallySafeStatus(j.status));
  const uploadingJob = jobs.find(j => j.status === 'uploading');
  const queuedJobs = jobs.filter(j => j.status === 'queued');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      await refresh();
      setError(null);
    }
    catch (cause) {
      const nextError = cause instanceof Error ? cause.message : String(cause);
      setError(nextError);
      throw cause instanceof Error ? cause : new Error(nextError);
    }
    finally { setBusy(false); }
  }

  const handleRetry = useCallback((jobId: string) => run(() => retryJob(jobId)), [refresh]);
  const handleDetectionToggle = useCallback((enabled: boolean) => run(() => setDetection(enabled)), [refresh]);
  const handleImport = useCallback((sourceId: string, selection: { customerName?: string; eventId?: string; deleteSourceFiles: boolean }) => run(() => importSource(sourceId, selection)), [refresh]);
  const handleConfigSave = useCallback(async (cfg: ControlPlaneConfig) => {
    setBusy(true);
    try {
      await saveConfig(cfg);
      const next = await loadSnapshot();
      setSnapshot(next);
      setError(null);
      return next.config;
    } catch (cause) {
      const nextError = cause instanceof Error ? cause.message : String(cause);
      setError(nextError);
      throw cause instanceof Error ? cause : new Error(nextError);
    } finally {
      setBusy(false);
    }
  }, []);
  const handleAuthAction = useCallback(() => run(async () => { setAuthAction(await requestAuthAction()); }), [refresh]);
  const handleOAuthComplete = useCallback((code: string) => run(async () => { await completeOAuth(code); setAuthAction(null); }), [refresh]);
  const handleVerifyWipe = useCallback((jobId: string) => run(async () => {
    const wipe = await verifyWipeEligibility(jobId);
    setWipeByJob(prev => ({ ...prev, [jobId]: wipe }));
  }), [refresh]);

  return <div className="cp">
    <Header auth={snapshot.auth} detection={snapshot.detection} runtime={snapshot.runtime} />
    <div className="cp-body"><Sidebar auth={snapshot.auth} detection={snapshot.detection} jobs={jobs} runtime={snapshot.runtime} busy={busy} onDetectionToggle={handleDetectionToggle} /><main className="cp-main">
      {error && <div className="detail-error"><span className="detail-error-lbl">Control plane error</span><p className="detail-error-msg">{error}</p><div className="detail-footer"><button className="btn btn-primary" onClick={refresh}>Retry</button></div></div>}
      {busy && <div className="queue-active"><div className="queue-active-hd"><Dot color="blue" /><span style={{ fontSize: 13, fontWeight: 500 }}>Working…</span></div><ProgressBar pct={35} /></div>}
      <SetupSection auth={snapshot.auth} readiness={snapshot.readiness} authAction={authAction} busy={busy} onAuthAction={handleAuthAction} onOAuthComplete={handleOAuthComplete} />
      <DetectionSection detection={snapshot.detection} customers={snapshot.customers} localReadyJobs={localReadyJobs} busy={busy} onImport={handleImport} />
      <QueueSection uploadingJob={uploadingJob} queuedJobs={queuedJobs} />
      <HistorySection jobs={jobs} onRetry={handleRetry} onCtxMenu={(x, y, job) => { setDetailJob(null); setCtxMenu({ x, y, job }); }} onDblClick={handleRetry} />
      <WipeSection localReadyJobs={localReadyJobs} onVerify={handleVerifyWipe} />
      <SettingsSection config={snapshot.config} runtime={snapshot.runtime} onSave={handleConfigSave} />
    </main></div>
    {ctxMenu && <ContextMenu x={ctxMenu.x} y={ctxMenu.y} job={ctxMenu.job} onDetails={setDetailJob} onRetry={handleRetry} onClose={() => setCtxMenu(null)} />}
    {detailJob && <DetailDrawer job={detailJob} onClose={() => setDetailJob(null)} onRetry={handleRetry} />}
  </div>;
}
