import { desktopCapturer, screen } from 'electron';
import type { ScreenSourceInfo } from '../../shared/types/index.js';
import type { SettingsRepository } from '../storage/settings-repo.js';
import type { AuraLogger } from '../storage/logger.js';

export class ScreenVisionService {
  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly logger?: AuraLogger,
  ) {}

  async listScreens(): Promise<ScreenSourceInfo[]> {
    const displays = screen.getAllDisplays();
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 480, height: 270 },
      fetchWindowIcons: false,
    });

    return sources.map((src, idx) => {
      const matchedDisplay =
        displays.find((d) => String(d.id) === String(src.display_id)) ?? displays[idx] ?? displays[0];
      return {
        id: src.id,
        name: src.name,
        displayId: src.display_id || String(matchedDisplay?.id ?? idx),
        thumbnailDataUrl: src.thumbnail.toDataURL(),
        width: matchedDisplay?.size.width ?? 1920,
        height: matchedDisplay?.size.height ?? 1080,
      };
    });
  }

  async captureScreenPreview(sourceId?: string): Promise<{
    sourceId: string;
    sourceName: string;
    dataUrl: string;
    base64Jpeg: string;
    width: number;
    height: number;
  }> {
    const settings = this.settingsRepo.getSnapshot();
    if (!settings.privacy.screenVisionEnabled) {
      throw new Error('Screen Vision is disabled by default. Enable Screen Vision in Privacy Settings or the Screen Vision screen to capture a preview.');
    }

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1280, height: 720 },
      fetchWindowIcons: false,
    });

    if (sources.length === 0) {
      throw new Error('No display source available for capture.');
    }

    const chosen = (sourceId ? sources.find((s) => s.id === sourceId) : null) ?? sources[0];
    const jpegBuffer = chosen.thumbnail.toJPEG(80);
    const base64Jpeg = jpegBuffer.toString('base64');
    const size = chosen.thumbnail.getSize();
    this.logger?.info('vision', `Captured on-demand preview for "${chosen.name}" (${size.width}x${size.height}).`);

    return {
      sourceId: chosen.id,
      sourceName: chosen.name,
      dataUrl: `data:image/jpeg;base64,${base64Jpeg}`,
      base64Jpeg,
      width: size.width,
      height: size.height,
    };
  }
}
