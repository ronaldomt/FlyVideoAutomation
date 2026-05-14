import type { AppConfig } from '../config/config.js';
import { DRIVE_FOLDER_MIME, type DriveClient, type DriveFile } from './drive-client.js';
import { GOOGLE_OAUTH_SCOPES, OAuthLoginRequiredError, readOAuthClientSecrets, readOAuthToken } from './oauth.js';

export class UnknownGoogleAuthModeError extends Error {
  constructor(mode: string) {
    super(`Unknown Google auth mode: ${mode}. Use oauth or service_account.`);
    this.name = 'UnknownGoogleAuthModeError';
  }
}

export async function createGoogleApiAuth(config: AppConfig): Promise<any> {
  if (config.googleAuth.mode === 'service_account') {
    const { GoogleAuth } = await import('google-auth-library');
    return new GoogleAuth({
      keyFile: config.googleAuth.credentialsPath,
      scopes: [...GOOGLE_OAUTH_SCOPES]
    });
  }

  if (config.googleAuth.mode === 'oauth') {
    if (!config.googleAuth.clientCredentialsPath || !config.googleAuth.tokenPath) throw new OAuthLoginRequiredError(config.googleAuth.tokenPath);
    const [{ OAuth2Client }, token, secrets] = await Promise.all([
      import('google-auth-library'),
      readOAuthToken(config.googleAuth.tokenPath),
      readOAuthClientSecrets(config.googleAuth.clientCredentialsPath)
    ]);
    const client = new OAuth2Client(secrets.clientId, secrets.clientSecret, secrets.redirectUri);
    client.setCredentials(token as any);
    return client;
  }

  throw new UnknownGoogleAuthModeError((config.googleAuth as any).mode);
}

export async function createGoogleDriveClient(config: AppConfig): Promise<DriveClient> {
  const { google } = await import('googleapis');
  const auth = await createGoogleApiAuth(config);
  const drive = google.drive({ version: 'v3', auth });
  return {
    async listFiles(query: string, fields = 'files(id,name,mimeType,webViewLink,permissions)') {
      const response = await drive.files.list({ q: query, fields, supportsAllDrives: true, includeItemsFromAllDrives: true });
      return (response.data.files ?? []) as DriveFile[];
    },
    async createFolder(name: string, parentId: string) {
      const response = await drive.files.create({
        requestBody: { name, mimeType: DRIVE_FOLDER_MIME, parents: [parentId] },
        fields: 'id,name,mimeType,webViewLink',
        supportsAllDrives: true
      });
      return response.data as DriveFile;
    },
    async uploadFile(name: string, parentId: string, body, mimeType = 'application/octet-stream') {
      const response = await drive.files.create({
        requestBody: { name, parents: [parentId] },
        media: { mimeType, body },
        fields: 'id,name,mimeType,webViewLink',
        supportsAllDrives: true
      });
      return response.data as DriveFile;
    },
    async updateFile(fileId: string, body, mimeType = 'application/octet-stream') {
      const response = await drive.files.update({
        fileId,
        media: { mimeType, body },
        fields: 'id,name,mimeType,webViewLink',
        supportsAllDrives: true
      });
      return response.data as DriveFile;
    },
    async createAnyoneReaderPermission(fileId: string) {
      await drive.permissions.create({
        fileId,
        requestBody: { type: 'anyone', role: 'reader' },
        supportsAllDrives: true,
        fields: 'id'
      });
    },
    async getFile(fileId: string, fields = 'id,name,webViewLink,permissions') {
      const response = await drive.files.get({ fileId, fields, supportsAllDrives: true });
      return response.data as DriveFile;
    }
  };
}
