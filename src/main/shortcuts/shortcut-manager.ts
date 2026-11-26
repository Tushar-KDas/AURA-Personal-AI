import { globalShortcut } from 'electron';
import type { AuraLogger } from '../../services/storage/logger.js';

export class ShortcutManager {
  private registeredShortcut: string | null = null;

  constructor(
    private readonly onTrigger: () => void,
    private readonly logger?: AuraLogger,
  ) {}

  register(accelerator: string): { ok: boolean; accelerator: string; error?: string } {
    const trimmed = accelerator.trim();
    if (!trimmed) {
      return { ok: false, accelerator: trimmed, error: 'Shortcut cannot be empty.' };
    }

    if (this.registeredShortcut) {
      globalShortcut.unregister(this.registeredShortcut);
      this.registeredShortcut = null;
    }

    try {
      const success = globalShortcut.register(trimmed, () => {
        this.onTrigger();
      });
      if (!success) {
        this.logger?.warn('shortcuts', `Global shortcut "${trimmed}" is already in use by another app.`);
        return {
          ok: false,
          accelerator: trimmed,
          error: `Shortcut "${trimmed}" conflicts with another Windows application or system hotkey.`,
        };
      }
      this.registeredShortcut = trimmed;
      this.logger?.info('shortcuts', `Registered global shortcut: ${trimmed}`);
      return { ok: true, accelerator: trimmed };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, accelerator: trimmed, error: `Invalid shortcut format "${trimmed}": ${msg}` };
    }
  }

  unregisterAll(): void {
    globalShortcut.unregisterAll();
    this.registeredShortcut = null;
  }

  getActiveShortcut(): string | null {
    return this.registeredShortcut;
  }
}
