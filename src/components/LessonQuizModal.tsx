import { useState } from 'react';
import { Award, CheckCircle2, GraduationCap, X } from 'lucide-react';
import { getQuizForLesson } from '../sim/academics';

interface LessonQuizModalProps {
  subject: string;
  onSubmit: (subject: string, correctCount: number) => void;
  onClose: () => void;
}

export function LessonQuizModal({ subject, onSubmit, onClose }: LessonQuizModalProps) {
  const quiz = getQuizForLesson(subject);
  const [step, setStep] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);

  const current = quiz.questions[step];
  const predictedGrade =
    correct >= 3 ? 5 : correct === 2 ? 4 : correct === 1 ? 3 : 2;

  const handlePick = (optIdx: number) => {
    const nextCorrect = correct + (optIdx === current.correctIdx ? 1 : 0);
    setCorrect(nextCorrect);
    if (step + 1 >= quiz.questions.length) {
      setDone(true);
      onSubmit(subject, nextCorrect);
    } else {
      setStep(step + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div
        role="dialog"
        aria-label={subject}
        className="w-full max-w-sm rounded-2xl bg-[#101822]/96 border border-white/15 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <GraduationCap className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-white truncate">{subject}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="p-5 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" aria-hidden="true" />
            <div className="text-base font-bold text-white">Test yakunlandi!</div>
            <div className="text-xs text-slate-300">
              To‘g‘ri javoblar: <span className="font-mono-data font-bold text-white">{correct}/{quiz.questions.length}</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-sky-500/15 border border-sky-400/30 px-4 py-2">
              <Award className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <span className="text-sm font-bold text-white">Baho: {predictedGrade}</span>
            </div>
            <div>
              <button
                type="button"
                onClick={onClose}
                className="mt-1 w-full rounded-xl bg-[#1f53bd] hover:bg-[#2963d8] py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Davom etish
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Savol {step + 1} / {quiz.questions.length}</span>
              <span className="font-mono-data text-sky-300">3 ta qisqa savol</span>
            </div>
            <div className="text-sm font-semibold text-white leading-snug">{current.q}</div>
            <div className="space-y-2">
              {current.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handlePick(idx)}
                  className="w-full text-left rounded-xl bg-white/6 hover:bg-sky-500/20 border border-white/10 hover:border-sky-400/50 px-3.5 py-2.5 text-xs font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
