import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  filterCatalog,
  loadBookCatalog,
  loadBookChapter,
  loadBookMeta,
  loadReadingProgress,
  saveReadingProgress,
  type BookIndexEntry,
  type BookMeta,
} from '../sim/library/catalog';

interface ShelfPickerProps {
  open: boolean;
  shelfIndex: number;
  selectedBookId: string | null;
  onSelectBook: (book: BookIndexEntry) => void;
  onClose: () => void;
}

export function LibraryShelfPicker({
  open,
  shelfIndex,
  selectedBookId,
  onSelectBook,
  onClose,
}: ShelfPickerProps) {
  const [books, setBooks] = useState<BookIndexEntry[]>([]);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('all');

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadBookCatalog().then((list) => {
      if (active) setBooks(list);
    });
    return () => {
      active = false;
    };
  }, [open]);

  const genres = useMemo(() => {
    const s = new Set<string>();
    books.forEach((b) => s.add(b.genre));
    return ['all', ...Array.from(s)];
  }, [books]);

  const visibleBooks = useMemo(() => {
    const filtered = filterCatalog(books, query, genre, shelfIndex);
    // If shelf filter returns empty because user typed a search, fall back to full catalog
    if (filtered.length === 0 && (query.trim() || genre !== 'all')) {
      return filterCatalog(books, query, genre);
    }
    return filtered.length > 0 ? filtered : books;
  }, [books, query, genre, shelfIndex]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700/70 bg-slate-900/95 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-300" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold tracking-tight">Kutubxona javoni</h2>
              <p className="text-xs text-slate-400">Kitobni tanlang va o&apos;qish stoliga o&apos;tiring</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-800 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom yoki muallif bo'yicha qidirish..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950/80 border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
          >
            {genres.map((g) => (
              <option key={g} value={g}>
                {g === 'all' ? 'Barcha janrlar' : g}
              </option>
            ))}
          </select>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[60vh] overflow-y-auto">
          {visibleBooks.map((book) => {
            const isSelected = selectedBookId === book.id;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSelectBook(book)}
                className={`group text-left rounded-xl p-3 border transition-all flex gap-3.5 cursor-pointer ${
                  isSelected
                    ? 'border-amber-400/80 bg-amber-400/10'
                    : 'border-slate-800 bg-slate-950/50 hover:border-slate-600 hover:bg-slate-800/60'
                }`}
              >
                {/* Procedural book cover */}
                <div
                  className="w-14 h-20 rounded-md shrink-0 relative overflow-hidden shadow-md border border-white/10"
                  style={{ backgroundColor: book.accentColor }}
                >
                  <div
                    className="absolute inset-y-0 left-0 w-2 bg-black/25"
                    aria-hidden="true"
                  />
                  <div
                    className="absolute left-2 right-0 top-3 h-1"
                    style={{ backgroundColor: book.stripeColor }}
                    aria-hidden="true"
                  />
                  <div
                    className="absolute left-2 right-0 bottom-3 h-1"
                    style={{ backgroundColor: book.stripeColor }}
                    aria-hidden="true"
                  />
                  <div
                    className="w-5 h-5 rounded-full border-2 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-70"
                    style={{ borderColor: book.stripeColor }}
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0 flex flex-col justify-between py-0.5">
                  <div>
                    <div className="text-sm font-semibold text-white truncate group-hover:text-amber-200 transition-colors">
                      {book.title}
                    </div>
                    <div className="text-xs text-slate-400 truncate">{book.author}</div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {book.genre}
                    </span>
                    <span className="text-slate-500">{book.year}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface BookReaderProps {
  open: boolean;
  bookId: string | null;
  bellAlert: boolean;
  onPageTurn: (totalPages: number) => void;
  onClose: () => void;
}

function paginateText(text: string, charsPerPage: number): string[] {
  const clean = text.trim();
  if (!clean) return [''];
  const paragraphs = clean.split(/\n{2,}/);
  const pages: string[] = [];
  let buf = '';

  for (const rawP of paragraphs) {
    const p = rawP.trim();
    if (!p) continue;
    const candidate = buf ? `${buf}\n\n${p}` : p;
    if (candidate.length <= charsPerPage || !buf) {
      buf = candidate;
    } else {
      pages.push(buf);
      buf = p;
    }
  }
  if (buf) pages.push(buf);
  return pages.length > 0 ? pages : [''];
}

export default function BookReader({
  open,
  bookId,
  bellAlert,
  onPageTurn,
  onClose,
}: BookReaderProps) {
  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [chapterText, setChapterText] = useState('');
  const [pageIdx, setPageIdx] = useState(0);
  const [fontSize, setFontSize] = useState(17);
  const [tocOpen, setTocOpen] = useState(false);
  const [flipping, setFlipping] = useState<'next' | 'prev' | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!open || !bookId) return;
    let active = true;
    setTocOpen(false);
    loadBookMeta(bookId).then((m) => {
      if (!active || !m) return;
      setMeta(m);
      const saved = loadReadingProgress(bookId);
      const initCh = saved ? Math.min(saved.chapterIndex, Math.max(0, m.chapters.length - 1)) : 0;
      const initPg = saved ? Math.max(0, saved.pageIndex) : 0;
      setChapterIdx(initCh);
      setPageIdx(initPg);
    });
    return () => {
      active = false;
    };
  }, [open, bookId]);

  useEffect(() => {
    if (!open || !bookId || !meta) return;
    const ch = meta.chapters[chapterIdx];
    if (!ch) return;
    let active = true;
    loadBookChapter(bookId, ch.file).then((txt) => {
      if (active) setChapterText(txt);
    });
    return () => {
      active = false;
    };
  }, [open, bookId, meta, chapterIdx]);

  const charsPerPage = Math.max(240, Math.round((isMobile ? 420 : 520) * (17 / fontSize)));
  const pages = useMemo(() => paginateText(chapterText, charsPerPage), [chapterText, charsPerPage]);
  const stepSize = isMobile ? 1 : 2;
  const clampedPageIdx = Math.min(pageIdx, Math.max(0, pages.length - 1));

  useEffect(() => {
    if (!open || !bookId) return;
    saveReadingProgress({
      bookId,
      chapterIndex: chapterIdx,
      pageIndex: clampedPageIdx,
      updatedAt: Date.now(),
    });
  }, [open, bookId, chapterIdx, clampedPageIdx]);

  const triggerFlip = (dir: 'next' | 'prev') => {
    setFlipping(dir);
    window.setTimeout(() => setFlipping(null), 180);
  };

  const goNext = () => {
    if (!meta) return;
    if (clampedPageIdx + stepSize < pages.length) {
      triggerFlip('next');
      setPageIdx(clampedPageIdx + stepSize);
      onPageTurn(Math.max(1, pages.length * meta.chapters.length));
    } else if (chapterIdx + 1 < meta.chapters.length) {
      triggerFlip('next');
      setChapterIdx(chapterIdx + 1);
      setPageIdx(0);
      onPageTurn(Math.max(1, pages.length * meta.chapters.length));
    }
  };

  const goPrev = () => {
    if (!meta) return;
    if (clampedPageIdx - stepSize >= 0) {
      triggerFlip('prev');
      setPageIdx(clampedPageIdx - stepSize);
    } else if (chapterIdx > 0) {
      triggerFlip('prev');
      setChapterIdx(chapterIdx - 1);
      setPageIdx(0);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open || !bookId) return null;

  const renderPageContent = (raw: string | undefined, num: number) => {
    if (!raw) return null;
    const blocks = raw.split(/\n{2,}/);
    return (
      <div className="flex flex-col h-full justify-between">
        <div className="space-y-3 leading-relaxed text-[#2c2219] font-serif" style={{ fontSize }}>
          {blocks.map((blk, i) => {
            const t = blk.trim();
            if (t.startsWith('# ')) {
              return (
                <h3 key={i} className="text-xl font-bold text-[#1d1610] mb-2 border-b border-[#cbb896]/60 pb-1">
                  {t.slice(2)}
                </h3>
              );
            }
            if (t.startsWith('## ')) {
              return (
                <h4 key={i} className="text-base font-bold text-[#3f2f21] mt-3">
                  {t.slice(3)}
                </h4>
              );
            }
            return (
              <p key={i} className="whitespace-pre-line indent-4">
                {t}
              </p>
            );
          })}
        </div>
        <div className="pt-4 text-center text-xs font-serif text-[#8c7358]">
          {num}
        </div>
      </div>
    );
  };

  const chapterMeta = meta?.chapters[chapterIdx];
  const canPrev = clampedPageIdx > 0 || chapterIdx > 0;
  const canNext = Boolean(
    meta && (clampedPageIdx + stepSize < pages.length || chapterIdx + 1 < meta.chapters.length),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-6"
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > 18) {
          if (e.deltaY > 0) goNext();
          else goPrev();
        }
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const dx = endX - touchStartX.current;
        touchStartX.current = null;
        if (dx < -45) goNext();
        else if (dx > 45) goPrev();
      }}
    >
      <div className="w-full max-w-5xl rounded-2xl border border-[#7c6244]/60 bg-[#2b2118] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top toolbar */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#201812] border-b border-[#5b4630]/60 text-[#f1e6d2]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setTocOpen((v) => !v)}
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#d9c3a1] cursor-pointer"
              aria-label="Mundarija"
            >
              <List className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{meta?.title ?? 'Yuklanmoqda...'}</div>
              <div className="text-[11px] text-[#b9a07e] truncate">
                {meta?.author} · {chapterMeta?.title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {bellAlert && (
              <div
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/40 animate-pulse"
                title="Qo'ng'iroq chalindi"
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
            )}
            <button
              type="button"
              onClick={() => setFontSize((f) => Math.max(13, f - 1))}
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#d9c3a1] cursor-pointer"
              aria-label="Shriftni kichraytirish"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono w-7 text-center text-[#d9c3a1]">{fontSize}</span>
            <button
              type="button"
              onClick={() => setFontSize((f) => Math.min(24, f + 1))}
              className="p-1.5 rounded-lg hover:bg-white/10 text-[#d9c3a1] cursor-pointer"
              aria-label="Shriftni kattalashtirish"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 p-1.5 rounded-lg hover:bg-white/10 text-[#e6d6bc] cursor-pointer"
              aria-label="Yopish"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Spread body */}
        <div className="relative flex-1 flex overflow-hidden p-3 sm:p-5 bg-[#3a2c20]">
          {/* Chapter TOC Drawer */}
          {tocOpen && meta && (
            <div className="absolute left-3 top-3 bottom-3 z-20 w-60 rounded-xl bg-[#241b14]/95 border border-[#7c6244]/60 p-3 shadow-xl overflow-y-auto">
              <div className="text-xs uppercase tracking-wider text-[#b9a07e] font-semibold mb-2">
                Boblar
              </div>
              <div className="space-y-1">
                {meta.chapters.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setChapterIdx(idx);
                      setPageIdx(0);
                      setTocOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                      idx === chapterIdx
                        ? 'bg-amber-400/20 text-amber-200 border border-amber-400/40'
                        : 'text-[#e5d5ba] hover:bg-white/10'
                    }`}
                  >
                    {idx + 1}. {ch.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Warm paper book spread */}
          <div
            className={`flex-1 grid ${isMobile ? 'grid-cols-1' : 'grid-cols-2'} rounded-xl overflow-hidden shadow-2xl border border-[#b59d78] transition-transform duration-150 ${
              flipping === 'next' ? '-translate-x-1 scale-[0.995]' : flipping === 'prev' ? 'translate-x-1 scale-[0.995]' : ''
            }`}
            style={{ backgroundColor: '#f6efe0' }}
          >
            <div className="p-6 sm:p-8 min-h-[380px] max-h-[68vh] overflow-y-auto border-r border-[#d5c3a1]">
              {renderPageContent(pages[clampedPageIdx], clampedPageIdx + 1)}
            </div>
            {!isMobile && (
              <div className="p-6 sm:p-8 min-h-[380px] max-h-[68vh] overflow-y-auto bg-gradient-to-r from-[#ede2cb] via-[#f6efe0] to-[#f4ecdc]">
                {pages[clampedPageIdx + 1]
                  ? renderPageContent(pages[clampedPageIdx + 1], clampedPageIdx + 2)
                  : (
                    <div className="h-full flex items-center justify-center text-xs font-serif text-[#9c8266]">
                      Bob tugadi
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>

        {/* Footer nav */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#201812] border-t border-[#5b4630]/60 text-[#e6d6bc]">
          <button
            type="button"
            disabled={!canPrev}
            onClick={goPrev}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-sm cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Oldingi</span>
          </button>
          <span className="text-xs font-serif text-[#c8b290]">
            Bob {chapterIdx + 1}/{meta?.chapters.length ?? 1} · Sahifa {clampedPageIdx + 1}/{pages.length}
          </span>
          <button
            type="button"
            disabled={!canNext}
            onClick={goNext}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30 text-sm cursor-pointer"
          >
            <span>Keyingi</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
