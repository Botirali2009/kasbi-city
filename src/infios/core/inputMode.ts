import type { InputMode } from './types';

export interface InputModeContext {
  startOpen: boolean;
  pauseOpen: boolean;
  altTabOpen: boolean;
  notificationsOpen: boolean;
  volumeOpen: boolean;
  hasTextFocus: boolean;
}

export function resolveInputMode(ctx: InputModeContext): InputMode {
  if (ctx.pauseOpen) return 'pauseMenu';
  if (ctx.altTabOpen) return 'altTab';
  if (ctx.startOpen) return 'startMenu';
  if (ctx.notificationsOpen) return 'notifications';
  if (ctx.volumeOpen) return 'volume';
  if (ctx.hasTextFocus) return 'appInput';
  return 'desktop';
}

export function isTextEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}
