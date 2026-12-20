import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Download,
  ExternalLink,
  Globe,
  GraduationCap,
  History,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RotateCw,
  Save,
  X,
} from 'lucide-react';
import { EXTERNAL_SHORTCUTS } from '../core/gameBridge';
import type {
  AppLaunchPayload,
  BrowserBookmark,
  BrowserDownloadEntry,
  BrowserHistoryEntry,
  ThemeMode,
} from '../core/types';
import {
  addBrowserDownload,
  addBrowserHistory,
  clearBrowserHistory,
  formatBytes,
  loadBrowserBookmarks,
  loadBrowserDownloads,
  loadBrowserHistory,
  pcScope,
  saveBrowserBookmarks,
  vfsWriteFile,
} from '../storage/vfs';

interface BrowserAppProps {
  pcId: string;
  theme: ThemeMode;
  launchPayload?: AppLaunchPayload;
  launchSeq?: number;
  onNotify: (title: string, msg: string, category?: 'tarmoq' | 'fayl') => void;
}

type TabMode = 'home' | 'web' | 'infinity-info' | 'sielta-info' | 'internal-help' | 'internal-notfound';

interface BrowserTab {
  id: string;
  title: string;
  url: string;
  mode: TabMode;
  historyStack: string[];
  historyPos: number;
  reloadKey: number;
  loading: boolean;
}

function normalizeUrlInput(raw: string): string {
  const s = raw.trim();
  if (!s) return 'infios://bosh';
  if (/^infios:\/\//i.test(s)) return s.toLowerCase();
  if (/^https?:\/\//i.test(s)) return s;
  if (s.includes('.') && !s.includes(' ')) return `https://${s}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(s)}`;
}

function resolveModeForUrl(url: string, override?: TabMode): TabMode {
  if (override) return override;
  if (url.startsWith('infios://')) {
    if (url === 'infios://bosh' || url === 'infios://') return 'home';
    if (url === 'infios://yordam') return 'internal-help';
    return 'internal-notfound';
  }
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'sielta.uz') return 'sielta-info';
  } catch {
    return 'internal-notfound';
  }
  return 'web';
}

