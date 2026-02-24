import type { ProcessingBackend } from './types';
import { createMockProcessor } from './mockProcessor';

let instance: ProcessingBackend | null = null;

export function getProcessor(): ProcessingBackend {
  if (!instance) {
    instance = createMockProcessor();
  }
  return instance;
}

export type { ProcessingBackend, ProcessingPayload } from './types';
