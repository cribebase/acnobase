import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Upload,
} from 'lucide-react';
import { formatBytes, UploadTaskItem } from '../lib/types';

interface UploadQueueDrawerProps {
  tasks: UploadTaskItem[];
  onPause: (localId: string) => void;
  onResume: (localId: string) => void;
  onRetry: (localId: string) => void;
  onCancel: (localId: string) => void;
  onClearFinished: () => void;
  onReselectFile: (localId: string, file: File) => void;
}

export function UploadQueueDrawer({
  tasks,
  onPause,
  onResume,
  onRetry,
  onCancel,
  onClearFinished,
  onReselectFile,
}: UploadQueueDrawerProps) {
  const [minimized, setMinimized] = useState(false);

  if (tasks.length === 0) return null;

  const activeCount = tasks.filter((t) => t.status === 'uploading' || t.status === 'queued').length;
  const completedCount = tasks.filter((t) => t.status === 'completed').length;

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 text-sm font-medium">
          <Upload className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {activeCount > 0
              ? `Uploading ${activeCount} item${activeCount === 1 ? '' : 's'}`
              : `${completedCount} upload${completedCount === 1 ? '' : 's'} finished`}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {completedCount > 0 && activeCount === 0 && (
            <button
              onClick={onClearFinished}
              className="text-xs text-slate-300 hover:text-white px-2 py-0.5 cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            onClick={() => setMinimized((v) => !v)}
            className="p-1 text-slate-300 hover:text-white cursor-pointer"
            aria-label={minimized ? 'Expand upload queue' : 'Minimize upload queue'}
          >
            {minimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
          {tasks.map((task) => {
            const pct =
              task.expectedSize > 0
                ? Math.min(100, Math.round((task.uploadedBytes / task.expectedSize) * 100))
                : task.status === 'completed'
                  ? 100
                  : 0;
            return (
              <div key={task.localId} className="p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : task.status === 'failed' ? (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    ) : task.status === 'uploading' ? (
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                    ) : (
                      <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className="text-xs font-medium text-slate-900 truncate">{task.fileName}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {task.status === 'uploading' && (
                      <button
                        onClick={() => onPause(task.localId)}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                        title="Pause upload"
                      >
                        <Pause className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {task.status === 'paused' && (
                      <button
                        onClick={() => onResume(task.localId)}
                        className="p-1 text-blue-600 hover:text-blue-800 cursor-pointer"
                        title="Resume upload"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {task.status === 'failed' && (
                      <button
                        onClick={() => onRetry(task.localId)}
                        className="p-1 text-blue-600 hover:text-blue-800 cursor-pointer"
                        title="Retry upload"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {task.status !== 'completed' && task.status !== 'cancelled' && (
                      <button
                        onClick={() => onCancel(task.localId)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Cancel upload"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      task.status === 'completed'
                        ? 'bg-emerald-600'
                        : task.status === 'failed'
                          ? 'bg-red-500'
                          : 'bg-blue-600'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
                  <span>
                    {formatBytes(task.uploadedBytes)} / {formatBytes(task.expectedSize)} ({pct}%)
                  </span>
                  <span>
                    {task.status === 'uploading' && task.speedBps > 0
                      ? `${formatBytes(task.speedBps)}/s · ${Math.max(1, Math.round(task.etaSec))}s left`
                      : task.status === 'needs_reselect'
                        ? 'Select file to resume'
                        : task.status}
                  </span>
                </div>

                {task.error && <p className="text-[11px] text-red-600">{task.error}</p>}

                {task.status === 'needs_reselect' && (
                  <label className="inline-block text-xs font-medium text-blue-600 hover:text-blue-800 cursor-pointer">
                    Re-select "{task.fileName}" to resume
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onReselectFile(task.localId, f);
                      }}
                    />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
