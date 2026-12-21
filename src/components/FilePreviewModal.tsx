import { useEffect, useState } from 'react';
import { X, Download, Loader2, Send, MessageSquare, Trash2, AlertCircle } from 'lucide-react';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { requestFileAccessToken } from '../lib/api';
import {
  FileRecord,
  FileCommentRecord,
  formatBytes,
  formatDuration,
  formatTimestamp,
  SharePermission,
} from '../lib/types';
import { PdfViewer } from './PdfViewer';

interface FilePreviewModalProps {
  file: FileRecord;
  currentUserId: string;
  currentUserName: string;
  isManualAuth?: boolean;
  isOwner: boolean;
  permission?: SharePermission;
  onClose: () => void;
}

export function FilePreviewModal({
  file,
  currentUserId,
  currentUserName,
  isManualAuth = false,
  isOwner,
  permission,
  onClose,
}: FilePreviewModalProps) {
  const [streamUrl, setStreamUrl] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<FileCommentRecord[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const canComment = isOwner || permission === 'commenter' || permission === 'editor';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setTextContent('');

    requestFileAccessToken(file.id)
      .then(async (res) => {
        if (!active) return;
        setStreamUrl(res.streamUrl);
        setDownloadUrl(res.downloadUrl);

        if (
          file.fileType === 'document' &&
          (file.mimeType.startsWith('text/') ||
            file.mimeType === 'application/json' ||
            /\.(txt|csv|md|json|log)$/i.test(file.fileName)) &&
          file.fileSize <= 2 * 1024 * 1024
        ) {
          const textRes = await fetch(res.streamUrl);
          if (textRes.ok && active) {
            setTextContent(await textRes.text());
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to open private preview.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [file.id, file.fileType, file.mimeType, file.fileName, file.fileSize]);

  const loadComments = async () => {
    const colPath = `files/${file.id}/comments`;
    try {
      const q = query(collection(db, colPath), orderBy('createdAt', 'asc'), limit(50));
      const snap = await getDocs(q);
      setComments(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FileCommentRecord, 'id'>),
        })),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colPath);
    }
  };

  useEffect(() => {
    if (showComments && !isManualAuth) {
      loadComments().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showComments, file.id, isManualAuth]);

  const handleAddComment = async () => {
    if (!commentBody.trim() || !canComment) return;
    setSubmittingComment(true);
    const colPath = `files/${file.id}/comments`;
    try {
      await addDoc(collection(db, colPath), {
        fileId: file.id,
        authorId: currentUserId,
        authorName: currentUserName,
        body: commentBody.trim().slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      setCommentBody('');
      await loadComments();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, colPath);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const path = `files/${file.id}/comments/${commentId}`;
    try {
      await deleteDoc(doc(db, path));
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-2 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.fileName}`}
    >
      <div className="bg-white w-full max-w-6xl h-[92vh] rounded-xl overflow-hidden flex flex-col border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 bg-white">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">{file.fileName}</h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums flex items-center gap-2">
              <span>{formatBytes(file.fileSize)}</span>
              {file.duration ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(file.duration)}</span>
                </>
              ) : null}
              {file.resolution ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{file.resolution}</span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              <span>{file.mimeType}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isManualAuth && (
              <button
                onClick={() => setShowComments((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  showComments
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Comments
              </button>
            )}
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={file.fileName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 overflow-auto bg-slate-950/5 flex flex-col">
            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                <span className="text-sm">Authorizing private stream...</span>
              </div>
            ) : error ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                <AlertCircle className="w-8 h-8 text-red-600" />
                <p className="text-sm text-slate-700 max-w-md">{error}</p>
              </div>
            ) : file.fileType === 'video' ? (
              <div className="flex-1 bg-black flex items-center justify-center p-2">
                <video
                  src={streamUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-w-full max-h-full rounded"
                />
              </div>
            ) : file.fileType === 'pdf' ? (
              <PdfViewer url={streamUrl} downloadUrl={downloadUrl} fileName={file.fileName} />
            ) : file.fileType === 'image' ? (
              <div className="flex-1 bg-slate-100 flex items-center justify-center p-6 overflow-auto">
                <img
                  src={streamUrl}
                  alt={file.fileName}
                  className="max-w-full max-h-full object-contain rounded shadow-sm bg-white"
                />
              </div>
            ) : file.fileType === 'audio' ? (
              <div className="flex-1 bg-slate-50 flex flex-col items-center justify-center p-8 gap-4">
                <p className="text-base font-semibold text-slate-900">{file.fileName}</p>
                <audio src={streamUrl} controls className="w-full max-w-lg" />
              </div>
            ) : textContent ? (
              <pre className="flex-1 p-6 text-xs font-mono text-slate-800 whitespace-pre-wrap overflow-auto bg-white">
                {textContent}
              </pre>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-4">
                <p className="text-sm text-slate-700 max-w-md">
                  Inline preview is not supported for this file format ({file.mimeType}). Download it to view on your device.
                </p>
                <a
                  href={downloadUrl}
                  download={file.fileName}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
                >
                  <Download className="w-4 h-4" />
                  Download {file.fileName}
                </a>
              </div>
            )}
          </div>

          {showComments && (
            <aside className="w-80 border-l border-slate-200 bg-white flex flex-col shrink-0">
              <div className="px-4 py-3 border-b border-slate-100 text-sm font-semibold text-slate-900">
                Comments
              </div>
              <div className="flex-1 overflow-auto p-4 space-y-3">
                {comments.length === 0 ? (
                  <p className="text-xs text-slate-500">No comments yet.</p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-slate-900">{c.authorName}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-400">{formatTimestamp(c.createdAt)}</span>
                          {(c.authorId === currentUserId || isOwner) && (
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Delete comment"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap break-words">{c.body}</p>
                    </div>
                  ))
                )}
              </div>
              {canComment ? (
                <div className="p-3 border-t border-slate-200 flex items-center gap-2">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                    placeholder="Write a comment..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                  <button
                    onClick={handleAddComment}
                    disabled={submittingComment || !commentBody.trim()}
                    className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-slate-300 cursor-pointer"
                    aria-label="Post comment"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="p-3 border-t border-slate-100 text-xs text-slate-500">
                  Viewer permission does not allow commenting.
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
