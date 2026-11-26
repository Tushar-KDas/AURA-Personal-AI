import { app, Menu, nativeImage, Tray } from 'electron';
import type { WindowManager } from '../windows/window-manager.js';
import type { SettingsRepository } from '../../services/storage/settings-repo.js';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels.js';

export class TrayManager {
  private tray: Tray | null = null;

  constructor(
    private readonly iconPath: string,
    private readonly windowManager: WindowManager,
    private readonly settingsRepo: SettingsRepository,
  ) {}

  init(): void {
    if (this.tray) return;
    const img = nativeImage.createFromPath(this.iconPath);
    this.tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
    this.tray.setToolTip('AURA Personal AI — Your Companion & Desktop Agent');

    this.tray.on('click', () => {
      this.windowManager.showDashboard();
    });

    this.rebuildMenu();
  }

  rebuildMenu(): void {
    if (!this.tray) return;
    const mascotVisible = this.settingsRepo.getSnapshot().appearance.mascotEnabled;
    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Talk to AURA',
        click: () => {
          this.windowManager.showDashboard('voice-studio');
          this.windowManager.broadcast(IPC_CHANNELS.EVENT_PUSH_TO_TALK, { source: 'tray' });
        },
      },
      {
        label: 'Open Dashboard',
        click: () => this.windowManager.showDashboard('overview'),
      },
      {
        label: 'Companion Chat',
        click: () => this.windowManager.showDashboard('companion'),
      },
      {
        label: 'Memory Center',
        click: () => this.windowManager.showDashboard('memory'),
      },
      {
        label: 'Settings',
        click: () => this.windowManager.showDashboard('settings'),
      },
      { type: 'separator' },
      {
        label: mascotVisible ? 'Hide Floating Mascot' : 'Show Floating Mascot',
        click: () => {
          const next = !this.settingsRepo.getSnapshot().appearance.mascotEnabled;
          void this.settingsRepo
            .update({
              appearance: { ...this.settingsRepo.getSnapshot().appearance, mascotEnabled: next },
            })
            .then(() => {
              this.windowManager.setMascotVisible(next);
              this.rebuildMenu();
            });
        },
      },
      { type: 'separator' },
      {
        label: 'Quit AURA',
        click: () => {
          this.windowManager.isQuitting = true;
          app.quit();
        },
      },
    ]);

    this.tray.setContextMenu(contextMenu);
  }

  destroy(): void {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}
