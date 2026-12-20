import { useCallback, useEffect, useState } from 'react';
import {
  ChevronRight,
  ClipboardPaste,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Home,
  LayoutGrid,
  List,
  Network,
  Pencil,
  RefreshCw,
  Scissors,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppId, AppLaunchPayload, ThemeMode, VfsNode } from '../core/types';
import {
  formatBytes,
  getParentPath,
  joinPath,
  pcScope,
  vfsCopy,
  vfsDelete,
  vfsListDir,
  vfsMkdir,
  vfsMove,
  vfsRename,
  vfsSearch,
  vfsWriteFile,
} from '../storage/vfs';

interface FilesAppProps {
  pcId: string;
  theme: ThemeMode;
  launchPayload?: AppLaunchPayload;
  launchSeq?: number;
  onOpenApp: (appId: AppId, payload?: AppLaunchPayload) => void;
  onNotify: (title: string, msg: string, category?: 'fayl' | 'tizim') => void;
}

export default function FilesApp({
  pcId,
  theme,
  launchPayload,
  launchSeq,
  onOpenApp,
  onNotify,
}: FilesAppProps) {
  const localScope = pcScope(pcId);
  const [scope, setScope] = useState<string>(localScope);
  const [cwd, setCwd] = useState<string>('/home/student');
  const [items, setItems] = useState<VfsNode[]>([]);
  const [selected, setSelected] = useState<VfsNode | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; scope: string; node: VfsNode } | null>(null);
  const [promptState, setPromptState] = useState<
    | { kind: 'mkdir' }
    | { kind: 'file' }
    | { kind: 'rename'; node: VfsNode }
    | { kind: 'delete'; node: VfsNode }
    | null
  >(null);
  const [promptInput, setPromptInput] = useState('');

  const isDark = theme === 'dark';

  const loadDir = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = searchQuery.trim()
        ? await vfsSearch(scope, searchQuery)
        : await vfsListDir(scope, cwd);
      setItems(list);
      setSelected((prev) => (prev ? list.find((i) => i.id === prev.id) ?? null : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Papkani o‘qishda xato');
    } finally {
      setLoading(false);
    }
  }, [scope, cwd, searchQuery]);

  useEffect(() => {
    void loadDir();
  }, [loadDir]);

  useEffect(() => {
    if (launchPayload?.openPath) {
      setScope(localScope);
      setSearchQuery('');
      setCwd(launchPayload.openPath);
    }
  }, [launchPayload, launchSeq, localScope]);

  const openNode = (node: VfsNode) => {
    if (node.type === 'folder') {
      setSearchQuery('');
      setCwd(node.path);
      return;
    }
    const low = node.name.toLowerCase();
    if (low.endsWith('.js') || low.endsWith('.ts') || low.endsWith('.json')) {
      onOpenApp('code', { openPath: node.path });
    } else if (low.endsWith('.infi')) {
      onOpenApp('terminal', { runScript: node.path });
    } else {
      onOpenApp('notes', { notePath: node.path });
    }
  };

  const handleConfirmPrompt = async () => {
    if (!promptState) return;
    try {
      if (promptState.kind === 'mkdir') {
        const name = promptInput.trim();
        if (!name) return;
        await vfsMkdir(scope, joinPath(cwd, name));
        onNotify('Papka yaratildi', `${name} qo‘shildi`, 'fayl');
      } else if (promptState.kind === 'file') {
        const name = promptInput.trim();
        if (!name) return;
        await vfsWriteFile(scope, joinPath(cwd, name), '');
        onNotify('Fayl yaratildi', `${name} yaratildi`, 'fayl');
      } else if (promptState.kind === 'rename') {
        const name = promptInput.trim();
        if (!name) return;
        await vfsRename(scope, promptState.node.path, name);
        onNotify('Nomi o‘zgartirildi', `${promptState.node.name} -> ${name}`, 'fayl');
      } else if (promptState.kind === 'delete') {
        await vfsDelete(scope, promptState.node.path);
        setSelected(null);
        onNotify('O‘chirildi', `${promptState.node.name} o‘chirildi`, 'fayl');
      }
      setPromptState(null);
      setPromptInput('');
      await loadDir();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Amal bajarilmadi');
    }
  };

  const handlePaste = async () => {
    if (!clipboard) return;
    if (clipboard.scope !== scope) {
      setError('Hozircha nusxalash faqat bir xil xotira bo‘limida (mahalliy yoki tarmoq) ishlaydi.');
      return;
    }
    try {
      const target = joinPath(cwd, clipboard.node.name);
      if (clipboard.mode === 'copy') {
        await vfsCopy(scope, clipboard.node.path, cwd);
        onNotify('Nusxalandi', clipboard.node.name, 'fayl');
      } else {
        await vfsMove(scope, clipboard.node.path, target);
        setClipboard(null);
        onNotify('Ko‘chirildi', clipboard.node.name, 'fayl');
      }
      await loadDir();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Joylashtirib bo‘lmadi');
    }
  };

  const breadcrumbs = cwd === '/' ? [] : cwd.split('/').filter(Boolean);

  const sidebarItems = [
    { label: 'Bosh papka', scope: localScope, path: '/home/student', icon: Home },
    { label: 'Hujjatlar', scope: localScope, path: '/home/student/Hujjatlar', icon: Folder },
    { label: 'Eslatmalar', scope: localScope, path: '/home/student/Eslatmalar', icon: Folder },
    { label: 'Dasturlar', scope: localScope, path: '/home/student/Dasturlar', icon: Folder },
    { label: 'Skriptlar', scope: localScope, path: '/home/student/Skriptlar', icon: Folder },
    { label: 'Yuklamalar', scope: localScope, path: '/home/student/Yuklamalar', icon: Folder },
    { label: 'Ildiz (/)', scope: localScope, path: '/', icon: HardDrive },
    { label: 'Maktab tarmog‘i', scope: 'net', path: '/', icon: Network },
  ];

  const surfaceMuted = isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200';
  const btnHover = isDark ? 'hover:bg-white/10' : 'hover:bg-slate-200/80';

  return (
    <div className="flex h-full text-xs">
      {/* Sidebar */}
      <aside className={`w-48 shrink-0 border-r p-2.5 space-y-1 overflow-y-auto hidden sm:block ${surfaceMuted}`}>
        <div className={`px-2 py-1 text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          Manzillar
        </div>
        {sidebarItems.map((it) => {
          const Icon = it.icon;
          const active = scope === it.scope && cwd === it.path && !searchQuery;
          return (
            <button
              key={`${it.scope}:${it.path}`}
              type="button"
              onClick={() => {
                setScope(it.scope);
                setCwd(it.path);
                setSearchQuery('');
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-blue-600/20 text-blue-400 font-semibold'
                  : `${btnHover} ${isDark ? 'text-slate-300' : 'text-slate-700'}`
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{it.label}</span>
            </button>
          );
        })}
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Toolbar */}
        <div className={`px-3 py-2 border-b flex flex-wrap items-center gap-2 ${surfaceMuted}`}>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setPromptState({ kind: 'mkdir' });
                setPromptInput('');
              }}
              title="Yangi papka"
              className={`px-2 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer ${btnHover}`}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Papka</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPromptState({ kind: 'file' });
                setPromptInput('');
              }}
              title="Yangi fayl"
              className={`px-2 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer ${btnHover}`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Fayl</span>
            </button>
            {selected && (
              <>
                <button
                  type="button"
                  onClick={() => setClipboard({ mode: 'copy', scope, node: selected })}
                  title="Nusxalash"
                  className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setClipboard({ mode: 'cut', scope, node: selected })}
                  title="Qirqish / Ko‘chirish"
                  className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPromptState({ kind: 'rename', node: selected });
                    setPromptInput(selected.name);
                  }}
                  title="Nomini o‘zgartirish"
                  className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPromptState({ kind: 'delete', node: selected })}
                  title="O‘chirish"
                  className="p-1.5 rounded-lg hover:bg-rose-600/20 text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {clipboard && (
              <button
                type="button"
                onClick={handlePaste}
                title="Joylashtirish"
                className="px-2 py-1.5 rounded-lg bg-blue-600/20 text-blue-400 flex items-center gap-1 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>Joylashtirish</span>
              </button>
            )}
          </div>

          <div className="flex-1 min-w-[140px] flex items-center gap-2 ml-auto">
            <div
              className={`flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                isDark ? 'bg-[#050b18] border-white/10' : 'bg-white border-slate-300'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Fayllardan qidirish..."
                className="w-full bg-transparent focus:outline-none select-text"
              />
            </div>
            <button
              type="button"
              onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
              title="Ko‘rinish"
              className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
            >
              {viewMode === 'list' ? <LayoutGrid className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => void loadDir()}
              title="Yangilash"
              className={`p-1.5 rounded-lg cursor-pointer ${btnHover}`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className={`px-3 py-1.5 border-b flex items-center gap-1 overflow-x-auto ${isDark ? 'border-white/8 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCwd('/');
            }}
            className={`px-1.5 py-0.5 rounded cursor-pointer font-semibold ${btnHover}`}
          >
            {scope === 'net' ? 'tarmoq:' : 'pc:'}/
          </button>
          {breadcrumbs.map((part, idx) => {
            const p = `/${breadcrumbs.slice(0, idx + 1).join('/')}`;
            return (
              <div key={p} className="flex items-center gap-1 shrink-0">
                <ChevronRight className="w-3 h-3 opacity-50" />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCwd(p);
                  }}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${btnHover}`}
                >
                  {part}
                </button>
              </div>
            );
          })}
          {cwd !== '/' && !searchQuery && (
            <button
              type="button"
              onClick={() => setCwd(getParentPath(cwd))}
              className={`ml-auto text-[11px] px-2 py-0.5 rounded cursor-pointer ${btnHover}`}
            >
              Yuqoriga
            </button>
          )}
        </div>

        {error && (
          <div className="mx-3 mt-2 px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="underline cursor-pointer">
              Yopish
            </button>
          </div>
        )}

        {/* Inline action prompt */}
        {promptState && (
          <div className={`mx-3 mt-2 p-2.5 rounded-xl border flex flex-wrap items-center gap-2 ${isDark ? 'bg-[#0f1a33] border-blue-400/30' : 'bg-blue-50 border-blue-200'}`}>
            <span className="font-semibold">
              {promptState.kind === 'mkdir'
                ? 'Yangi papka nomi:'
                : promptState.kind === 'file'
                  ? 'Yangi fayl nomi:'
                  : promptState.kind === 'rename'
                    ? 'Yangi nom:'
                    : `“${promptState.node.name}” o‘chirilsinmi?`}
            </span>
            {promptState.kind !== 'delete' && (
              <input
                type="text"
                autoFocus
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleConfirmPrompt();
                  if (e.key === 'Escape') setPromptState(null);
                }}
                className={`flex-1 min-w-[140px] px-2.5 py-1 rounded-lg border select-text focus:outline-none ${
                  isDark ? 'bg-[#050b18] border-white/15' : 'bg-white border-slate-300'
                }`}
              />
            )}
            <button
              type="button"
              onClick={() => void handleConfirmPrompt()}
              className={`px-3 py-1 rounded-lg font-semibold text-white cursor-pointer ${
                promptState.kind === 'delete' ? 'bg-rose-600 hover:bg-rose-500' : 'bg-blue-600 hover:bg-blue-500'
              }`}
            >
              {promptState.kind === 'delete' ? 'O‘chirish' : 'Tasdiqlash'}
            </button>
            <button
              type="button"
              onClick={() => setPromptState(null)}
              className={`px-2.5 py-1 rounded-lg cursor-pointer ${btnHover}`}
            >
              Bekor qilish
            </button>
          </div>
        )}

        {/* File listing + metadata */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3">
            {loading ? (
              <div className="py-12 text-center opacity-60">Yuklanmoqda...</div>
            ) : items.length === 0 ? (
              <div className="py-12 text-center opacity-60">
                {searchQuery ? 'Qidiruv bo‘yicha natija topilmadi.' : 'Bu papka bo‘sh.'}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                {items.map((node) => {
                  const isSel = selected?.id === node.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelected(node)}
                      onDoubleClick={() => openNode(node)}
                      className={`p-3 rounded-xl flex flex-col items-center gap-2 text-center transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-blue-600/20 ring-1 ring-blue-400/50'
                          : btnHover
                      }`}
                    >
                      {node.type === 'folder' ? (
                        <Folder className="w-9 h-9 text-blue-400" />
                      ) : (
                        <FileText className="w-9 h-9 text-sky-400" />
                      )}
                      <span className="w-full truncate font-medium">{node.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {items.map((node) => {
                  const isSel = selected?.id === node.id;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelected(node)}
                      onDoubleClick={() => openNode(node)}
                      className={`w-full h-10 px-2.5 rounded-lg flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-blue-600/20 ring-1 ring-blue-400/40'
                          : btnHover
                      }`}
                    >
                      {node.type === 'folder' ? (
                        <Folder className="w-4 h-4 text-blue-400 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                      )}
                      <span className="flex-1 truncate font-medium">{node.name}</span>
                      <span className={`hidden md:inline font-mono-data text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {node.type === 'folder' ? 'Papka' : formatBytes(node.size)}
                      </span>
                      <span className={`hidden sm:inline font-mono-data text-[11px] w-20 text-right ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                        v{node.version}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Metadata panel */}
          {selected && (
            <div className={`w-52 shrink-0 border-l p-3 space-y-3 hidden lg:flex flex-col ${surfaceMuted}`}>
              <div className="flex flex-col items-center text-center gap-2 pb-3 border-b border-white/10">
                {selected.type === 'folder' ? (
                  <Folder className="w-10 h-10 text-blue-400" />
                ) : (
                  <FileText className="w-10 h-10 text-sky-400" />
                )}
                <div className="font-semibold break-all">{selected.name}</div>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between">
                  <span className="opacity-60">Turi</span>
                  <span>{selected.type === 'folder' ? 'Papka' : selected.mime}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">Hajmi</span>
                  <span className="font-mono-data">{formatBytes(selected.size)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-60">Versiya</span>
                  <span className="font-mono-data">v{selected.version}</span>
                </div>
                <div>
                  <span className="opacity-60 block mb-0.5">Manzil</span>
                  <span className="font-mono-data break-all">{selected.path}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openNode(selected)}
                className="mt-auto h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
              >
                Ochish
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
