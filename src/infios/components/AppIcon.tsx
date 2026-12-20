import {
  Activity,
  BookOpen,
  Calculator,
  Code2,
  FolderOpen,
  Gamepad2,
  Globe,
  GraduationCap,
  Map,
  NotebookPen,
  Settings,
  Terminal,
} from 'lucide-react';
import type { AppId } from '../core/types';

interface AppIconProps {
  id: AppId;
  className?: string;
}

export default function AppIcon({ id, className = 'w-5 h-5' }: AppIconProps) {
  switch (id) {
    case 'files':
      return <FolderOpen className={className} />;
    case 'notes':
      return <NotebookPen className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'terminal':
      return <Terminal className={className} />;
    case 'browser':
      return <Globe className={className} />;
    case 'calc':
      return <Calculator className={className} />;
    case 'settings':
      return <Settings className={className} />;
    case 'school':
      return <GraduationCap className={className} />;
    case 'library':
      return <BookOpen className={className} />;
    case 'arcade':
      return <Gamepad2 className={className} />;
    case 'monitor':
      return <Activity className={className} />;
    case 'citymap':
      return <Map className={className} />;
  }
}

export function InfiosLogoMark({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="28" height="28" rx="8" fill="url(#infios_grad)" />
      <path
        d="M10.5 11.5h11M16 11.5v9M11.5 20.5h9"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="22.5" cy="20.5" r="2" fill="#93c5fd" />
      <defs>
        <linearGradient id="infios_grad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3b82f6" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
    </svg>
  );
}
