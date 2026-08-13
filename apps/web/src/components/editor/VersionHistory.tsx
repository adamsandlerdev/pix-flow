import { useState, useEffect } from 'react';
import { versionsApi, type Version } from '../../api/versions';
import { useEditorStore } from '../../store/editor.store';

interface Props {
  projectId: string;
  onRestore: () => void;
}

export function VersionHistory({ projectId, onRestore }: Props) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState<string | null>(null);
  const reset = useEditorStore((s) => s.reset);

  useEffect(() => {
    versionsApi.list(projectId).then((v) => {
      setVersions(v);
      setLoading(false);
    });
  }, [projectId]);

  const restore = async (version: Version) => {
    setRestoring(version.id);
    try {
      const newVersion = await versionsApi.restore(projectId, version.id);
      reset(newVersion.configuration);
      setVersions((prev) => [newVersion, ...prev]);
      onRestore();
    } finally {
      setRestoring(null);
    }
  };

  if (loading) return <div className="text-xs text-slate-500 px-1">Loading…</div>;
  if (versions.length === 0)
    return <div className="text-xs text-slate-500 px-1">No saved versions</div>;

  return (
    <div className="space-y-1.5 overflow-y-auto max-h-64">
      {versions.map((v) => (
        <div key={v.id} className="bg-surface-overlay rounded-lg p-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-slate-200 truncate">{v.label || `Version ${v.id.slice(0, 8)}`}</p>
              <p className="text-slate-500 text-xs">
                {new Date(v.createdAt).toLocaleString()} · {v.createdBy.name}
              </p>
            </div>
            <button
              className="btn-secondary text-xs px-2 py-1 shrink-0"
              disabled={restoring === v.id}
              onClick={() => restore(v)}
            >
              {restoring === v.id ? '…' : 'Restore'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
