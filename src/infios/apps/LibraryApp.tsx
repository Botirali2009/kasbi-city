import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Search } from 'lucide-react';
import {
  filterCatalog,
  loadBookCatalog,
  loadBookChapter,
  loadBookMeta,
  loadReadingProgress,
  saveReadingProgress,
  type BookIndexEntry,
  type BookMeta,
} from '../../sim/library/catalog';
import type { ThemeMode } from '../core/types';

interface LibraryAppProps {
  theme: ThemeMode;
}

export default function LibraryApp({ theme }: LibraryAppProps) {
  const [books, setBooks] = useState<BookIndexEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('all');
  const [activeMeta, setActiveMeta] = useState<BookMeta | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [chapterText, setChapterText] = useState('');
  const [loadingBook, setLoadingBook] = useState(false);

  const isDark = theme === 'dark';

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const list = await loadBookCatalog();
        if (alive) setBooks(list);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const genres = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => set.add(b.genre));
    return ['all', ...Array.from(set)];
  }, [books]);

  const filtered = useMemo(() => filterCatalog(books, query, genre), [books, query, genre]);

  const openBook = async (bookId: string) => {
    setLoadingBook(true);
    try {
      const meta = await loadBookMeta(bookId);
      if (!meta) return;
      const saved = loadReadingProgress(bookId);
      const idx = saved && saved.chapterIndex < meta.chapters.length ? saved.chapterIndex : 0;
      setActiveMeta(meta);
      setChapterIdx(idx);
      const text = meta.chapters[idx]
        ? await loadBookChapter(bookId, meta.chapters[idx].file)
        : '';
      setChapterText(text);
    } finally {
      setLoadingBook(false);
    }
  };

  const selectChapter = async (idx: number) => {
    if (!activeMeta || !activeMeta.chapters[idx]) return;
    setChapterIdx(idx);
    setLoadingBook(true);
    try {
      const text = await loadBookChapter(activeMeta.id, activeMeta.chapters[idx].file);
      setChapterText(text);
      saveReadingProgress({
        bookId: activeMeta.id,
        chapterIndex: idx,
        pageIndex: 0,
        updatedAt: Date.now(),
      });
    } finally {
      setLoadingBook(false);
    }
  };

  if (activeMeta) {
    return (
      <div className="h-full flex flex-col text-xs">
        <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-100 border-slate-200'}`}>
          <button
            type="button"
            onClick={() => setActiveMeta(null)}
            className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-slate-200'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Katalog</span>
          </button>
          <div className="font-semibold truncate">{activeMeta.title}</div>
          <span className="opacity-65 shrink-0">{activeMeta.author}</span>
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className={`w-52 shrink-0 border-r p-2.5 overflow-y-auto space-y-1 hidden sm:block ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
            <div className="px-2 py-1 font-semibold opacity-65">Boblar</div>
            {activeMeta.chapters.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => void selectChapter(idx)}
                className={`w-full text-left px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  idx === chapterIdx
                    ? 'bg-blue-600/20 text-blue-400 font-semibold'
                    : isDark
                      ? 'hover:bg-white/8'
                      : 'hover:bg-slate-200/70'
                }`}
              >
                {ch.title}
              </button>
            ))}
          </aside>

          <div className="flex-1 overflow-y-auto p-6">
            {loadingBook ? (
              <div className="py-12 text-center opacity-60">Kitob yuklanmoqda...</div>
            ) : (
              <article className="max-w-2xl mx-auto space-y-4">
                <h2 className="text-lg font-bold">
                  {activeMeta.chapters[chapterIdx]?.title}
                </h2>
                <div className="text-sm leading-7 whitespace-pre-wrap select-text opacity-90">
                  {chapterText || 'Matn topilmadi.'}
                </div>
              </article>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col text-xs">
      <div className={`p-3 border-b flex flex-wrap items-center gap-2 ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-100 border-slate-200'}`}>
        <div
          className={`flex-1 min-w-[180px] flex items-center gap-2 px-3 py-1.5 rounded-lg border ${
            isDark ? 'bg-[#050b18] border-white/12' : 'bg-white border-slate-300'
          }`}
        >
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Kitob yoki muallif qidirish..."
            className="w-full bg-transparent focus:outline-none select-text"
          />
        </div>
        <select
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
          className={`px-2.5 py-1.5 rounded-lg border focus:outline-none cursor-pointer ${
            isDark ? 'bg-[#050b18] border-white/12' : 'bg-white border-slate-300'
          }`}
        >
          {genres.map((g) => (
            <option key={g} value={g}>
              {g === 'all' ? 'Barcha janrlar' : g}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="py-12 text-center opacity-60">Katalog yuklanmoqda...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center opacity-60">Kitoblar topilmadi</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => void openBook(b.id)}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer flex gap-3 ${
                  isDark
                    ? 'bg-white/[0.03] border-white/10 hover:border-blue-400/50'
                    : 'bg-slate-50 border-slate-200 hover:border-blue-400'
                }`}
              >
                <div
                  className="w-10 h-14 rounded-md shrink-0 flex items-center justify-center text-white"
                  style={{ backgroundColor: b.accentColor || '#1e40af' }}
                >
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[13px] line-clamp-2">{b.title}</div>
                  <div className="opacity-70 mt-1 truncate">{b.author}</div>
                  <div className="opacity-55 mt-1 text-[11px]">
                    {b.genre} · {b.chapters} bob
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
