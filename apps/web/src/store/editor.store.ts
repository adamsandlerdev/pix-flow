import { create } from 'zustand';

export interface CropConfig {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResizeConfig {
  width: number;
  height: number;
}

export interface EditConfig {
  crop?: CropConfig;
  rotate?: number;
  resize?: ResizeConfig;
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: boolean;
}

export const DEFAULT_CONFIG: EditConfig = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  grayscale: false,
};

interface HistoryEntry {
  config: EditConfig;
}

interface EditorState {
  history: HistoryEntry[];
  historyIndex: number;
  currentConfig: EditConfig;
  isDirty: boolean;

  updateConfig: (partial: Partial<EditConfig>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  reset: (config?: EditConfig) => void;
  markSaved: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  history: [{ config: DEFAULT_CONFIG }],
  historyIndex: 0,
  currentConfig: DEFAULT_CONFIG,
  isDirty: false,

  updateConfig: (partial) => {
    const { history, historyIndex, currentConfig } = get();
    const newConfig = { ...currentConfig, ...partial };
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ config: newConfig });
    set({
      history: newHistory,
      historyIndex: newHistory.length - 1,
      currentConfig: newConfig,
      isDirty: true,
    });
  },

  undo: () => {
    const { historyIndex, history } = get();
    if (historyIndex === 0) return;
    const newIndex = historyIndex - 1;
    set({ historyIndex: newIndex, currentConfig: history[newIndex].config, isDirty: true });
  },

  redo: () => {
    const { historyIndex, history } = get();
    if (historyIndex === history.length - 1) return;
    const newIndex = historyIndex + 1;
    set({ historyIndex: newIndex, currentConfig: history[newIndex].config, isDirty: true });
  },

  canUndo: () => get().historyIndex > 0,
  canRedo: () => get().historyIndex < get().history.length - 1,

  reset: (config = DEFAULT_CONFIG) => {
    set({
      history: [{ config }],
      historyIndex: 0,
      currentConfig: config,
      isDirty: false,
    });
  },

  markSaved: () => set({ isDirty: false }),
}));
