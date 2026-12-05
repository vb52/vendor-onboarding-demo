import { mockAgent } from './mock/agent';
import { mockDocument } from './mock/document';
import { mockFormFill } from './mock/formFill';
import { mockNotification } from './mock/notification';
import { mockUpload } from './mock/upload';
import type { Services } from './types';

/** 目前全部使用本地模擬服務。正式串接時在此替換實作。 */
export const services: Services = {
  agent: mockAgent,
  upload: mockUpload,
  formFill: mockFormFill,
  document: mockDocument,
  notification: mockNotification,
};
