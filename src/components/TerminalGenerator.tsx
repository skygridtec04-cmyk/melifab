import { useState, useRef, useEffect, useCallback } from 'react';
import { generateUsername } from '@/lib/generateUsername';
import { Copy, Check, Play, Square, Terminal, Download, FileText, Trash2 } from 'lucide-react';
import jsPDF from 'jspdf';

interface UsernameEntry {
  id: number;
  value: string;
}

interface PdfRecord {
  label: string;
  data: string; // base64 PDF
  count: number;
}

const STORAGE_KEY_PDFS = 'melifab_pdfs';
const STORAGE_KEY_USED = 'melifab_used';
const STORAGE_KEY_COUNTER = 'melifab_counter';

function loadPdfs(): PdfRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PDFS);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function loadUsedSet(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USED);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch { return new Set(); }
}

function loadCounter(): number {
  try {
    return Number(localStorage.getItem(STORAGE_KEY_COUNTER)) || 0;
  } catch { return 0; }
}

function savePdfs(pdfs: PdfRecord[]) {
  localStorage.setItem(STORAGE_KEY_PDFS, JSON.stringify(pdfs));
}

function saveUsedSet(set: Set<string>) {
  localStorage.setItem(STORAGE_KEY_USED, JSON.stringify([...set]));
}

function saveCounter(n: number) {
  localStorage.setItem(STORAGE_KEY_COUNTER, String(n));
}

function buildPdfBase64(entries: UsernameEntry[], label: string): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setFont('Courier', 'normal');
  const pageH = doc.internal.pageSize.getHeight();
  let y = 40;
  doc.setFontSize(12);
  doc.text(`MELIFAB Usernames — ${label}`, 40, y);
  y += 24;
  doc.setFontSize(7);
  for (const entry of entries) {
    if (y > pageH - 30) {
      doc.addPage();
      y = 40;
    }
    doc.text(`${String(entry.id).padStart(6, ' ')}  ${entry.value}`, 40, y);
    y += 10;
  }
  return doc.output('datauristring');
}

function downloadDataUri(dataUri: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUri;
  a.download = filename;
  a.click();
}

