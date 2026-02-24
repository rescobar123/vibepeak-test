/**
 * Abstracción del servicio de procesamiento.
 * El mock implementa esta interfaz; en producción se puede sustituir por Cloud Tasks, cola, etc.
 */
export interface ProcessingPayload {
  imageUrl: string;
  webhookUrl?: string;
  options?: Record<string, string>;
}

export interface ProcessingBackend {
  /**
   * Envía un trabajo al procesador. Cuando termine, el procesador llamará a callbackUrl
   * con el resultado (completed o failed).
   */
  submit(jobId: string, payload: ProcessingPayload, callbackUrl: string): Promise<void>;
}
