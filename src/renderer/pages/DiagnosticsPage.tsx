import React, { useEffect, useState } from 'react';
import { Activity, Download, FolderOpen, RefreshCw } from 'lucide-react';
import { VERIFIED_MODEL_REGISTRY } from '../../shared/constants/models.js';
import type { DiagnosticsSnapshot } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

export const DiagnosticsPage: React.FC = () => {
  const { pushToast } = useAura();
  const [diag, setDiag] = useState<DiagnosticsSnapshot | null>(null);

  const load = async () => {
    const snap = await window.aura.diagnostics.get();
    setDiag(snap);
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={20} color="#ffb05c" />
            <span>About &amp; System Diagnostics</span>
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Live environment diagnostics, verified Free-Tier model registry, Windows speech voices, and redacted logs.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="aura-btn-glass" onClick={() => void load()}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
          <button type="button" className="aura-btn-glass" onClick={() => void window.aura.diagnostics.openUserDataDir()}>
            <FolderOpen size={14} />
            <span>Data Folder</span>
          </button>
          <button
            type="button"
            className="aura-btn-primary"
            onClick={async () => {
              const res = await window.aura.diagnostics.exportBackup();
              if (res.exported) pushToast('success', 'Backup Saved', res.filePath ?? '');
            }}
          >
            <Download size={14} />
            <span>Export Backup</span>
          </button>
        </div>
      </div>

      {diag && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="aura-card" style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Runtime &amp; Security Health</div>
            <div><strong>App Version:</strong> {diag.appVersion}</div>
            <div><strong>Electron / Node:</strong> {diag.electronVersion} / {diag.nodeVersion}</div>
            <div><strong>OS:</strong> {diag.platform} {diag.arch} ({diag.osRelease})</div>
            <div>
              <strong>RAM:</strong> {(diag.freeRamBytes / 1024 ** 3).toFixed(2)} GB free / {(diag.totalRamBytes / 1024 ** 3).toFixed(2)} GB total
            </div>
            <div><strong>OS Credential Encryption:</strong> {diag.encryptionAvailable ? 'Available (safeStorage)' : 'Unavailable'}</div>
            <div><strong>Free-Only Mode:</strong> {diag.freeOnlyMode ? 'Enforced ($0/month)' : 'Disabled'}</div>
            <div><strong>User Data Path:</strong> <code>{diag.userDataPath}</code></div>
          </div>

          <div className="aura-card" style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Repositories &amp; Windows Speech</div>
            <div><strong>Memories:</strong> {diag.storageStats.memoriesCount}</div>
            <div><strong>Projects:</strong> {diag.storageStats.projectsCount}</div>
            <div><strong>Tasks:</strong> {diag.storageStats.tasksCount}</div>
            <div><strong>Conversations:</strong> {diag.storageStats.conversationsCount}</div>
            <div><strong>Cached Briefings:</strong> {diag.storageStats.briefingsCount}</div>
            <div style={{ marginTop: 4 }}>
              <strong>Installed Windows Voices:</strong>{' '}
              {diag.installedWindowsVoices.length === 0
                ? 'None detected'
                : diag.installedWindowsVoices.map((v) => `${v.name} (${v.culture})`).join(', ')}
            </div>
          </div>
        </div>
      )}

      {/* Verified Model Registry */}
      <div className="aura-card">
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 10 }}>Verified Gemini Model Registry (2026-11-26)</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th style={{ padding: '6px 8px' }}>Model ID</th>
                <th style={{ padding: '6px 8px' }}>Purpose</th>
                <th style={{ padding: '6px 8px' }}>Free Tier</th>
                <th style={{ padding: '6px 8px' }}>Status</th>
                <th style={{ padding: '6px 8px' }}>Notes</th>
              </tr>
            </thead>
            <tbody>
              {VERIFIED_MODEL_REGISTRY.map((m) => (
                <tr key={m.modelId} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '7px 8px' }}><code>{m.modelId}</code></td>
                  <td style={{ padding: '7px 8px' }}>{m.purpose}</td>
                  <td style={{ padding: '7px 8px' }}>
                    <span className={`aura-badge ${m.freeTierEligible ? 'success' : 'danger'}`}>
                      {m.freeTierEligible ? 'Free Eligible' : 'Paid Only'}
                    </span>
                  </td>
                  <td style={{ padding: '7px 8px' }}>{m.status}</td>
                  <td style={{ padding: '7px 8px', color: 'var(--text-secondary)' }}>{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Redacted Logs */}
      <div className="aura-card">
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>Recent Redacted Logs</div>
        <div style={{ maxHeight: 220, overflowY: 'auto', fontFamily: 'monospace', fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {diag?.recentLogs.map((l, idx) => (
            <div key={idx}>
              [{l.timestamp}] [{l.level.toUpperCase()}] [{l.scope}] {l.message}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
