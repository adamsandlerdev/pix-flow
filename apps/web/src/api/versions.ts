import { api } from './client';
import type { EditConfig } from '../store/editor.store';

export interface Version {
  id: string;
  projectId: string;
  configuration: EditConfig;
  label: string | null;
  createdAt: string;
  createdBy: { id: string; name: string; email: string };
}

export const versionsApi = {
  list: (projectId: string) =>
    api.get<Version[]>(`/projects/${projectId}/versions`).then((r) => r.data),

  create: (projectId: string, configuration: EditConfig, label?: string) =>
    api
      .post<Version>(`/projects/${projectId}/versions`, { configuration, label })
      .then((r) => r.data),

  restore: (projectId: string, versionId: string) =>
    api
      .post<Version>(`/projects/${projectId}/versions/${versionId}/restore`)
      .then((r) => r.data),
};
