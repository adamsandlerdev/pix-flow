import { api } from './client';
import axios from 'axios';

export interface Project {
  id: string;
  name: string;
  organizationId: string;
  originalImageKey: string | null;
  thumbnailKey: string | null;
  thumbnailUrl: string | null;
  imageUrl: string | null;
  currentVersionId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectsPage {
  data: Project[];
  total: number;
  page: number;
  limit: number;
}

export const projectsApi = {
  list: (page = 1, limit = 20) =>
    api.get<ProjectsPage>('/projects', { params: { page, limit } }).then((r) => r.data),

  get: (id: string) => api.get<Project>(`/projects/${id}`).then((r) => r.data),

  create: (name: string) => api.post<Project>('/projects', { name }).then((r) => r.data),

  update: (id: string, name: string) =>
    api.patch<Project>(`/projects/${id}`, { name }).then((r) => r.data),

  delete: (id: string) => api.delete(`/projects/${id}`).then((r) => r.data),

  getUploadUrl: (id: string, contentType: string, fileSize: number, filename: string) =>
    api
      .post<{ uploadUrl: string; key: string }>(`/projects/${id}/upload-url`, {
        contentType,
        fileSize,
        filename,
      })
      .then((r) => r.data),

  confirmUpload: (id: string, key: string, contentType: string) =>
    api
      .post(`/projects/${id}/confirm-upload`, { key, contentType })
      .then((r) => r.data),

  uploadFileDirect: async (
    projectId: string,
    file: File,
    onProgress?: (pct: number) => void,
  ) => {
    const { uploadUrl, key } = await projectsApi.getUploadUrl(
      projectId,
      file.type,
      file.size,
      file.name,
    );

    await axios.put(uploadUrl, file, {
      headers: { 'Content-Type': file.type },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
      },
    });

    await projectsApi.confirmUpload(projectId, key, file.type);
    return key;
  },
};
