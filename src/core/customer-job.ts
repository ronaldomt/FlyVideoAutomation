import path from 'node:path';
import type { AppConfig } from '../config/config.js';
import { localCustomerJobFolder, safeCustomerFolderName } from './paths.js';
import type { JobCustomerContext, SelectedCustomerEvent } from './jobs.js';

export interface CustomerJobPreparation {
  customerName: string;
  operatingDate?: Date;
  localParentPath?: string;
  calendarEvent?: SelectedCustomerEvent;
}

export interface PreparedCustomerJob {
  customer: JobCustomerContext;
  localJobPath: string;
}

export function prepareCustomerJob(config: AppConfig, input: CustomerJobPreparation): PreparedCustomerJob {
  const customerName = input.customerName.replace(/\s+/g, ' ').trim();
  if (!customerName) throw new Error('Customer selection is required before processing media');
  const operatingDate = input.operatingDate ?? new Date();
  const localParentPath = path.resolve(input.localParentPath ?? config.localImportRoot);
  const customerFolderName = safeCustomerFolderName(customerName);
  return {
    customer: {
      customerName,
      customerFolderName,
      operatingDate: operatingDate.toISOString(),
      calendarEvent: input.calendarEvent
    },
    localJobPath: localCustomerJobFolder(localParentPath, customerName)
  };
}
