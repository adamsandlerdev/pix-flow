import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ReactCrop, { type Crop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { projectsApi, type Project } from '../api/projects';
import { versionsApi } from '../api/versions';
import { useEditorStore } from '../store/editor.store';
import { Slider } from '../components/editor/Slider';
import { VersionHistory } from '../components/editor/VersionHistory';
import { ExportPanel } from '../components/editor/ExportPanel';

type PanelTab = 'transform' | 'adjust' | 'versions' | 'export';

function buildCssFilter(config: ReturnType<typeof useEditorStore.getState>['currentConfig']) {
  const parts: string[] = [];
  if (config.brightness !== 1) parts.push(`brightness(${config.brightness})`);
  if (config.contrast !== 1) parts.push(`contrast(${config.contrast})`);
  if (config.saturation !== 1) parts.push(`saturate(${config.saturation})`);
  if (config.grayscale) parts.push('grayscale(1)');
  return parts.join(' ') || 'none';
}

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveLabel, setSaveLabel] = useState('');
  const [showLabelInput, setShowLabelInput] = useState(false);
  const [activeTab, setActiveTab] = useState<PanelTab>('adjust');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [crop, setCrop] = useState<Crop | undefined>();
  const [isCropping, setIsCropping] = useState(false);
  const [currentVersionId, setCurrentVersionId] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { currentConfig, updateConfig, undo, redo, canUndo, canRedo, reset, isDirty, markSaved } =
    useEditorStore();

  useEffect(() => {
    if (!id) return;
    projectsApi.get(id).then((p) => {
      setProject(p);
      setCurrentVersionId(p.currentVersionId);
      setLoading(false);
    });
  }, [id]);

  const handleFileUpload = async (file: File) => {
    if (!project) return;
    setUploading(true);
    try {
      await projectsApi.uploadFileDirect(project.id, file, setUploadProgress);
      const updated = await projectsApi.get(project.id);
      setProject(updated);
      reset();
    } finally {
      setUploading(false);
    }
  };

  const saveVersion = async () => {
    if (!project) return;
    setSaving(true);
    try {
      const version = await versionsApi.create(project.id, currentConfig, saveLabel || undefined);
      setCurrentVersionId(version.id);
      markSaved();
      setShowLabelInput(false);
      setSaveLabel('');
    } finally {
      setSaving(false);
    }
  };

  const applyCrop = useCallback(() => {
    if (!crop || !imgRef.current) return;
    const img = imgRef.current;
    const scaleX = img.naturalWidth / img.clientWidth;
    const scaleY = img.naturalHeight / img.clientHeight;
    updateConfig({
      crop: {
        x: Math.round(crop.x * scaleX),
        y: Math.round(crop.y * scaleY),
        width: Math.round(crop.width * scaleX),
        height: Math.round(crop.height * scaleY),
      },
    });
    setIsCropping(false);
    setCrop(undefined);
  }, [crop, updateConfig]);

  const clearCrop = () => {
    updateConfig({ crop: undefined });
    setCrop(undefined);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Loading editor…
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Project not found.{' '}
        <button className="text-accent ml-2" onClick={() => navigate('/projects')}>
          Go back
        </button>
      </div>
    );
  }

  const cssFilter = buildCssFilter(currentConfig);
  const rotation = currentConfig.rotate ? `rotate(${currentConfig.rotate}deg)` : '';

  const tabs: { id: PanelTab; label: string }[] = [
    { id: 'transform', label: 'Transform' },
    { id: 'adjust', label: 'Adjust' },
    { id: 'versions', label: 'History' },
    { id: 'export', label: 'Export' },
  ];

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Header */}
      <header className="border-b border-slate-800 px-4 py-3 flex items-center gap-3 shrink-0 bg-surface">
        <button className="btn-ghost text-sm" onClick={() => navigate('/projects')}>
          ← Back
        </button>
        <h1 className="font-medium text-white text-sm flex-1 truncate">{project.name}</h1>

        <div className="flex items-center gap-2">
          <button
            className="btn-ghost text-xs px-2"
            onClick={undo}
            disabled={!canUndo()}
            title="Undo"
          >
            ↺ Undo
          </button>
          <button
            className="btn-ghost text-xs px-2"
            onClick={redo}
            disabled={!canRedo()}
            title="Redo"
          >
            ↻ Redo
          </button>

          {showLabelInput ? (
            <div className="flex gap-2">
              <input
                type="text"
                className="input text-xs py-1 w-36"
                placeholder="Version label (optional)"
                value={saveLabel}
                onChange={(e) => setSaveLabel(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveVersion()}
                autoFocus
              />
              <button className="btn-primary text-xs" onClick={saveVersion} disabled={saving}>
                {saving ? '…' : 'Save'}
              </button>
              <button className="btn-ghost text-xs" onClick={() => setShowLabelInput(false)}>
                ✕
              </button>
            </div>
          ) : (
            <button
              className={`btn-primary text-xs ${isDirty ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''}`}
              onClick={() => setShowLabelInput(true)}
              disabled={!project.originalImageKey}
            >
              Save version{isDirty ? ' *' : ''}
            </button>
          )}
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel */}
        <aside className="w-48 shrink-0 border-r border-slate-800 p-3 space-y-3 overflow-y-auto bg-surface">
          <div>
            <p className="label mb-2">Crop</p>
            {!isCropping ? (
              <div className="space-y-1.5">
                <button
                  className="btn-secondary text-xs w-full"
                  onClick={() => setIsCropping(true)}
                  disabled={!project.originalImageKey}
                >
                  Select crop
                </button>
                {currentConfig.crop && (
                  <button className="btn-ghost text-xs w-full" onClick={clearCrop}>
                    Clear crop
                  </button>
                )}
                {currentConfig.crop && (
                  <p className="text-xs text-slate-500">
                    {currentConfig.crop.width} × {currentConfig.crop.height}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">Drag to select crop area</p>
                <button className="btn-primary text-xs w-full" onClick={applyCrop}>
                  Apply crop
                </button>
                <button
                  className="btn-ghost text-xs w-full"
                  onClick={() => {
                    setIsCropping(false);
                    setCrop(undefined);
                  }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div>
            <p className="label mb-2">Resize</p>
            <div className="space-y-2">
              <div>
                <label className="label text-xs">Width (px)</label>
                <input
                  type="number"
                  className="input text-xs py-1"
                  placeholder="e.g. 1200"
                  value={currentConfig.resize?.width || ''}
                  onChange={(e) =>
                    updateConfig({
                      resize: {
                        width: parseInt(e.target.value) || 0,
                        height: currentConfig.resize?.height || 0,
                      },
                    })
                  }
                />
              </div>
              <div>
                <label className="label text-xs">Height (px)</label>
                <input
                  type="number"
                  className="input text-xs py-1"
                  placeholder="e.g. 900"
                  value={currentConfig.resize?.height || ''}
                  onChange={(e) =>
                    updateConfig({
                      resize: {
                        width: currentConfig.resize?.width || 0,
                        height: parseInt(e.target.value) || 0,
                      },
                    })
                  }
                />
              </div>
              {currentConfig.resize && (
                <button
                  className="btn-ghost text-xs w-full"
                  onClick={() => updateConfig({ resize: undefined })}
                >
                  Clear resize
                </button>
              )}
            </div>
          </div>

          <div>
            <p className="label mb-2">Rotate</p>
            <div className="grid grid-cols-2 gap-1.5">
              {[0, 90, 180, 270].map((deg) => (
                <button
                  key={deg}
                  className={`btn-secondary text-xs ${currentConfig.rotate === deg ? 'ring-1 ring-accent' : ''}`}
                  onClick={() => updateConfig({ rotate: deg === 0 ? undefined : deg })}
                >
                  {deg === 0 ? 'None' : `${deg}°`}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Canvas */}
        <main className="flex-1 flex flex-col items-center justify-center bg-[#0a0a1a] overflow-hidden relative">
          {!project.originalImageKey ? (
            <div className="flex flex-col items-center gap-4 text-slate-500">
              <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <p>No image uploaded</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              />
              {uploading ? (
                <div className="w-48">
                  <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full bg-accent transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                  <p className="text-xs text-center mt-1">{uploadProgress}%</p>
                </div>
              ) : (
                <button className="btn-primary" onClick={() => fileRef.current?.click()}>
                  Upload image
                </button>
              )}
            </div>
          ) : isCropping ? (
            <ReactCrop crop={crop} onChange={(c) => setCrop(c)} className="max-w-full max-h-[calc(100vh-8rem)]">
              <img
                ref={imgRef}
                src={project.imageUrl || ''}
                alt={project.name}
                style={{ filter: cssFilter, transform: rotation, maxHeight: 'calc(100vh - 8rem)', objectFit: 'contain' }}
                draggable={false}
              />
            </ReactCrop>
          ) : (
            <img
              ref={imgRef}
              src={project.imageUrl || ''}
              alt={project.name}
              style={{
                filter: cssFilter,
                transform: rotation,
                maxWidth: '100%',
                maxHeight: 'calc(100vh - 8rem)',
                objectFit: 'contain',
                display: 'block',
              }}
              draggable={false}
            />
          )}
        </main>

        {/* Right panel */}
        <aside className="w-56 shrink-0 border-l border-slate-800 overflow-y-auto bg-surface flex flex-col">
          {/* Tabs */}
          <div className="flex border-b border-slate-800">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                className={`flex-1 text-xs py-2 font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'text-white border-b-2 border-accent -mb-px'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-3 flex-1">
            {activeTab === 'adjust' && (
              <div className="space-y-4">
                <Slider
                  label="Brightness"
                  value={currentConfig.brightness}
                  min={0}
                  max={2}
                  step={0.01}
                  onChange={(v) => updateConfig({ brightness: v })}
                />
                <Slider
                  label="Contrast"
                  value={currentConfig.contrast}
                  min={0}
                  max={2}
                  step={0.01}
                  onChange={(v) => updateConfig({ contrast: v })}
                />
                <Slider
                  label="Saturation"
                  value={currentConfig.saturation}
                  min={0}
                  max={3}
                  step={0.01}
                  onChange={(v) => updateConfig({ saturation: v })}
                />
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-400">Grayscale</span>
                  <button
                    className={`relative w-10 h-5 rounded-full transition-colors ${
                      currentConfig.grayscale ? 'bg-accent' : 'bg-slate-700'
                    }`}
                    onClick={() => updateConfig({ grayscale: !currentConfig.grayscale })}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                        currentConfig.grayscale ? 'translate-x-5' : ''
                      }`}
                    />
                  </button>
                </div>
                <button
                  className="btn-ghost text-xs w-full mt-2"
                  onClick={() =>
                    updateConfig({ brightness: 1, contrast: 1, saturation: 1, grayscale: false })
                  }
                >
                  Reset adjustments
                </button>
              </div>
            )}

            {activeTab === 'transform' && (
              <div className="text-xs text-slate-400 space-y-2">
                <p className="font-medium text-slate-300">Current config</p>
                <pre className="bg-surface-overlay rounded p-2 text-xs overflow-auto text-slate-300">
                  {JSON.stringify(currentConfig, null, 2)}
                </pre>
              </div>
            )}

            {activeTab === 'versions' && (
              <VersionHistory
                projectId={project.id}
                onRestore={() => {
                  projectsApi.get(project.id).then((p) => {
                    setCurrentVersionId(p.currentVersionId);
                  });
                }}
              />
            )}

            {activeTab === 'export' && (
              <ExportPanel projectId={project.id} currentVersionId={currentVersionId} />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