export default function BrowserApp({
  pcId,
  theme,
  launchPayload,
  launchSeq,
  onNotify,
}: BrowserAppProps) {
  const scope = pcScope(pcId);
  const [tabs, setTabs] = useState<BrowserTab[]>([
    {
      id: 'b-1',
      title: 'Yangi sahifa',
      url: 'infios://bosh',
      mode: 'home',
      historyStack: ['infios://bosh'],
      historyPos: 0,
      reloadKey: 0,
      loading: false,
    },
  ]);
  const [activeTabId, setActiveTabId] = useState('b-1');
  const [addressInput, setAddressInput] = useState('infios://bosh');
  const [tabSeq, setTabSeq] = useState(2);
  const [bookmarks, setBookmarks] = useState<BrowserBookmark[]>([]);
  const [history, setHistory] = useState<BrowserHistoryEntry[]>([]);
  const [downloads, setDownloads] = useState<BrowserDownloadEntry[]>([]);
  const [panel, setPanel] = useState<'none' | 'bookmarks' | 'history' | 'downloads'>('none');
  const [fullscreen, setFullscreen] = useState(false);

  const isDark = theme === 'dark';
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  useEffect(() => {
    void (async () => {
      const [bm, hi, dl] = await Promise.all([
        loadBrowserBookmarks(),
        loadBrowserHistory(),
        loadBrowserDownloads(),
      ]);
      setBookmarks(bm);
      setHistory(hi);
      setDownloads(dl);
    })();
  }, []);

  const navigateTab = (
    tabId: string,
    rawUrl: string,
    title?: string,
    modeOverride?: TabMode,
  ) => {
    const url = normalizeUrlInput(rawUrl);
    const mode = resolveModeForUrl(url, modeOverride);
    const finalTitle =
      title ??
      (mode === 'home'
        ? 'Yangi sahifa'
        : mode === 'internal-help'
          ? 'Yordam'
          : mode === 'internal-notfound'
            ? 'Sahifa topilmadi'
            : mode === 'sielta-info'
              ? 'SIELTA'
              : url.replace(/^https?:\/\//i, '').split('/')[0]);

    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        const nextStack = [...t.historyStack.slice(0, t.historyPos + 1), url];
        return {
          ...t,
          url,
          title: finalTitle,
          mode,
          historyStack: nextStack,
          historyPos: nextStack.length - 1,
          reloadKey: t.reloadKey + 1,
          loading: mode === 'web',
        };
      }),
    );
    setAddressInput(url);

    if (mode === 'web' || mode === 'infinity-info' || mode === 'sielta-info') {
      void addBrowserHistory(finalTitle, url).then(setHistory);
    }
  };

  useEffect(() => {
    if (!launchPayload?.browserUrl) return;
    navigateTab(
      activeTabId,
      launchPayload.browserUrl,
      launchPayload.browserTitle,
      launchPayload.browserMode,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchPayload?.browserUrl, launchPayload?.browserMode, launchSeq]);

  const handleToggleBookmark = async () => {
    if (activeTab.url.startsWith('infios://')) return;
    const exists = bookmarks.some((b) => b.url === activeTab.url);
    const next = exists
      ? bookmarks.filter((b) => b.url !== activeTab.url)
      : [...bookmarks, { id: `bm-${Date.now()}`, title: activeTab.title, url: activeTab.url }];
    setBookmarks(next);
    await saveBrowserBookmarks(next);
    onNotify(exists ? 'Xatcho‘p o‘chirildi' : 'Xatcho‘p qo‘shildi', activeTab.title, 'tarmoq');
  };

  const handleSaveSnapshot = async () => {
    if (activeTab.url.startsWith('infios://')) return;
    const safeName = `${activeTab.title.replace(/[^a-z0-9_-]/gi, '_')}_${Date.now()}.txt`;
    const savedPath = `/home/student/Yuklamalar/${safeName}`;
    const body = `INFI Browser yozuvi\nSarlavha: ${activeTab.title}\nManzil: ${activeTab.url}\nSana: ${new Date().toLocaleString('uz-UZ')}\n`;
    await vfsWriteFile(scope, savedPath, body);
    const next = await addBrowserDownload({
      id: `dl-${Date.now()}`,
      name: safeName,
      url: activeTab.url,
      savedPath,
      size: new TextEncoder().encode(body).length,
      downloadedAt: Date.now(),
    });
    setDownloads(next);
    onNotify('Yuklab olindi', savedPath, 'fayl');
  };

  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);
  const barClass = isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-100 border-slate-200';
  const btnHover = isDark ? 'hover:bg-white/10' : 'hover:bg-slate-200';

  return (
    <div
      className={`h-full w-full flex flex-col text-xs ${fullscreen ? 'fixed inset-0 z-[130]' : ''} ${
        isDark ? 'bg-[#060c19] text-slate-100' : 'bg-white text-slate-900'
      }`}
    >
      {/* Tab bar */}
      <div className={`h-8 px-2 border-b flex items-center gap-1 overflow-x-auto shrink-0 ${barClass}`}>
        {tabs.map((t) => (
          <div
            key={t.id}
            onClick={() => {
              setActiveTabId(t.id);
              setAddressInput(t.url);
            }}
            className={`h-6 px-2.5 rounded-md flex items-center gap-1.5 cursor-pointer max-w-[180px] shrink-0 ${
              t.id === activeTabId
                ? isDark
                  ? 'bg-[#0f1c36] text-white'
                  : 'bg-white text-slate-900 shadow-sm'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Globe className="w-3 h-3 text-blue-400 shrink-0" />
            <span className="truncate">{t.title}</span>
            {tabs.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = tabs.filter((x) => x.id !== t.id);
                  setTabs(next);
                  if (activeTabId === t.id) {
                    setActiveTabId(next[0].id);
                    setAddressInput(next[0].url);
                  }
                }}
                className="hover:text-rose-400 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            const nt: BrowserTab = {
              id: `b-${tabSeq}`,
              title: 'Yangi sahifa',
              url: 'infios://bosh',
              mode: 'home',
              historyStack: ['infios://bosh'],
              historyPos: 0,
              reloadKey: 0,
              loading: false,
            };
            setTabSeq((n) => n + 1);
            setTabs((prev) => [...prev, nt]);
            setActiveTabId(nt.id);
            setAddressInput(nt.url);
          }}
          className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${btnHover}`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Compact Address Bar with built-in external link & save */}
      <div className={`px-2 py-1.5 border-b flex items-center gap-1 shrink-0 ${barClass}`}>
        <button
          type="button"
          disabled={activeTab.historyPos <= 0}
          onClick={() => {
            const nextPos = activeTab.historyPos - 1;
            const u = activeTab.historyStack[nextPos];
            const mode = resolveModeForUrl(u);
            setTabs((prev) =>
              prev.map((t) =>
                t.id === activeTab.id
                  ? { ...t, url: u, mode, historyPos: nextPos, loading: mode === 'web' }
                  : t,
              ),
            );
            setAddressInput(u);
          }}
          className={`p-1.5 rounded-lg disabled:opacity-30 cursor-pointer ${btnHover}`}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={activeTab.historyPos >= activeTab.historyStack.length - 1}
          onClick={() => {
            const nextPos = activeTab.historyPos + 1;
            const u = activeTab.historyStack[nextPos];
            const mode = resolveModeForUrl(u);
            setTabs((prev) =>
              prev.map((t) =>
                t.id === activeTab.id
                  ? { ...t, url: u, mode, historyPos: nextPos, loading: mode === 'web' }
                  : t,
              ),
            );
            setAddressInput(u);
          }}
          className={`p-1.5 rounded-lg disabled:opacity-30 cursor-pointer ${btnHover}`}
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            setTabs((prev) =>
              prev.map((t) =>
                t.id === activeTab.id
                  ? { ...t, reloadKey: t.reloadKey + 1, loading: t.mode === 'web' }
                  : t,
              ),
            )
          }
          className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>

        <form
          className="flex-1 min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            navigateTab(activeTab.id, addressInput);
          }}
        >
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="Manzil yoki qidiruv..."
            className={`w-full px-3 py-1 rounded-lg border select-text focus:outline-none ${
              isDark
                ? 'bg-[#050b18] border-white/12 focus:border-blue-400'
                : 'bg-white border-slate-300 focus:border-blue-500'
            }`}
          />
        </form>

        {!activeTab.url.startsWith('infios://') && (
          <>
            <a
              href={activeTab.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Tashqi brauzerda ochish"
              className={`p-1.5 rounded-lg text-blue-400 ${btnHover}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => void handleSaveSnapshot()}
              title="Havolani Yuklamalarga saqlash"
              className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
            >
              <Save className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => void handleToggleBookmark()}
          title="Xatcho‘p"
          className={`p-1.5 rounded-lg cursor-pointer ${isBookmarked ? 'text-amber-400' : ''} ${btnHover}`}
        >
          <Bookmark className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setPanel((p) => (p === 'bookmarks' ? 'none' : 'bookmarks'))}
          title="Xatcho‘plar"
          className={`px-2 py-1 rounded-lg cursor-pointer ${panel === 'bookmarks' ? 'bg-blue-600/20 text-blue-400' : btnHover}`}
        >
          Saytlar
        </button>
        <button
          type="button"
          onClick={() => setPanel((p) => (p === 'history' ? 'none' : 'history'))}
          title="Tarix"
          className={`p-1.5 rounded-lg cursor-pointer ${panel === 'history' ? 'bg-blue-600/20 text-blue-400' : btnHover}`}
        >
          <History className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setPanel((p) => (p === 'downloads' ? 'none' : 'downloads'))}
          title="Yuklamalar"
          className={`p-1.5 rounded-lg cursor-pointer ${panel === 'downloads' ? 'bg-blue-600/20 text-blue-400' : btnHover}`}
        >
          <Download className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          title="To‘liq ekran"
          className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
        >
          {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
          {activeTab.mode === 'home' && (
            <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center gap-6">
              <div className="text-center">
                <h2 className="text-2xl font-bold tracking-tight">INFI Browser</h2>
                <p className="text-xs opacity-65 mt-1">
                  Tezkor manzillar va xavfsiz tashqi brauzer havolalari
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg">
                <button
                  type="button"
                  onClick={() =>
                    navigateTab(
                      activeTab.id,
                      EXTERNAL_SHORTCUTS.sielta.url,
                      EXTERNAL_SHORTCUTS.sielta.title,
                      'sielta-info',
                    )
                  }
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-[#0b152a] border-white/10 hover:border-blue-400/50'
                      : 'bg-slate-50 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  <div className="text-sm font-bold text-blue-400">SIELTA</div>
                  <div className="text-xs opacity-70 mt-1">sielta.uz ta’lim platformasi</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigateTab(
                      activeTab.id,
                      EXTERNAL_SHORTCUTS.infinityGames.url,
                      EXTERNAL_SHORTCUTS.infinityGames.title,
                      'web',
                    )
                  }
                  className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-[#0b152a] border-white/10 hover:border-blue-400/50'
                      : 'bg-slate-50 border-slate-200 hover:border-blue-400'
                  }`}
                >
                  <div className="text-sm font-bold text-sky-400">INFINITY GAMES</div>
                  <div className="text-xs opacity-70 mt-1">O‘yin portali</div>
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigateTab(activeTab.id, 'infios://yordam', 'Yordam', 'internal-help')}
                className="text-xs opacity-60 hover:opacity-100 underline cursor-pointer"
              >
                Ichki sahifalar haqida (infios://yordam)
              </button>
            </div>
          )}

          {activeTab.mode === 'internal-help' && (
            <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
              <div className={`w-full max-w-lg rounded-2xl border p-6 space-y-3 ${isDark ? 'bg-[#0b152a] border-white/12' : 'bg-slate-50 border-slate-200'}`}>
                <h3 className="text-base font-bold">INFI Browser ichki manzillari</h3>
                <ul className="space-y-2 text-xs opacity-85 leading-relaxed">
                  <li><span className="font-mono-data text-blue-400">infios://bosh</span> — Bosh sahifa</li>
                  <li><span className="font-mono-data text-blue-400">infios://yordam</span> — Ushbu qo‘llanma</li>
                </ul>
                <p className="text-xs opacity-65 pt-2">
                  Haqiqiy saytlarni ochish uchun to‘liq manzilni yozing (masalan: wikipedia.org) yoki
                  yuqoridagi o‘ng burchakdagi tugma bilan asosiy brauzerda oching.
                </p>
              </div>
            </div>
          )}

          {activeTab.mode === 'internal-notfound' && (
            <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
              <div className={`w-full max-w-md rounded-2xl border p-6 text-center space-y-4 ${isDark ? 'bg-[#0b152a] border-white/12' : 'bg-slate-50 border-slate-200'}`}>
                <Globe className="w-10 h-10 text-blue-400 mx-auto opacity-80" />
                <div>
                  <h3 className="text-base font-bold">Ichki sahifa topilmadi</h3>
                  <p className="text-xs opacity-70 font-mono-data mt-1 break-all">{activeTab.url}</p>
                </div>
                <p className="text-xs opacity-75">
                  Bu ichki <span className="font-mono-data">infios://</span> manzil mavjud emas.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTab(activeTab.id, 'infios://bosh', 'Yangi sahifa', 'home')}
                  className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                >
                  Bosh sahifaga qaytish
                </button>
              </div>
            </div>
          )}

          {activeTab.mode === 'sielta-info' && (
            <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
              <div className={`w-full max-w-lg rounded-2xl border p-6 space-y-4 ${isDark ? 'bg-[#0b152a] border-white/12' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-sky-600/20 text-sky-400 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">SIELTA</h3>
                    <p className="text-xs opacity-70 font-mono-data break-all">
                      {EXTERNAL_SHORTCUTS.sielta.url}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed opacity-85">
                  <span className="font-semibold">sielta.uz</span> sayti xavfsizlik cheklovi
                  (X-Frame-Options) sababli o‘yin ichidagi oynada ochishga ruxsat bermaydi.
                  Platformadan to‘liq foydalanish uchun uni yangi brauzer oynasida oching.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={EXTERNAL_SHORTCUTS.sielta.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>SIELTA saytini ochish</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      navigateTab(
                        activeTab.id,
                        EXTERNAL_SHORTCUTS.sielta.url,
                        EXTERNAL_SHORTCUTS.sielta.title,
                        'web',
                      )
                    }
                    className={`h-9 px-4 rounded-xl font-medium cursor-pointer ${
                      isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-200 hover:bg-slate-300'
                    }`}
                  >
                    Baribir ichki oynada sinash
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab.mode === 'infinity-info' && (
            <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
              <div className={`w-full max-w-lg rounded-2xl border p-6 space-y-4 ${isDark ? 'bg-[#0b152a] border-white/12' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center shrink-0">
                    <Globe className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">INFINITY GAMES</h3>
                    <p className="text-xs opacity-70 font-mono-data break-all">
                      {EXTERNAL_SHORTCUTS.infinityGames.url}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed opacity-85">
                  Bu tashqi veb-ilova (PWA). Virtual brauzer ichida uni o‘ynash mumkin, biroq
                  qurilmaga PWA sifatida o‘rnatish faqat asosiy brauzerda ishlaydi.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      navigateTab(
                        activeTab.id,
                        EXTERNAL_SHORTCUTS.infinityGames.url,
                        EXTERNAL_SHORTCUTS.infinityGames.title,
                        'web',
                      )
                    }
                    className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                  >
                    Shu yerda ochish
                  </button>
                  <a
                    href={EXTERNAL_SHORTCUTS.infinityGames.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`h-9 px-4 rounded-xl font-medium inline-flex items-center gap-2 ${
                      isDark ? 'bg-white/10 hover:bg-white/15' : 'bg-slate-200 hover:bg-slate-300'
                    }`}
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Asosiy brauzerda ochish</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {activeTab.mode === 'web' && (
            <div className="flex-1 w-full h-full relative min-h-0">
              {activeTab.loading && (
                <div
                  className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 ${
                    isDark ? 'bg-[#060c19] text-slate-300' : 'bg-white text-slate-700'
                  }`}
                >
                  <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
                  <span className="text-xs opacity-80">Sahifa yuklanmoqda...</span>
                </div>
              )}
              <iframe
                key={`${activeTab.id}-${activeTab.reloadKey}`}
                src={activeTab.url}
                title={activeTab.title}
                onLoad={() =>
                  setTabs((prev) =>
                    prev.map((t) => (t.id === activeTab.id ? { ...t, loading: false } : t)),
                  )
                }
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                referrerPolicy="no-referrer"
                className="w-full h-full block border-0 bg-[#0b152a]"
              />
            </div>
          )}
        </div>

        {/* Right Drawer Panel */}
        {panel !== 'none' && (
          <aside className={`w-64 shrink-0 border-l p-3 overflow-y-auto space-y-2 ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold">
                {panel === 'bookmarks'
                  ? 'Xatcho‘plar'
                  : panel === 'history'
                    ? 'Tarix'
                    : 'Yuklamalar'}
              </span>
              <button type="button" onClick={() => setPanel('none')} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {panel === 'bookmarks' &&
              bookmarks.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => navigateTab(activeTab.id, b.url, b.title)}
                  className={`w-full p-2 rounded-lg text-left cursor-pointer ${btnHover}`}
                >
                  <div className="font-semibold truncate">{b.title}</div>
                  <div className="text-[11px] opacity-60 truncate">{b.url}</div>
                </button>
              ))}

            {panel === 'history' && (
              <>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await clearBrowserHistory();
                      setHistory([]);
                    }}
                    className="text-[11px] text-rose-400 underline cursor-pointer mb-1"
                  >
                    Tarixni tozalash
                  </button>
                )}
                {history.length === 0 ? (
                  <div className="opacity-60 py-6 text-center">Tarix bo‘sh</div>
                ) : (
                  history.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => navigateTab(activeTab.id, h.url, h.title)}
                      className={`w-full p-2 rounded-lg text-left cursor-pointer ${btnHover}`}
                    >
                      <div className="font-medium truncate">{h.title}</div>
                      <div className="text-[11px] opacity-60 truncate">{h.url}</div>
                    </button>
                  ))
                )}
              </>
            )}

            {panel === 'downloads' &&
              (downloads.length === 0 ? (
                <div className="opacity-60 py-6 text-center">Yuklamalar yo‘q</div>
              ) : (
                downloads.map((d) => (
                  <div key={d.id} className={`p-2 rounded-lg border ${isDark ? 'border-white/10' : 'border-slate-200'}`}>
                    <div className="font-medium truncate">{d.name}</div>
                    <div className="text-[11px] opacity-60 font-mono-data">
                      {formatBytes(d.size)} · {d.savedPath}
                    </div>
                  </div>
                ))
              ))}
          </aside>
        )}
      </div>
    </div>
  );
}
