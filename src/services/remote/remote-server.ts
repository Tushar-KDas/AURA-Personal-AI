import http from 'node:http';
import os from 'node:os';
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import type { RemoteServerStatus } from '../../shared/types/index.js';
import type { DevicesRepository } from './devices-repo.js';
import type { AuraLogger } from '../storage/logger.js';

const PairRequestSchema = z.object({
  pairingCode: z.string().trim().min(6).max(32),
  deviceName: z.string().trim().min(1).max(60).optional(),
});

const RemoteChatBodySchema = z.object({
  text: z.string().trim().min(1).max(4000),
});

const RemoteTaskCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  projectId: z.string().nullable().optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  notes: z.string().max(1000).optional(),
});

const RemoteTaskToggleSchema = z.object({
  completed: z.boolean(),
});

const RemoteMemoryCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(2000),
  category: z.string().trim().optional(),
  tags: z.array(z.string()).optional(),
});

const RemoteActionSchema = z.object({
  action: z.enum(['get_system_stats', 'get_current_time', 'clipboard_write', 'media_control', 'open_app']),
  args: z.record(z.string(), z.unknown()).optional(),
});

export interface MobileSyncBridge {
  getInfo: () => Record<string, unknown>;
  getSyncSnapshot: () => Record<string, unknown>;
  createTask: (input: z.infer<typeof RemoteTaskCreateSchema>) => Promise<{ ok: boolean; task?: unknown; error?: string }>;
  toggleTask: (id: string, completed: boolean) => Promise<unknown | null>;
  createMemory: (input: z.infer<typeof RemoteMemoryCreateSchema>) => Promise<{ ok: boolean; item?: unknown; error?: string }>;
  executeSafeAction: (
    action: z.infer<typeof RemoteActionSchema>['action'],
    args: Record<string, unknown>,
  ) => Promise<unknown>;
}

const WsIncomingSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(4000) }),
  z.object({ type: z.literal('status') }),
]);

