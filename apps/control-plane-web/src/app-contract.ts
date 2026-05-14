import { CONTROL_PLANE_ORIGIN } from '../../../src/control-plane/runtime/control-plane-contract.js';

export const CONTROL_PLANE_API_ORIGIN = CONTROL_PLANE_ORIGIN;

export const JOB_HISTORY_INTERACTIONS = {
  retry: 'double-click failed job to retry',
  details: 'right-click job to open details'
} as const;

export const OPERATOR_SCREENS = ['setup', 'media-detection', 'queue', 'job-history', 'settings', 'wipe-eligibility'] as const;

export const JOB_STATUS_LABELS = {
  local_ready: 'Local files ready — safe to remove media',
  queued: 'Queued for background upload',
  uploading: 'Uploading in background',
  uploaded: 'Uploaded',
  complete: 'Complete',
  failed_needs_review: 'Failed — double-click to retry'
} as const;
