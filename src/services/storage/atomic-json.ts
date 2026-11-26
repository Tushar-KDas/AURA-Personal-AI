import fs from 'node:fs/promises';
import path from 'node:path';
import type { ZodType } from 'zod';

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function atomicWriteText(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  await fs.writeFile(tmpPath, content, 'utf8');

  // Keep a recovery backup of existing file before replacing
  try {
    await fs.access(filePath);
    await fs.copyFile(filePath, `${filePath}.bak`).catch(() => {});
  } catch {
    // Target does not exist yet
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await fs.rename(tmpPath, filePath);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < 3) {
        await sleep(30 * (attempt + 1));
        continue;
      }
      await fs.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }
}

export async function atomicWriteBytes(filePath: string, data: Uint8Array): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = path.join(dir, `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`);
  await fs.writeFile(tmpPath, data);
  try {
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

export async function readValidatedJson<T>(
  filePath: string,
  schema: ZodType<T>,
  fallback: T,
  onCorrupt?: (err: unknown) => void,
): Promise<T> {
  const candidates = [filePath, `${filePath}.bak`];
  for (let i = 0; i < candidates.length; i++) {
    const target = candidates[i];
    try {
      const raw = await fs.readFile(target, 'utf8');
      const parsedJson = JSON.parse(raw);
      const result = schema.safeParse(parsedJson);
      if (result.success) {
        return result.data;
      }
      onCorrupt?.(result.error);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        onCorrupt?.(err);
      }
    }
  }
  return fallback;
}