const REMOTE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>AURA Mobile Remote</title>
<style>
  :root { color-scheme: dark; --bg:#0d0604; --card:#20130f; --accent:#ff6a1a; --text:#f6eee8; --muted:#b9a69b; }
  body { margin:0; font-family: system-ui,-apple-system,sans-serif; background: radial-gradient(circle at top right, #3a1709, var(--bg) 55%); color:var(--text); min-height:100vh; display:flex; flex-direction:column; padding:16px; box-sizing:border-box; }
  .card { background:rgba(32,19,15,0.92); border:1px solid rgba(255,106,26,0.3); border-radius:18px; padding:18px; max-width:520px; width:100%; margin:0 auto; box-shadow:0 16px 40px rgba(0,0,0,0.45); }
  h1 { margin:0 0 6px; font-size:20px; display:flex; align-items:center; gap:8px; }
  .sub { color:var(--muted); font-size:13px; margin-bottom:16px; }
  input, button { width:100%; box-sizing:border-box; border-radius:12px; font-size:15px; padding:12px 14px; }
  input { background:#140b08; border:1px solid rgba(255,106,26,0.3); color:var(--text); margin-bottom:10px; }
  button { background:linear-gradient(135deg,#ff6a1a,#ff8a36); border:none; color:#fff; font-weight:600; cursor:pointer; }
  button.sec { background:rgba(255,255,255,0.06); border:1px solid rgba(255,106,26,0.3); margin-top:8px; }
  #chat { display:none; flex-direction:column; gap:12px; }
  .log { height:46vh; overflow-y:auto; background:#120906; border-radius:12px; padding:12px; border:1px solid rgba(255,106,26,0.2); display:flex; flex-direction:column; gap:8px; }
  .msg { padding:10px 12px; border-radius:12px; max-width:86%; font-size:14px; line-height:1.45; white-space:pre-wrap; }
  .msg.u { align-self:flex-end; background:#ff6a1a; color:#fff; }
  .msg.a { align-self:flex-start; background:#291913; border:1px solid rgba(255,106,26,0.22); }
  .pill { display:inline-block; padding:4px 10px; border-radius:999px; font-size:12px; background:rgba(255,106,26,0.16); color:#ffb05c; }
</style>
</head>
<body>
<div class="card">
  <h1>AURA Mobile Remote</h1>
  <div class="sub">Local-network encrypted session &bull; Zero cloud relay</div>
  <div id="pairBox">
    <input id="code" placeholder="Enter 8-character pairing code" autocomplete="off"/>
    <input id="devName" placeholder="Device name (e.g. My Phone)" value="My Phone"/>
    <button id="pairBtn">Pair Device</button>
    <p id="pairErr" style="color:#ff6b6b;font-size:13px;"></p>
  </div>
  <div id="chat">
    <div><span id="statusPill" class="pill">Connected</span></div>
    <div id="log" class="log"></div>
    <input id="prompt" placeholder="Message AURA in English or বাংলা..."/>
    <button id="sendBtn">Send to AURA</button>
    <button id="disconnectBtn" class="sec">Disconnect Session</button>
  </div>
</div>
<script>
const params = new URLSearchParams(location.search);
if (params.get('code')) document.getElementById('code').value = params.get('code');
let token = sessionStorage.getItem('aura_remote_token') || '';
let ws = null;
function addMsg(cls, text) {
  const d = document.createElement('div');
  d.className = 'msg ' + cls;
  d.textContent = text;
  const log = document.getElementById('log');
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
}
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(proto + '//' + location.host + '/ws?token=' + encodeURIComponent(token));
  ws.onopen = () => {
    document.getElementById('pairBox').style.display = 'none';
    document.getElementById('chat').style.display = 'flex';
    document.getElementById('statusPill').textContent = 'Connected on Local Wi-Fi';
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === 'reply') addMsg('a', msg.text);
    if (msg.type === 'error') addMsg('a', 'Notice: ' + msg.message);
  };
  ws.onclose = () => {
    document.getElementById('statusPill').textContent = 'Disconnected';
  };
}
if (token) connectWs();
document.getElementById('pairBtn').onclick = async () => {
  document.getElementById('pairErr').textContent = '';
  const code = document.getElementById('code').value.trim();
  const deviceName = document.getElementById('devName').value.trim();
  const res = await fetch('/api/pair', {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ pairingCode: code, deviceName })
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById('pairErr').textContent = data.error || 'Pairing failed';
    return;
  }
  token = data.token;
  sessionStorage.setItem('aura_remote_token', token);
  connectWs();
};
document.getElementById('sendBtn').onclick = () => {
  const el = document.getElementById('prompt');
  const txt = el.value.trim();
  if (!txt || !ws || ws.readyState !== 1) return;
  addMsg('u', txt);
  ws.send(JSON.stringify({ type: 'chat', text: txt }));
  el.value = '';
};
document.getElementById('disconnectBtn').onclick = () => {
  sessionStorage.removeItem('aura_remote_token');
  if (ws) ws.close();
  location.reload();
};
</script>
</body>
</html>`;

export class MobileRemoteServer {
  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private port: number | null = null;
  private pairingCode: string | null = null;
  private pairingExpiresAt: number | null = null;
  private pairingQrDataUrl: string | null = null;
  private activeSockets = new Map<string, Set<WebSocket>>();
  private rateMap = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly devicesRepo: DevicesRepository,
    private readonly onRemoteChat: (text: string) => Promise<string>,
    private readonly logger?: AuraLogger,
    private readonly syncBridge?: MobileSyncBridge,
  ) {}

  private sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(payload));
  }

  private readJsonBody(req: http.IncomingMessage, maxBytes = 16384): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let total = 0;
      req.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > maxBytes) {
          reject(new Error('Payload too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          reject(new Error('Malformed JSON body'));
        }
      });
      req.on('error', reject);
    });
  }

  private async authenticateBearer(req: http.IncomingMessage, res: http.ServerResponse) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) {
      this.sendJson(res, 401, { error: 'Missing Bearer session token.' });
      return null;
    }
    const device = await this.devicesRepo.verifyToken(token);
    if (!device) {
      this.sendJson(res, 401, { error: 'Invalid, expired, or revoked device token.' });
      return null;
    }
    if (!this.checkRateLimit(`api:${device.id}`, 60, 60_000)) {
      this.sendJson(res, 429, { error: 'API rate limit exceeded. Wait 1 minute.' });
      return null;
    }
    return device;
  }

  private broadcastWsJson(payload: unknown): void {
    const serialized = JSON.stringify(payload);
    for (const set of this.activeSockets.values()) {
      for (const ws of set) {
        if (ws.readyState === ws.OPEN) {
          ws.send(serialized);
        }
      }
    }
  }

  private getLanIpv4Addresses(): string[] {
    const nets = os.networkInterfaces();
    const out: string[] = [];
    for (const iface of Object.values(nets)) {
      if (!iface) continue;
      for (const info of iface) {
        if (info.family === 'IPv4' && !info.internal) {
          out.push(info.address);
        }
      }
    }
    return out.length > 0 ? out : ['127.0.0.1'];
  }

  private checkRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
    const now = Date.now();
    const rec = this.rateMap.get(key);
    if (!rec || rec.resetAt <= now) {
      this.rateMap.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (rec.count >= maxRequests) return false;
    rec.count += 1;
    return true;
  }

  async regeneratePairing(): Promise<void> {
    this.pairingCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    this.pairingExpiresAt = Date.now() + 10 * 60 * 1000;
    const urls = this.getLocalUrls();
    const primaryUrl = urls[0] ? `${urls[0]}/?code=${this.pairingCode}` : this.pairingCode;
    this.pairingQrDataUrl = await QRCode.toDataURL(primaryUrl, {
      margin: 2,
      width: 240,
      color: { dark: '#FF8A36', light: '#160C08' },
    });
  }

  getLocalUrls(): string[] {
    if (!this.port) return [];
    return this.getLanIpv4Addresses().map((ip) => `http://${ip}:${this.port}`);
  }

  async start(requestedPort: number): Promise<RemoteServerStatus> {
    if (this.server) return this.getStatus();

    const server = http.createServer(async (req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const clientIp = req.socket.remoteAddress || 'unknown';

      if (req.method === 'GET' && reqUrl.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(REMOTE_HTML);
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/api/pair') {
        if (!this.checkRateLimit(`pair:${clientIp}`, 8, 60_000)) {
          this.sendJson(res, 429, { error: 'Too many pairing attempts. Wait 1 minute.' });
          return;
        }
        try {
          const body = await this.readJsonBody(req, 8192);
          const parsed = PairRequestSchema.safeParse(body);
          if (!parsed.success) {
            this.sendJson(res, 400, { error: 'Invalid pairing request format.' });
            return;
          }
          if (
            !this.pairingCode ||
            !this.pairingExpiresAt ||
            Date.now() > this.pairingExpiresAt ||
            parsed.data.pairingCode.toUpperCase() !== this.pairingCode
          ) {
            this.sendJson(res, 403, { error: 'Invalid or expired pairing code.' });
            return;
          }
          const { device, rawToken } = await this.devicesRepo.registerDevice({
            name: parsed.data.deviceName || 'Mobile Device',
            userAgent: String(req.headers['user-agent'] || 'Mobile Client'),
            ttlHours: 24,
          });
          await this.regeneratePairing();
          this.logger?.info('remote', `Paired mobile device "${device.name}" (${device.id}).`);
          this.sendJson(res, 200, {
            token: rawToken,
            device,
            info: this.syncBridge?.getInfo() ?? null,
          });
        } catch (err) {
          this.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Malformed JSON body.' });
        }
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/api/info') {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        this.sendJson(res, 200, this.syncBridge?.getInfo() ?? { appName: 'AURA Personal AI', connected: true });
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/api/sync') {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        this.sendJson(
          res,
          200,
          this.syncBridge?.getSyncSnapshot() ?? { memories: [], projects: [], tasks: [], briefings: [], conversations: [] },
        );
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/api/chat') {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        try {
          const parsed = RemoteChatBodySchema.safeParse(await this.readJsonBody(req));
          if (!parsed.success) {
            this.sendJson(res, 400, { error: 'Message text is required.' });
            return;
          }
          const reply = await this.onRemoteChat(parsed.data.text);
          this.sendJson(res, 200, { reply });
        } catch (err) {
          this.sendJson(res, 500, { error: err instanceof Error ? err.message : 'Chat failed.' });
        }
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/api/sync/tasks') {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        if (!this.syncBridge) {
          this.sendJson(res, 501, { error: 'Desktop sync bridge unavailable.' });
          return;
        }
        try {
          const parsed = RemoteTaskCreateSchema.safeParse(await this.readJsonBody(req));
          if (!parsed.success) {
            this.sendJson(res, 400, { error: 'Invalid task payload.' });
            return;
          }
          const created = await this.syncBridge.createTask(parsed.data);
          if (!created.ok) {
            this.sendJson(res, 400, { error: created.error ?? 'Could not create task.' });
            return;
          }
          this.broadcastWsJson({ type: 'sync_updated', scope: 'tasks' });
          this.sendJson(res, 200, created);
        } catch (err) {
          this.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request.' });
        }
        return;
      }

      if (req.method === 'PATCH' && reqUrl.pathname.startsWith('/api/sync/tasks/')) {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        if (!this.syncBridge) {
          this.sendJson(res, 501, { error: 'Desktop sync bridge unavailable.' });
          return;
        }
        const taskId = decodeURIComponent(reqUrl.pathname.slice('/api/sync/tasks/'.length));
        if (!taskId) {
          this.sendJson(res, 400, { error: 'Task ID required.' });
          return;
        }
        try {
          const parsed = RemoteTaskToggleSchema.safeParse(await this.readJsonBody(req));
          if (!parsed.success) {
            this.sendJson(res, 400, { error: 'Invalid toggle payload.' });
            return;
          }
          const updated = await this.syncBridge.toggleTask(taskId, parsed.data.completed);
          if (!updated) {
            this.sendJson(res, 404, { error: 'Task not found.' });
            return;
          }
          this.broadcastWsJson({ type: 'sync_updated', scope: 'tasks' });
          this.sendJson(res, 200, { ok: true, task: updated });
        } catch (err) {
          this.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request.' });
        }
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/api/sync/memories') {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        if (!this.syncBridge) {
          this.sendJson(res, 501, { error: 'Desktop sync bridge unavailable.' });
          return;
        }
        try {
          const parsed = RemoteMemoryCreateSchema.safeParse(await this.readJsonBody(req));
          if (!parsed.success) {
            this.sendJson(res, 400, { error: 'Invalid memory payload.' });
            return;
          }
          const saved = await this.syncBridge.createMemory(parsed.data);
          if (!saved.ok) {
            this.sendJson(res, 400, { error: saved.error ?? 'Memory rejected.' });
            return;
          }
          this.broadcastWsJson({ type: 'sync_updated', scope: 'memories' });
          this.sendJson(res, 200, saved);
        } catch (err) {
          this.sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid request.' });
        }
        return;
      }

      if (req.method === 'POST' && reqUrl.pathname === '/api/remote/action') {
        const device = await this.authenticateBearer(req, res);
        if (!device) return;
        if (!this.syncBridge) {
          this.sendJson(res, 501, { error: 'Desktop action bridge unavailable.' });
          return;
        }
        try {
          const parsed = RemoteActionSchema.safeParse(await this.readJsonBody(req));
          if (!parsed.success) {
            this.sendJson(res, 400, { error: 'Invalid or disallowed PC action.' });
            return;
          }
          const result = await this.syncBridge.executeSafeAction(parsed.data.action, parsed.data.args ?? {});
          this.sendJson(res, 200, result);
        } catch (err) {
          this.sendJson(res, 403, { error: err instanceof Error ? err.message : 'Action rejected.' });
        }
        return;
      }

      this.sendJson(res, 404, { error: 'Not found' });
    });

    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

    server.on('upgrade', async (req, socket, head) => {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      const token = reqUrl.searchParams.get('token') || '';
      const device = await this.devicesRepo.verifyToken(token);
      if (!device) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, device.id);
      });
    });

    wss.on('connection', (ws: WebSocket, deviceId: string) => {
      const set = this.activeSockets.get(deviceId) ?? new Set<WebSocket>();
      set.add(ws);
      this.activeSockets.set(deviceId, set);

      ws.on('message', async (raw) => {
        if (!this.checkRateLimit(`ws:${deviceId}`, 25, 60_000)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Rate limit exceeded. Slow down a bit.' }));
          return;
        }
        try {
          const parsed = WsIncomingSchema.safeParse(JSON.parse(raw.toString()));
          if (!parsed.success) {
            ws.send(JSON.stringify({ type: 'error', message: 'Invalid message payload.' }));
            return;
          }
          if (parsed.data.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong' }));
            return;
          }
          if (parsed.data.type === 'status') {
            ws.send(JSON.stringify({ type: 'status', connected: true }));
            return;
          }
          if (parsed.data.type === 'chat') {
            const reply = await this.onRemoteChat(parsed.data.text);
            ws.send(JSON.stringify({ type: 'reply', text: reply }));
          }
        } catch (err) {
          ws.send(
            JSON.stringify({
              type: 'error',
              message: err instanceof Error ? err.message : 'Failed to process remote message.',
            }),
          );
        }
      });

      ws.on('close', () => {
        const s = this.activeSockets.get(deviceId);
        if (s) {
          s.delete(ws);
          if (s.size === 0) this.activeSockets.delete(deviceId);
        }
      });
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(requestedPort, '0.0.0.0', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });

    const address = server.address();
    this.port = typeof address === 'object' && address ? address.port : requestedPort;
    this.server = server;
    this.wss = wss;
    await this.regeneratePairing();
    this.logger?.info('remote', `Mobile Remote local server listening on port ${this.port}`);
    return this.getStatus();
  }

  async revokeAndDisconnect(deviceId: string): Promise<void> {
    await this.devicesRepo.revokeDevice(deviceId);
    const sockets = this.activeSockets.get(deviceId);
    if (sockets) {
      for (const ws of sockets) {
        ws.close(4003, 'Session revoked by desktop host');
      }
      this.activeSockets.delete(deviceId);
    }
  }

  async stop(): Promise<RemoteServerStatus> {
    if (this.wss) {
      for (const client of this.wss.clients) {
        client.close(1001, 'Remote server stopped');
      }
      this.wss.close();
      this.wss = null;
    }
    if (this.server) {
      await new Promise<void>((resolve) => this.server?.close(() => resolve()));
      this.server = null;
    }
    this.port = null;
    this.pairingCode = null;
    this.pairingExpiresAt = null;
    this.pairingQrDataUrl = null;
    this.activeSockets.clear();
    this.logger?.info('remote', 'Mobile Remote server stopped.');
    return this.getStatus();
  }

  getStatus(): RemoteServerStatus {
    let connectedClients = 0;
    for (const set of this.activeSockets.values()) connectedClients += set.size;
    return {
      running: Boolean(this.server),
      port: this.port,
      localUrls: this.getLocalUrls(),
      pairingCode: this.pairingCode,
      pairingQrDataUrl: this.pairingQrDataUrl,
      pairingExpiresAt: this.pairingExpiresAt ? new Date(this.pairingExpiresAt).toISOString() : null,
      connectedClients,
      devices: this.devicesRepo.listPublic(),
    };
  }
}