const TerminalGenerator = () => {
  const [usernames, setUsernames] = useState<UsernameEntry[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [pdfs, setPdfs] = useState<PdfRecord[]>(loadPdfs);
  const scrollRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef(loadCounter());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const usedSetRef = useRef<Set<string>>(loadUsedSet());
  const batchCountRef = useRef(0);

  const stopGenerating = useCallback(() => {
    setIsGenerating(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const flushPdf = useCallback((entries: UsernameEntry[]) => {
    const start = counterRef.current - entries.length + 1;
    const end = counterRef.current;
    const label = `${start}-${end}`;
    const data = buildPdfBase64(entries, label);
    setPdfs(prev => {
      const updated = [...prev, { label, data, count: entries.length }];
      savePdfs(updated);
      return updated;
    });
    saveUsedSet(usedSetRef.current);
    saveCounter(counterRef.current);
    // Clear the terminal screen
    setUsernames([]);
  }, []);

  const startGenerating = useCallback(() => {
    if (isGenerating) return;
    setIsGenerating(true);
    batchCountRef.current = 0;
    const localEntries: UsernameEntry[] = [];

    intervalRef.current = setInterval(() => {
      const batch: UsernameEntry[] = [];
      const remaining = 1000 - batchCountRef.current;
      const toGenerate = Math.min(20, remaining);

      for (let i = 0; i < toGenerate; i++) {
        let username: string;
        let attempts = 0;
        do {
          username = generateUsername();
          attempts++;
        } while (usedSetRef.current.has(username) && attempts < 50);
        if (!usedSetRef.current.has(username)) {
          usedSetRef.current.add(username);
          counterRef.current += 1;
          batchCountRef.current += 1;
          const entry = { id: counterRef.current, value: username };
          batch.push(entry);
          localEntries.push(entry);
        }
      }

      if (batch.length > 0) {
        setUsernames(prev => [...prev, ...batch]);
      }

      // Stop at 1000 and create PDF
      if (batchCountRef.current >= 1000) {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        setIsGenerating(false);
        // Build PDF from collected entries
        setTimeout(() => {
          const start = counterRef.current - localEntries.length + 1;
          const end = counterRef.current;
          const label = `${start}-${end}`;
          const data = buildPdfBase64(localEntries, label);
          setPdfs(prev => {
            const updated = [...prev, { label, data, count: localEntries.length }];
            savePdfs(updated);
            return updated;
          });
          saveUsedSet(usedSetRef.current);
          saveCounter(counterRef.current);
          setUsernames([]);
        }, 100);
      }
    }, 16);
  }, [isGenerating]);

  const copyUsername = useCallback((id: number, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }, []);

  const clearAll = useCallback(() => {
    setUsernames([]);
    setPdfs([]);
    counterRef.current = 0;
    usedSetRef.current.clear();
    batchCountRef.current = 0;
    localStorage.removeItem(STORAGE_KEY_PDFS);
    localStorage.removeItem(STORAGE_KEY_USED);
    localStorage.removeItem(STORAGE_KEY_COUNTER);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [usernames]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col items-center p-4 md:p-8">
      {/* Header */}
      <div className="w-full max-w-5xl mb-6">
        <div className="flex items-center gap-3 mb-2">
          <Terminal className="w-8 h-8 terminal-text" />
          <h1 className="text-3xl md:text-4xl font-bold terminal-text glow-pulse tracking-tight">
            MELIFAB
          </h1>
        </div>
        <p className="terminal-text-dim text-sm">
          // USERNAME GENERATION SYSTEM v1.0 — auto-saves every 1,000
        </p>
      </div>

      <div className="w-full max-w-5xl flex gap-4 flex-col lg:flex-row">
        {/* Terminal Window */}
        <div className="flex-1 rounded-lg border terminal-border bg-card overflow-hidden flex flex-col" style={{ maxHeight: '75vh' }}>
          <div className="flex items-center justify-between px-4 py-2 border-b terminal-border bg-secondary/50">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500/70" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
              <div className="w-3 h-3 rounded-full bg-green-500/70" />
            </div>
            <span className="terminal-text-dim text-xs">melifab@generator:~</span>
            <span className="terminal-text-dim text-xs">
              {usernames.length}/1000 | total: {counterRef.current}
            </span>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 relative font-mono text-xs md:text-sm"
            style={{ minHeight: '400px' }}
          >
            <div className="scanline absolute inset-0 z-10" />

            {usernames.length === 0 && !isGenerating && (
              <div className="terminal-text-dim flex items-center gap-1">
                <span>$</span>
                <span className="cursor-blink">_</span>
                <span className="ml-2 opacity-50">
                  {pdfs.length > 0 ? `${pdfs.length} PDF(s) saved. Tap GENERATE for next batch...` : 'Ready to generate...'}
                </span>
              </div>
            )}

            {usernames.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center gap-2 py-0.5 hover:bg-accent/5 group transition-colors"
              >
                <span className="terminal-text-dim w-8 text-right shrink-0 text-[10px] md:text-xs">
                  {entry.id}
                </span>
                <span className="terminal-text-dim opacity-40">│</span>
                <span className="terminal-text break-all flex-1 text-[11px] md:text-sm tracking-wider">
                  {entry.value}
                </span>
                <button
                  onClick={() => copyUsername(entry.id, entry.value)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 p-1 rounded hover:bg-accent/10"
                  title="Copy"
                >
                  {copiedId === entry.id ? (
                    <Check className="w-3.5 h-3.5 terminal-text" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 terminal-text-dim" />
                  )}
                </button>
              </div>
            ))}

            {isGenerating && (
              <div className="terminal-text flex items-center gap-1 mt-1">
                <span>$</span>
                <span className="cursor-blink">_</span>
              </div>
            )}
          </div>
        </div>

        {/* PDF Sidebar */}
        {pdfs.length > 0 && (
          <div className="lg:w-64 rounded-lg border terminal-border bg-card overflow-hidden flex flex-col" style={{ maxHeight: '75vh' }}>
            <div className="px-4 py-2 border-b terminal-border bg-secondary/50 flex items-center gap-2">
              <FileText className="w-4 h-4 terminal-text-dim" />
              <span className="terminal-text-dim text-xs font-semibold">SAVED PDFs ({pdfs.length})</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {pdfs.map((pdf, i) => (
                <button
                  key={i}
                  onClick={() => downloadDataUri(pdf.data, `melifab_${pdf.label}.pdf`)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded hover:bg-secondary/50 transition-colors group text-left"
                >
                  <Download className="w-3.5 h-3.5 terminal-text-dim group-hover:terminal-text transition-colors shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="terminal-text text-xs truncate">{pdf.label}</span>
                    <span className="terminal-text-dim text-[10px]">{pdf.count} usernames</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="w-full max-w-5xl mt-4 flex gap-3 flex-wrap">
        {!isGenerating ? (
          <button
            onClick={startGenerating}
            className="flex items-center gap-2 px-6 py-3 rounded-lg bg-primary text-primary-foreground font-semibold hover:bg-primary/80 transition-all hover:shadow-lg hover:shadow-primary/20"
          >
            <Play className="w-4 h-4" />
            GENERATE 1,000
          </button>
        ) : (
          <button
            onClick={stopGenerating}
            className="flex items-center gap-2 px-6 py-3 rounded-lg bg-destructive text-destructive-foreground font-semibold hover:bg-destructive/80 transition-all"
          >
            <Square className="w-4 h-4" />
            STOP
          </button>
        )}
        {(pdfs.length > 0 || usernames.length > 0) && (
          <button
            onClick={clearAll}
            className="flex items-center gap-2 px-6 py-3 rounded-lg border terminal-border terminal-text-dim hover:terminal-text hover:bg-secondary/50 transition-all font-semibold"
          >
            <Trash2 className="w-4 h-4" />
            CLEAR ALL
          </button>
        )}
      </div>
    </div>
  );
};

export default TerminalGenerator;
