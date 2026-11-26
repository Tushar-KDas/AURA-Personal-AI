import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IpcMainInvokeEvent, Session, WebContents } from 'electron';
import type { SettingsRepository } from '../../services/storage/settings-repo.js';
import type { AuraLogger } from '../../services/storage/logger.js';

export interface SecurityContext {
  devServerUrl: string | null;
  distDir: string;
}

export function isTrustedRendererUrl(rawUrl: string, ctx: SecurityContext): boolean {
  if (!rawUrl) return false;
  if (ctx.devServerUrl) {
    try {
      const target = new URL(rawUrl);
      const dev = new URL(ctx.devServerUrl);
      return target.origin === dev.origin;
    } catch {
      return false;
    }
  }
  try {
    const target = new URL(rawUrl);
    if (target.protocol !== 'file:') return false;
    const distUrl = pathToFileURL(path.resolve(ctx.distDir)).href.toLowerCase();
    return target.href.toLowerCase().startsWith(distUrl);
  } catch {
    return false;
  }
}

export function assertTrustedIpcSender(event: IpcMainInvokeEvent, ctx: SecurityContext): void {
  const senderUrl = event.senderFrame?.url || event.sender.getURL();
  if (!isTrustedRendererUrl(senderUrl, ctx)) {
    throw new Error(`Blocked untrusted IPC sender origin: "${senderUrl}"`);
  }
}

export function hardenWebContents(wc: WebContents, ctx: SecurityContext, logger?: AuraLogger): void {
  wc.setWindowOpenHandler(({ url }) => {
    logger?.warn('security', `Blocked window.open attempt to "${url}"`);
    return { action: 'deny' };
  });

  wc.on('will-navigate', (event, navigationUrl) => {
    if (!isTrustedRendererUrl(navigationUrl, ctx)) {
      event.preventDefault();
      logger?.warn('security', `Blocked unsafe navigation to "${navigationUrl}"`);
    }
  });
}

export function configureSessionSecurity(
  ses: Session,
  ctx: SecurityContext,
  settingsRepo: SettingsRepository,
  logger?: AuraLogger,
): void {
  const connectSources = [
    "'self'",
    'https://generativelanguage.googleapis.com',
    'wss://generativelanguage.googleapis.com',
  ];
  if (ctx.devServerUrl) {
    const devOrigin = new URL(ctx.devServerUrl).origin;
    connectSources.push(devOrigin, devOrigin.replace(/^http/, 'ws'));
  }

  const csp = [
    "default-src 'self'",
    ctx.devServerUrl ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    `connect-src ${connectSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

  ses.webRequest.onHeadersReceived((details, callback) => {
    // Apply strict CSP to local renderer pages (not external RSS/API responses)
    if (isTrustedRendererUrl(details.url, ctx)) {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp],
        },
      });
    } else {
      callback({ responseHeaders: details.responseHeaders });
    }
  });

  ses.setPermissionCheckHandler((webContents, permission) => {
    if (!webContents || !isTrustedRendererUrl(webContents.getURL(), ctx)) {
      return false;
    }
    if (permission === 'media') {
      return settingsRepo.getSnapshot().privacy.microphoneConsent;
    }
    return false;
  });

  ses.setPermissionRequestHandler((webContents, permission, callback) => {
    if (!isTrustedRendererUrl(webContents.getURL(), ctx)) {
      logger?.warn('security', `Denied permission "${permission}" from untrusted origin.`);
      callback(false);
      return;
    }
    if (permission === 'media') {
      const allowed = settingsRepo.getSnapshot().privacy.microphoneConsent;
      callback(allowed);
      return;
    }
    logger?.info('security', `Denied unneeded permission request: ${permission}`);
    callback(false);
  });
}
