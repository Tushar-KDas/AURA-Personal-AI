import type { AuraBridgeApi } from '../preload/index.js';

declare global {
  interface Window {
    aura: AuraBridgeApi;
  }
}

export {};
