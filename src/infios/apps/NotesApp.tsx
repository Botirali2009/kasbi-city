import { useCallback, useEffect, useRef, useState } from 'react';
import { FilePlus2, FileText, Save, Trash2 } from 'lucide-react';
import type { AppLaunchPayload, ThemeMode, VfsNode } from '../core/types';
import { joinPath, pcScope, vfsDelete, vfsGet, vfsListDir, vfsMkdir, vfsWriteFile } from '../storage/vfs';

interface NotesAppProps {
  pcId: string;
  theme: ThemeMode;
  launchPayload?: AppLaunchPayload;
  launchSeq?: number;
  onNotify: (title: string, msg: string, category?: 'fayl') => void;
}

const NOTES_DIR = '/home/student/Eslatmalar';

export default function NotesApp({ pcId, theme, launchPayload, launchSeq, onNotify }: NotesAppProps) {
  const scope = pcScope(pcId);
  const [notes, setNotes] = useState<VfsNode[]>([]);
  const [activePath, setActivePath] = useState<string>('');
  const [content, setContent] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveTimerRef = useRef<number | null>(null);
  const isDark = theme === 'dark';

  const loadNotes = useCallback(async () => {
    await vfsMkdir(scope, NOTES_DIR);
    const list = (await vfsListDir(scope, NOTES_DIR)).filter((n) => n.type === 'file');
    setNotes(list);
    return list;
  }, [scope]);

  const openNotePath = useCallback(
    async (path: string) => {
      const node = await vfsGet(scope, path);
      if (node && node.type === 'file') {
        setActivePath(node.path);
        setContent(node.content ?? '');
        setStatus('idle');
      }
    },
    [scope],
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      const list = await loadNotes();
      if (!alive) return;
      if (launchPayload?.notePath) {
        await openNotePath(launchPayload.notePath);
      } else if (list.length > 0 && !activePath) {
        await openNotePath(list[0].path);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadNotes, openNotePath, launchPayload, launchSeq, activePath]);

  const persistContent = useCallback(
    async (path: string, value: string) => {
      if (!path) return;
      setStatus('saving');
      await vfsWriteFile(scope, path, value);
      setStatus('saved');
      await loadNotes();
    },
    [scope, loadNotes],
  );

  const handleChange = (next: string) => {
    setContent(next);
    setStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    const pathSnapshot = activePath;
    saveTimerRef.current = window.setTimeout(() => {
      void persistContent(pathSnapshot, next);
    }, 550);
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleCreate = async () => {
    const clean = newTitle.trim().replace(/[\\/]/g, '');
    if (!clean) return;
    const filename = clean.includes('.') ? clean : `${clean}.md`;
    const path = joinPath(NOTES_DIR, filename);
    await vfsWriteFile(scope, path, `# ${clean}\n\n`);
    setNewTitle('');
    setCreating(false);
    await loadNotes();
    await openNotePath(path);
    onNotify('Eslatma yaratildi', filename, 'fayl');
  };

  const handleDelete = async (path: string) => {
    await vfsDelete(scope, path);
    const list = await loadNotes();
    if (activePath === path) {
      if (list[0]) await openNotePath(list[0].path);
      else {
        setActivePath('');
        setContent('');
      }
    }
    onNotify('Eslatma o‘chirildi', path.split('/').pop() ?? path, 'fayl');
  };

  return (
    <div className="flex h-full text-xs">
      <aside className={`w-56 shrink-0 border-r flex flex-col ${isDark ? 'bg-[#081021] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
        <div className="p-2.5 border-b border-white/10 flex items-center justify-between">
          <span className="font-semibold">Eslatmalar</span>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            title="Yangi eslatma"
            className="p-1.5 rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {creating && (
          <div className="p-2 border-b border-white/10 flex gap-1.5">
            <input
              type="text"
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreate();
                if (e.key === 'Escape') setCreating(false);
              }}
              placeholder="Nomi..."
              className={`flex-1 min-w-0 px-2 py-1 rounded border select-text focus:outline-none ${
                isDark ? 'bg-[#050b18] border-white/15' : 'bg-white border-slate-300'
              }`}
            />
            <button
              type="button"
              onClick={() => void handleCreate()}
              className="px-2 py-1 rounded bg-blue-600 text-white font-medium cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {notes.length === 0 ? (
            <div className="py-8 text-center opacity-60">Eslatma yo‘q</div>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors ${
                  activePath === n.path
                    ? 'bg-blue-600/20 text-blue-400 font-semibold'
                    : isDark
                      ? 'hover:bg-white/8 text-slate-300'
                      : 'hover:bg-slate-200/70 text-slate-700'
                }`}
                onClick={() => void openNotePath(n.path)}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="flex-1 truncate">{n.name}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(n.path);
                  }}
                  title="O‘chirish"
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-600/20 text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${isDark ? 'bg-[#0a1326] border-white/10' : 'bg-white border-slate-200'}`}>
          <span className="font-mono-data truncate opacity-80">
            {activePath || 'Eslatma tanlang'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] opacity-65">
              {status === 'saving' ? 'Saqlanmoqda...' : status === 'saved' ? 'Avto-saqlandi' : 'Tayyor'}
            </span>
            {activePath && (
              <button
                type="button"
                onClick={() => void persistContent(activePath, content)}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3 h-3" />
                <span>Saqlash</span>
              </button>
            )}
          </div>
        </div>
        <textarea
          value={content}
          onChange={(e) => handleChange(e.target.value)}
          disabled={!activePath}
          placeholder="Bu yerga eslatma yozing..."
          className={`flex-1 w-full p-4 text-sm leading-relaxed resize-none focus:outline-none select-text ${
            isDark ? 'bg-[#060c19] text-slate-100' : 'bg-white text-slate-900'
          }`}
        />
      </div>
    </div>
  );
}
