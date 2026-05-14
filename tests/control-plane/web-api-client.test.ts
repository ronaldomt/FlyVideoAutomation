import { afterEach, describe, expect, it, vi } from 'vitest';

const responses: Record<string, unknown> = {
  '/api/readiness': { config: { localImportRoot: '/tmp/fly', driveRootFolderId: 'rootFolderId12345', timezone: 'UTC' }, ffmpeg: true, statePath: '/tmp/fly/.state.json' },
  '/api/runtime': { runtime: { status: 'healthy', startedAt: new Date().toISOString() } },
  '/api/detection': { detection: { settings: { enabled: false }, capability: { supported: true, platform: 'darwin' }, lifecycle: { status: 'disabled' }, sources: { sources: [], issues: [] } } },
  '/api/jobs': { jobs: [] },
  '/api/queue': { jobs: [] },
  '/api/auth': { auth: { mode: 'oauth', authenticated: true, actionRequired: 'none', tokenPath: '/tmp/token.json' } },
  '/api/config': { config: { localImportRoot: '/tmp/fly', driveRootFolder: 'rootFolderId12345', driveRootFolderId: 'rootFolderId12345', timezone: 'UTC', googleAuthMode: 'oauth', googleAuth: { mode: 'oauth', profile: 'dropzone', clientCredentialsPath: '/tmp/client.json', tokenPath: '/tmp/token.json' }, ffmpegPath: 'ffmpeg', statePath: '/tmp/fly/.state.json', watcher: { mountRoots: ['/Volumes'], debounceMs: 1500, stabilityMs: 2000, pollIntervalMs: 250 }, calendar: { calendarId: 'primary' }, uploadLog: { localPath: '/tmp/fly/uploads.csv', driveFileName: 'uploads.csv' } } },
  '/api/customers': { customers: { choices: [{ id: 'event-1', customerName: 'Jane Doe', summary: 'Jane Doe tandem', start: '09:00' }], issues: [], date: '2026-05-13' } }
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('control-plane web API client', () => {
  it('loads customers as part of the startup snapshot', async () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
      const path = new URL(String(url)).pathname;
      if (!(path in responses)) return new Response('not found', { status: 404 });
      return Response.json(responses[path]);
    }));

    const { loadSnapshot } = await import('../../apps/control-plane-web/src/lib/api-client.js');
    const snapshot = await loadSnapshot();

    expect(snapshot.customers.choices).toHaveLength(1);
    expect(snapshot.customers.choices[0].customerName).toBe('Jane Doe');
  });

  it('gets the backend-provided Google auth action instead of hardcoding an alert', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(new URL(String(url)).pathname).toBe('/api/auth');
      expect(init?.method).toBe('POST');
      return Response.json({ action: 'open_oauth_url', authUrl: 'https://accounts.google.com/o/oauth2/v2/auth' });
    }));

    const { requestAuthAction } = await import('../../apps/control-plane-web/src/lib/api-client.js');
    await expect(requestAuthAction()).resolves.toEqual({ action: 'open_oauth_url', authUrl: 'https://accounts.google.com/o/oauth2/v2/auth' });
  });

  it('persists all operator-editable configuration fields through the backend route', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
      const requestUrl = new URL(String(url));
      expect(requestUrl.pathname).toBe('/api/config');
      expect(init?.method).toBe('POST');
      expect(requestUrl.searchParams.get('googleAuth.mode')).toBe('oauth');
      expect(requestUrl.searchParams.get('googleAuth.clientCredentialsPath')).toBe('/tmp/client.json');
      expect(requestUrl.searchParams.get('calendar.calendarId')).toBe('jump-calendar');
      expect(requestUrl.searchParams.get('watcher.mountRoots')).toBe('/Volumes,/tmp/media');
      expect(requestUrl.searchParams.get('uploadLog.driveFileName')).toBe('uploads.csv');
      return Response.json({ ok: true });
    }));

    const { saveConfig } = await import('../../apps/control-plane-web/src/lib/api-client.js');
    await saveConfig({
      localImportRoot: '/tmp/fly',
      driveRootFolder: 'rootFolderId12345',
      driveRootFolderId: 'rootFolderId12345',
      timezone: 'UTC',
      googleAuthMode: 'oauth',
      googleAuth: { mode: 'oauth', profile: 'dropzone', clientCredentialsPath: '/tmp/client.json', tokenPath: '/tmp/token.json' },
      ffmpegPath: 'ffmpeg',
      statePath: '/tmp/fly/.state.json',
      watcher: { mountRoots: ['/Volumes', '/tmp/media'], debounceMs: 1500, stabilityMs: 2000, pollIntervalMs: 250 },
      calendar: { calendarId: 'jump-calendar' },
      uploadLog: { localPath: '/tmp/fly/uploads.csv', driveFileName: 'uploads.csv' }
    });
  });

  it('includes the explicit source deletion decision when importing media', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL, init?: RequestInit) => {
      const requestUrl = new URL(String(url));
      expect(requestUrl.pathname).toBe('/api/import');
      expect(init?.method).toBe('POST');
      expect(requestUrl.searchParams.get('sourceId')).toBe('card');
      expect(requestUrl.searchParams.get('eventId')).toBe('event-1');
      expect(requestUrl.searchParams.get('deleteSourceFiles')).toBe('false');
      return Response.json({ ok: true });
    }));

    const { importSource } = await import('../../apps/control-plane-web/src/lib/api-client.js');
    await importSource('card', { eventId: 'event-1', deleteSourceFiles: false });
  });
});
