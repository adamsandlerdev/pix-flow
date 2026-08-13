import { useState, useEffect, useRef } from 'react';
import { exportsApi, type ExportJob } from '../../api/exports';

interface Props {
  projectId: string;
  currentVersionId: string | null;
}

export function ExportPanel({ projectId, currentVersionId }: Props) {
  const [job, setJob] = useState<ExportJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  };

  useEffect(() => () => stopPolling(), []);

  const startExport = async () => {
    if (!currentVersionId) {
      setError('Save a version first');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const newJob = await exportsApi.create(projectId, currentVersionId);
      setJob(newJob);
      pollRef.current = setInterval(async () => {
        try {
          const updated = await exportsApi.get(newJob.id);
          setJob(updated);
          if (updated.status === 'COMPLETED' || updated.status === 'FAILED') {
            stopPolling();
          }
        } catch {
          stopPolling();
        }
      }, 2000);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Export failed';
      setError(typeof msg === 'string' ? msg : 'Export failed');
    } finally {
      setLoading(false);
    }
  };

  const download = async () => {
    if (!job) return;
    try {
      const { url } = await exportsApi.getDownloadUrl(job.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'export.jpg';
      a.click();
    } catch {
      setError('Download failed');
    }
  };

  const statusColor: Record<string, string> = {
    QUEUED: 'text-yellow-400',
    PROCESSING: 'text-blue-400',
    COMPLETED: 'text-green-400',
    FAILED: 'text-red-400',
  };

  return (
    <div className="space-y-3">
      {!currentVersionId && (
        <p className="text-xs text-slate-500">Save a version before exporting</p>
      )}

      {job && (
        <div className="bg-surface-overlay rounded-lg p-3 text-xs space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Status:</span>
            <span className={statusColor[job.status] || 'text-slate-300'}>{job.status}</span>
            {(job.status === 'QUEUED' || job.status === 'PROCESSING') && (
              <span className="animate-spin text-blue-400">⟳</span>
            )}
          </div>
          {job.error && <p className="text-red-400">{job.error}</p>}
        </div>
      )}

      {error && (
        <p className="text-xs text-red-400 bg-red-900/20 rounded px-2 py-1">{error}</p>
      )}

      <div className="flex flex-col gap-2">
        <button
          className="btn-primary text-sm"
          onClick={startExport}
          disabled={loading || !currentVersionId || job?.status === 'PROCESSING' || job?.status === 'QUEUED'}
        >
          {loading ? 'Starting…' : 'Export'}
        </button>

        {job?.status === 'COMPLETED' && (
          <button className="btn-secondary text-sm" onClick={download}>
            Download
          </button>
        )}
      </div>
    </div>
  );
}
