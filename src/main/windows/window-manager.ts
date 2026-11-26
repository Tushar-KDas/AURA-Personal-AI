import path from 'node:path';
import { BrowserWindow, screen } from 'electron';
import type { SettingsRepository } from '../../services/storage/settings-repo.js';
import type { AuraLogger } from '../../services/storage/logger.js';
import { hardenWebContents, type SecurityContext } from '../security/guards.js';

export const MASCOT_BASE_WIDTH = 126;
export const MASCOT_BASE_HEIGHT = 142;

export function clampWindowBoundsToDisplay(
  x: number,
  y: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const displays = screen.getAllDisplays();
  if (displays.length === 0) return { x: 40, y: 40 };

  const matched = screen.getDisplayNearestPoint({ x: Math.round(x + width / 2), y: Math.round(y + height / 2) });
  const area = matched.workArea;
  const clampedX = Math.max(area.x, Math.min(x, area.x + area.width - width));
  const clampedY = Math.max(area.y, Math.min(y, area.y + area.height - height));
  return { x: Math.round(clampedX), y: Math.round(clampedY) };
}

export class WindowManager {
  private mainWindow: BrowserWindow | null = null;
  private mascotWindow: BrowserWindow | null = null;
  private mascotSaveTimer: NodeJS.Timeout | null = null;
  public isQuitting = false;

  constructor(
    private readonly preloadPath: string,
    private readonly iconPath: string,
    private readonly securityCtx: SecurityContext,
    private readonly settingsRepo: SettingsRepository,
    private readonly logger?: AuraLogger,
  ) {}

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }

  getMascotWindow(): BrowserWindow | null {
    return this.mascotWindow;
  }

  async createMainWindow(): Promise<BrowserWindow> {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return this.mainWindow;
    }

    const win = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 1024,
      minHeight: 680,
      frame: false,
      backgroundColor: '#0D0604',
      title: 'AURA Personal AI',
      icon: this.iconPath,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: false,
      },
    });

    hardenWebContents(win.webContents, this.securityCtx, this.logger);

    win.once('ready-to-show', () => {
      win.show();
    });

    win.on('close', (event) => {
      const minimizeToTray = this.settingsRepo.getSnapshot().general.minimizeToTray;
      if (!this.isQuitting && minimizeToTray) {
        event.preventDefault();
        win.hide();
      }
    });

    win.on('closed', () => {
      this.mainWindow = null;
    });

    if (this.securityCtx.devServerUrl) {
      await win.loadURL(`${this.securityCtx.devServerUrl}/index.html`);
    } else {
      await win.loadFile(path.join(this.securityCtx.distDir, 'index.html'));
    }

    this.mainWindow = win;
    return win;
  }

  async createMascotWindow(): Promise<BrowserWindow> {
    if (this.mascotWindow && !this.mascotWindow.isDestroyed()) {
      return this.mascotWindow;
    }

    const settings = this.settingsRepo.getSnapshot();
    const scale =
      settings.appearance.mascotSize === 'compact'
        ? 0.88
        : settings.appearance.mascotSize === 'large'
          ? 1.15
          : 1.0;
    const width = Math.round(MASCOT_BASE_WIDTH * scale);
    const height = Math.round(MASCOT_BASE_HEIGHT * scale);

    const primaryWork = screen.getPrimaryDisplay().workArea;
    const defaultX = primaryWork.x + primaryWork.width - width - 32;
    const defaultY = primaryWork.y + primaryWork.height - height - 32;

    const savedX = settings.appearance.mascotPosition.x ?? defaultX;
    const savedY = settings.appearance.mascotPosition.y ?? defaultY;
    const clamped = clampWindowBoundsToDisplay(savedX, savedY, width, height);

    const mascot = new BrowserWindow({
      width,
      height,
      x: clamped.x,
      y: clamped.y,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      hasShadow: false,
      focusable: true,
      show: settings.appearance.mascotEnabled,
      icon: this.iconPath,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        experimentalFeatures: false,
      },
    });

    hardenWebContents(mascot.webContents, this.securityCtx, this.logger);

    mascot.on('moved', () => {
      if (mascot.isDestroyed()) return;
      const [mx, my] = mascot.getPosition();
      const [mw, mh] = mascot.getSize();
      const safe = clampWindowBoundsToDisplay(mx, my, mw, mh);
      if (safe.x !== mx || safe.y !== my) {
        mascot.setPosition(safe.x, safe.y);
      }
      this.scheduleSaveMascotPosition(safe.x, safe.y);
    });

    mascot.on('closed', () => {
      this.mascotWindow = null;
    });

    if (this.securityCtx.devServerUrl) {
      await mascot.loadURL(`${this.securityCtx.devServerUrl}/mascot.html`);
    } else {
      await mascot.loadFile(path.join(this.securityCtx.distDir, 'mascot.html'));
    }

    this.mascotWindow = mascot;
    return mascot;
  }

  showDashboard(navigateTo?: string): void {
    const win = this.mainWindow;
    if (!win || win.isDestroyed()) {
      void this.createMainWindow().then((created) => {
        if (navigateTo) created.webContents.send('aura:event:navigate', navigateTo);
      });
      return;
    }
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    if (navigateTo) {
      win.webContents.send('aura:event:navigate', navigateTo);
    }
  }

  setMascotVisible(visible: boolean): void {
    if (!this.mascotWindow || this.mascotWindow.isDestroyed()) {
      if (visible) void this.createMascotWindow();
      return;
    }
    if (visible) this.mascotWindow.showInactive();
    else this.mascotWindow.hide();
  }

  private scheduleSaveMascotPosition(x: number, y: number): void {
    if (this.mascotSaveTimer) clearTimeout(this.mascotSaveTimer);
    this.mascotSaveTimer = setTimeout(() => {
      this.mascotSaveTimer = null;
      void this.settingsRepo.update({
        appearance: {
          ...this.settingsRepo.getSnapshot().appearance,
          mascotPosition: { x, y },
        },
      });
    }, 200);
  }

  setMascotPosition(x: number, y: number): { x: number; y: number } | null {
    if (!this.mascotWindow || this.mascotWindow.isDestroyed()) return null;
    const [mw, mh] = this.mascotWindow.getSize();
    const safe = clampWindowBoundsToDisplay(x, y, mw, mh);
    this.mascotWindow.setPosition(safe.x, safe.y);
    this.scheduleSaveMascotPosition(safe.x, safe.y);
    return safe;
  }

  broadcast(channel: string, payload: unknown): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, payload);
    }
    if (this.mascotWindow && !this.mascotWindow.isDestroyed()) {
      this.mascotWindow.webContents.send(channel, payload);
    }
  }
}
