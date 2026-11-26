import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface WindowsInstalledVoice {
  name: string;
  culture: string;
  gender: string;
}

export class WindowsTtsService {
  private activeChild: ChildProcess | null = null;
  private cachedVoices: WindowsInstalledVoice[] | null = null;

  async listInstalledVoices(): Promise<WindowsInstalledVoice[]> {
    if (this.cachedVoices) return this.cachedVoices;
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | ForEach-Object { $_.VoiceInfo | Select-Object Name, @{N="Culture";E={$_.Culture.Name}}, @{N="Gender";E={$_.Gender.ToString()}} } | ConvertTo-Json -Compress',
        ],
        { windowsHide: true, timeout: 6000 },
      );
      const raw = stdout.trim();
      if (!raw) {
        this.cachedVoices = [];
        return [];
      }
      const parsed = JSON.parse(raw);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      this.cachedVoices = arr.map((v) => ({
        name: String(v.Name ?? ''),
        culture: String(v.Culture ?? ''),
        gender: String(v.Gender ?? 'Unknown'),
      }));
      return this.cachedVoices;
    } catch {
      return [];
    }
  }

  hasBengaliOfflineVoice(voices: WindowsInstalledVoice[]): boolean {
    return voices.some((v) => v.culture.toLowerCase().startsWith('bn'));
  }

  async speak(text: string, voiceName?: string, rate = 0): Promise<{ ok: boolean; error?: string }> {
    this.stop();
    const voices = await this.listInstalledVoices();
    if (voices.length === 0) {
      return { ok: false, error: 'No installed Windows System.Speech voices found.' };
    }

    const hasBengaliChars = /[\u0980-\u09FF]/.test(text);
    if (hasBengaliChars && !this.hasBengaliOfflineVoice(voices)) {
      return {
        ok: false,
        error:
          'No offline Bengali voice is installed on Windows. Offline Windows fallback only supports installed English voices (e.g., Microsoft Zira Desktop).',
      };
    }

    const chosen =
      voices.find((v) => v.name === voiceName)?.name ??
      voices.find((v) => v.gender.toLowerCase() === 'female')?.name ??
      voices[0].name;

    const clampedRate = Math.max(-10, Math.min(10, Math.round(rate)));
    // Pass text safely via environment variable so arbitrary quotes/characters cannot inject PowerShell
    const psScript = `
Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.SelectVoice($env:AURA_TTS_VOICE)
$synth.Rate = [int]$env:AURA_TTS_RATE
$synth.Speak($env:AURA_TTS_TEXT)
`.trim();

    return new Promise((resolve) => {
      const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
        windowsHide: true,
        env: {
          ...process.env,
          AURA_TTS_VOICE: chosen,
          AURA_TTS_RATE: String(clampedRate),
          AURA_TTS_TEXT: text.slice(0, 2000),
        },
      });
      this.activeChild = child;
      child.once('error', (err) => {
        this.activeChild = null;
        resolve({ ok: false, error: err.message });
      });
      child.once('exit', (code) => {
        if (this.activeChild === child) this.activeChild = null;
        resolve(code === 0 ? { ok: true } : { ok: false, error: `Windows speech exited with code ${code}` });
      });
    });
  }

  stop(): void {
    if (this.activeChild) {
      this.activeChild.kill();
      this.activeChild = null;
    }
  }
}
