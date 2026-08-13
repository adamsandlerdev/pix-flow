import { api } from './client';

export type ExportStatus = 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface ExportJob {
  id: string;
  projectId: string;
  versionId: string;
  status: ExportStatus;
  outputKey: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export const exportsApi = {
  create: (projectId: string, versionId: string) =>
    api
      .post<ExportJob>(`/projects/${projectId}/exports`, { versionId })
      .then((r) => r.data),

  get: (exportId: string) => api.get<ExportJob>(`/exports/${exportId}`).then((r) => r.data),

  getDownloadUrl: (exportId: string) =>
    api.get<{ url: string }>(`/exports/${exportId}/download-url`).then((r) => r.data),
};
