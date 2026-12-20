import { useEffect, useState } from 'react';
import { Bell, Building2, CheckCircle2, Circle, Clock, ListChecks } from 'lucide-react';
import { dailyTasks, type DailyTaskItem } from '../../sim/dailyTasks';
import { BELL_SCHEDULE } from '../../sim/schedule';
import { FLOOR_DIRECTORY, getSchoolLiveStatus, type SchoolLiveStatus } from '../core/gameBridge';
import type { ThemeMode } from '../core/types';

interface SchoolAppProps {
  theme: ThemeMode;
}

export default function SchoolApp({ theme }: SchoolAppProps) {
  const [status, setStatus] = useState<SchoolLiveStatus>(() => getSchoolLiveStatus());
  const [tasks, setTasks] = useState<DailyTaskItem[]>(() => dailyTasks.getTasks());
  const isDark = theme === 'dark';

  useEffect(() => {
    const id = window.setInterval(() => setStatus(getSchoolLiveStatus()), 1000);
    const unsub = dailyTasks.subscribe(setTasks);
    return () => {
      window.clearInterval(id);
      unsub();
    };
  }, []);

  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5 text-xs">
      {/* Live Status Banner */}
      <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 ${isDark ? 'bg-[#0b152a] border-blue-400/25' : 'bg-blue-50 border-blue-200'}`}>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-bold font-mono-data">{status.time}</div>
            <div className="opacity-75">
              {status.dayIndex}-kun · {status.phase}
            </div>
          </div>
        </div>

        <div className="text-right">
          {status.activeLesson ? (
            <>
              <div className="text-sm font-bold text-blue-400">
                {status.activeLesson.lesson}: {status.activeLesson.note}
              </div>
              <div className="opacity-75 font-mono-data">
                Tugashiga {status.activeLesson.remainingMin} daqiqa qoldi
              </div>
            </>
          ) : status.nextLesson ? (
            <>
              <div className="text-sm font-bold text-sky-400">
                Keyingi: {status.nextLesson.lesson} ({status.nextLesson.note})
              </div>
              <div className="opacity-75 font-mono-data">
                Boshlanishiga {status.nextLesson.startsInMin} daqiqa
              </div>
            </>
          ) : (
            <div className="text-sm font-semibold opacity-80">Bugungi darslar yakunlangan</div>
          )}
        </div>
      </div>

      {/* Daily Tasks */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold">Bugungi maktab vazifalari</h3>
          </div>
          <span className="font-mono-data text-blue-400 font-semibold">
            {doneCount} / {tasks.length} bajarildi
          </span>
        </div>
        <div className={`rounded-xl border divide-y ${isDark ? 'border-white/10 divide-white/8 bg-white/[0.02]' : 'border-slate-200 divide-slate-200 bg-slate-50'}`}>
          {tasks.map((task) => (
            <div key={task.id} className="px-3.5 py-2.5 flex items-center gap-3">
              {task.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <Circle className="w-4 h-4 opacity-40 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className={`font-medium ${task.done ? 'line-through opacity-60' : ''}`}>
                  {task.title}
                </div>
                <div className="text-[11px] opacity-60">{task.location}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bell Schedule */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <Bell className="w-4 h-4 text-blue-400" />
          <h3 className="text-sm font-semibold">Qo‘ng‘iroqlar jadvali</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {BELL_SCHEDULE.map((row) => {
            const active = status.activeLesson?.lesson === row.lesson;
            return (
              <div
                key={row.lesson}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  active
                    ? 'border-blue-500 bg-blue-600/15'
                    : isDark
                      ? 'border-white/10 bg-white/[0.02]'
                      : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div>
                  <div className="font-semibold text-[13px]">{row.lesson}</div>
                  <div className="opacity-70">{row.note}</div>
                </div>
                <span className="font-mono-data text-blue-400 font-semibold shrink-0">{row.time}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Floor Directory */}
      <section>
        <div className="flex items-center gap-2 mb-3">
          <Building2 className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold">Qavatlar va xonalar ro‘yxati</h3>
        </div>
        <div className={`rounded-xl border divide-y ${isDark ? 'border-white/10 divide-white/8 bg-white/[0.02]' : 'border-slate-200 divide-slate-200 bg-slate-50'}`}>
          {FLOOR_DIRECTORY.map((d) => (
            <div key={d.floor} className="p-3 leading-relaxed">
              <span className="font-semibold text-blue-400 mr-2">{d.floor}:</span>
              <span className="opacity-85">{d.rooms}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
