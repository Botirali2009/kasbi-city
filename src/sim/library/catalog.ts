export interface BookIndexEntry {
  id: string;
  title: string;
  author: string;
  genre: string;
  year: string;
  shelfIndex: number;
  accentColor: string;
  stripeColor: string;
  chapters: number;
}

export interface BookChapterMeta {
  id: string;
  title: string;
  file: string;
}

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  genre: string;
  year: string;
  summary: string;
  source: string;
  chapters: BookChapterMeta[];
}

export interface ReadingProgress {
  bookId: string;
  chapterIndex: number;
  pageIndex: number;
  updatedAt: number;
}

const PROGRESS_KEY = 'kasbi_school_reading_progress_v1';

let cachedIndex: BookIndexEntry[] | null = null;
const cachedMeta = new Map<string, BookMeta>();
const cachedChapters = new Map<string, string>();

export async function loadBookCatalog(): Promise<BookIndexEntry[]> {
  if (cachedIndex) return cachedIndex;
  const res = await fetch('/books/index.json');
  if (!res.ok) return [];
  const data = (await res.json()) as { books?: BookIndexEntry[] };
  cachedIndex = Array.isArray(data.books) ? data.books : [];
  return cachedIndex;
}

export async function loadBookMeta(bookId: string): Promise<BookMeta | null> {
  const hit = cachedMeta.get(bookId);
  if (hit) return hit;
  const res = await fetch(`/books/${encodeURIComponent(bookId)}/meta.json`);
  if (!res.ok) return null;
  const data = (await res.json()) as BookMeta;
  cachedMeta.set(bookId, data);
  return data;
}

export async function loadBookChapter(bookId: string, file: string): Promise<string> {
  const key = `${bookId}:${file}`;
  const hit = cachedChapters.get(key);
  if (hit !== undefined) return hit;
  const res = await fetch(`/books/${encodeURIComponent(bookId)}/${encodeURIComponent(file)}`);
  if (!res.ok) return '';
  const text = await res.text();
  cachedChapters.set(key, text);
  return text;
}

export function filterCatalog(
  books: BookIndexEntry[],
  query: string,
  genre?: string,
  shelfIndex?: number,
): BookIndexEntry[] {
  const q = query.trim().toLowerCase();
  return books.filter((b) => {
    if (typeof shelfIndex === 'number' && shelfIndex >= 0 && shelfIndex < 4 && b.shelfIndex !== shelfIndex) {
      return false;
    }
    if (genre && genre !== 'all' && b.genre !== genre) return false;
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      b.genre.toLowerCase().includes(q)
    );
  });
}

export function saveReadingProgress(progress: ReadingProgress): void {
  try {
    const map = readAllProgress();
    map[progress.bookId] = progress;
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadReadingProgress(bookId: string): ReadingProgress | null {
  try {
    const map = readAllProgress();
    return map[bookId] ?? null;
  } catch {
    return null;
  }
}

function readAllProgress(): Record<string, ReadingProgress> {
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ReadingProgress>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}
