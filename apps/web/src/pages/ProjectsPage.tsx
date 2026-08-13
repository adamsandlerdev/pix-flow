import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectsApi, type Project } from '../api/projects';
import { useAuthStore } from '../store/auth.store';
import { useEditorStore } from '../store/editor.store';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function UploadModal({
  project,
  onClose,
  onDone,
}: {
  project: Project;
  onClose: () => void;
  onDone: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setError('');
    setUploading(true);
    try {
      await projectsApi.uploadFileDirect(project.id, file, setProgress);
      onDone();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed';
      setError(typeof msg === 'string' ? msg : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="card p-6 w-full max-w-md">
        <h2 className="text-lg font-semibold mb-4">Upload image to "{project.name}"</h2>
        <p className="text-sm text-slate-400 mb-4">JPEG, PNG or WebP · Max 10 MB</p>

        {!uploading ? (
          <>
            <input
              type="file"
              ref={fileRef}
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            />
            <button className="btn-primary w-full" onClick={() => fileRef.current?.click()}>
              Choose file
            </button>
          </>
        ) : (
          <div>
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-sm text-slate-400 mt-2 text-center">{progress}%</p>
          </div>
        )}

        {error && (
          <p className="mt-3 text-sm text-red-400 bg-red-900/20 rounded px-3 py-2">{error}</p>
        )}

        <button className="btn-ghost w-full mt-3" onClick={onClose} disabled={uploading}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function ProjectCard({
  project,
  onDelete,
  onUpload,
}: {
  project: Project;
  onDelete: (id: string) => void;
  onUpload: (project: Project) => void;
}) {
  const navigate = useNavigate();
  const resetEditor = useEditorStore((s) => s.reset);

  const openEditor = () => {
    resetEditor();
    navigate(`/projects/${project.id}/editor`);
  };

  return (
    <div className="card overflow-hidden group hover:border-slate-600 transition-colors">
      <div
        className="h-40 bg-surface-overlay flex items-center justify-center cursor-pointer relative overflow-hidden"
        onClick={openEditor}
      >
        {project.thumbnailUrl ? (
          <img
            src={project.thumbnailUrl}
            alt={project.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-slate-500">
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span className="text-xs">No image</span>
          </div>
        )}
      </div>

      <div className="p-3">
        <h3 className="font-medium text-sm text-white truncate">{project.name}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{formatDate(project.updatedAt)}</p>

        <div className="flex gap-2 mt-3">
          <button className="btn-secondary text-xs flex-1" onClick={openEditor}>
            Open
          </button>
          {!project.originalImageKey && (
            <button className="btn-secondary text-xs flex-1" onClick={() => onUpload(project)}>
              Upload
            </button>
          )}
          <button
            className="btn-ghost text-xs px-2 text-red-400 hover:text-red-300"
            onClick={() => onDelete(project.id)}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

export function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [uploadTarget, setUploadTarget] = useState<Project | null>(null);
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const res = await projectsApi.list();
      setProjects(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createProject = async () => {
    if (!newName.trim()) return;
    const p = await projectsApi.create(newName.trim());
    setProjects((prev) => [p, ...prev]);
    setNewName('');
    setCreating(false);
  };

  const deleteProject = async (id: string) => {
    if (!confirm('Delete this project?')) return;
    await projectsApi.delete(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const handleLogout = async () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-white">PixFlow</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-400">{user?.email}</span>
          <button className="btn-secondary text-sm" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold">Projects</h2>
          <button className="btn-primary" onClick={() => setCreating(true)}>
            + New project
          </button>
        </div>

        {creating && (
          <div className="card p-4 mb-6 flex gap-3">
            <input
              type="text"
              className="input flex-1"
              placeholder="Project name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && createProject()}
              autoFocus
            />
            <button className="btn-primary" onClick={createProject}>
              Create
            </button>
            <button className="btn-ghost" onClick={() => setCreating(false)}>
              Cancel
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-48 text-slate-500">Loading…</div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-slate-500 gap-2">
            <p>No projects yet.</p>
            <button className="btn-primary mt-2" onClick={() => setCreating(true)}>
              Create your first project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                onDelete={deleteProject}
                onUpload={setUploadTarget}
              />
            ))}
          </div>
        )}
      </main>

      {uploadTarget && (
        <UploadModal
          project={uploadTarget}
          onClose={() => setUploadTarget(null)}
          onDone={() => {
            setUploadTarget(null);
            load();
          }}
        />
      )}
    </div>
  );
}
