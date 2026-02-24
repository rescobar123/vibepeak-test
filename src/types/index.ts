export interface AuthUser {
  id: number;
  uuid: string;
  planId: number;
  maxConcurrentJobs: number;
  credits: number;
  keySecret: string;
}
