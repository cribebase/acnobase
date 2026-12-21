import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Search,
  Printer,
  Download,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfViewerProps {
  url: string;
  downloadUrl: string;
  fileName: string;
}

export function PdfViewer({ url, downloadUrl, fileName }: PdfViewerProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResult, setSearchResult] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setPageNum(1);

    const loadingTask = pdfjsLib.getDocument({ url, withCredentials: false });
    loadingTask.promise
      .then((doc) => {
        if (!active) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        console.error('PDF load failed:', err);
        setError('Could not render this PDF inside the viewer. You can still download the original file.');
        setLoading(false);
      });

    return () => {
      active = false;
      loadingTask.destroy().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
    }

    pdfDoc.getPage(pageNum).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const task = page.render({ canvasContext: ctx, viewport, canvas });
      renderTaskRef.current = task;
      task.promise.catch(() => {
        // cancelled render
      });
    });

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfDoc, pageNum, scale]);

  const handleSearch = async () => {
    if (!pdfDoc || !searchQuery.trim()) return;
    const q = searchQuery.trim().toLowerCase();
    setSearchResult('Searching...');
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const textContent = await page.getTextContent();
      const joined = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .toLowerCase();
      if (joined.includes(q)) {
        setPageNum(i);
        setSearchResult(`Match on page ${i}`);
        return;
      }
    }
    setSearchResult('No matches found');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-slate-600 gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        <span className="text-sm">Loading PDF pages...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-4">
        <AlertCircle className="w-8 h-8 text-amber-600" />
        <p className="text-sm text-slate-700 max-w-md">{error}</p>
        <a
          href={downloadUrl}
          download={fileName}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
        >
          <Download className="w-4 h-4" />
          Download PDF
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-100">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            disabled={pageNum <= 1}
            className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            title="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-700 px-1.5">
            Page {pageNum} / {numPages}
          </span>
          <button
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
            disabled={pageNum >= numPages}
            className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            title="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Find text..."
            className="w-36 sm:w-44 px-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={handleSearch}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
            title="Search text"
          >
            <Search className="w-4 h-4" />
          </button>
          {searchResult && <span className="text-xs text-slate-500 hidden md:inline">{searchResult}</span>}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setScale((s) => Math.max(0.6, +(s - 0.2).toFixed(1)))}
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-700 w-11 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale((s) => Math.min(2.4, +(s + 0.2).toFixed(1)))}
            className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-slate-200 mx-1" />
          <button
            onClick={() => window.print()}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 cursor-pointer"
            title="Print"
          >
            <Printer className="w-4 h-4" />
          </button>
          <a
            href={downloadUrl}
            download={fileName}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
            title="Download original PDF"
          >
            <Download className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center items-start">
        <canvas ref={canvasRef} className="bg-white shadow-sm border border-slate-200 max-w-full h-auto" />
      </div>
    </div>
  );
}
