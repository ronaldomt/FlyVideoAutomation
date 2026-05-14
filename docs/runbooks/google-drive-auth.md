# Google Drive auth runbook

Use **OAuth mode** for local/personal My Drive uploads. Service-account mode remains available for future Shared Drive/business deployment, but it is not the right default for a personal My Drive folder because service accounts can fail with storage-quota limits.

Google's local OAuth quickstart requires a local machine with browser access. Do not run the first login flow from a remote-only terminal.

## OAuth setup: personal/local My Drive

1. In Google Cloud, enable the Google Drive API and Google Calendar API.
2. Create an OAuth client with application type **Desktop app**.
3. Download the client JSON outside the repo, for example:

```text
/Users/ronaldosmacbookpro/.config/fly-video/google-oauth-client.json
```

4. Configure `config.json`:

```json
{
  "googleAuth": {
    "mode": "oauth",
    "profile": "fly-video-automation",
    "clientCredentialsPath": "/Users/ronaldosmacbookpro/.config/fly-video/google-oauth-client.json",
    "tokenPath": "/Users/ronaldosmacbookpro/.config/fly-video/fly-video-automation-oauth-token.json"
  }
}
```

5. Run:

```bash
npm run start -- auth google
npm run doctor
```

The auth command prints a browser consent URL and asks you to paste the authorization code. If the browser redirects to a localhost URL that cannot load, copy the `code` query parameter from the address bar. The token is written to `tokenPath` and must not be committed.

The OAuth consent must include both Drive write/share access and Calendar event read access. If you authenticated before Calendar support existed, run `npm run start -- auth google` again so the token receives the Calendar scope.

## Retry after OAuth login

After login, retry the preserved failed job:

```bash
npm run start -- retry
```

Expected result: retry uses the local job folder and uploads as the logged-in Google user. The job still completes only after upload and public-link sharing are verified.

## Service-account mode: Shared Drive/business option

Use service-account mode only when the Drive target supports it, typically a Shared Drive where the service account is a member:

```json
{
  "googleAuth": {
    "mode": "service_account",
    "profile": "shared-drive",
    "credentialsPath": "/Users/operator/.config/fly-video/google-service-account.json"
  }
}
```

Do not commit service-account JSON files.
