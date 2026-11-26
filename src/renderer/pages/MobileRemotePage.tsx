import React, { useEffect, useState } from 'react';
import { QrCode, RefreshCw, Shield, Smartphone, Wifi, WifiOff, XCircle } from 'lucide-react';
import type { RemoteServerStatus } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

export const MobileRemotePage: React.FC = () => {
  const { pushToast } = useAura();
  const [status, setStatus] = useState<RemoteServerStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStatus = async () => {
    const st = await window.aura.remote.status();
    setStatus(st);
  };

  useEffect(() => {
    void loadStatus();
    const unsub = window.aura.events.onRemoteStatus((next) => {
      setStatus(next as RemoteServerStatus);
    });
    return unsub;
  }, []);

  const toggleServer = async () => {
    setBusy(true);
    try {
      const st = status?.running ? await window.aura.remote.stop() : await window.aura.remote.start();
      setStatus(st);
      pushToast('info', st.running ? 'Remote Server Started' : 'Remote Server Stopped', st.running ? `Listening on port ${st.port}` : 'Mobile remote disabled.');
    } catch (err) {
      pushToast('error', 'Remote Error', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Mobile Remote (Local Wi-Fi Pairing)</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Disabled by default. Connects only over your local network with random single-use pairing codes, short-lived hashed session tokens, rate limits, and instant revocation. No paid tunnels!
          </p>
        </div>

        <button
          type="button"
          className={status?.running ? 'aura-btn-danger' : 'aura-btn-primary'}
          disabled={busy}
          onClick={() => void toggleServer()}
        >
          {status?.running ? <WifiOff size={16} /> : <Wifi size={16} />}
          <span>{status?.running ? 'Stop Mobile Remote' : 'Activate Mobile Remote'}</span>
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {/* QR & Pairing Card */}
        <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
            <QrCode size={18} color="#ffb05c" />
            <span>QR Pairing &amp; Local URL</span>
          </div>

          {!status?.running ? (
            <div style={{ padding: 28, color: 'var(--text-secondary)', fontSize: 13.5 }}>
              Activate Mobile Remote above to generate a local Wi-Fi QR code and single-use pairing secret.
            </div>
          ) : (
            <>
              {status.pairingQrDataUrl && (
                <img
                  src={status.pairingQrDataUrl}
                  alt="Mobile Remote QR Code"
                  style={{ width: 210, height: 210, borderRadius: 16, border: '1px solid var(--border-bright)' }}
                />
              )}
              <div style={{ fontSize: 13 }}>
                Pairing Code:{' '}
                <strong style={{ fontSize: 17, letterSpacing: 2, color: 'var(--accent-amber)' }}>
                  {status.pairingCode}
                </strong>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {status.localUrls.map((u) => (
                  <div key={u}>
                    <code>{u}</code>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="aura-btn-glass"
                onClick={async () => {
                  const next = await window.aura.remote.regeneratePairing();
                  setStatus(next);
                  pushToast('info', 'Pairing Rotated', 'New single-use pairing code generated.');
                }}
              >
                <RefreshCw size={14} />
                <span>Rotate Pairing Code</span>
              </button>
            </>
          )}
        </div>

        {/* Paired Devices & Security Boundaries */}
        <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
              <Smartphone size={17} color="#ffb05c" />
              <span>Paired Devices ({status?.devices.length ?? 0})</span>
            </div>
            <span className="aura-badge">{status?.connectedClients ?? 0} Active WS</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
            {!status || status.devices.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No mobile devices paired yet.</div>
            ) : (
              status.devices.map((d) => (
                <div
                  key={d.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 12px',
                    borderRadius: 12,
                    background: 'rgba(13,6,4,0.55)',
                    border: '1px solid rgba(255,106,26,0.18)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{d.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {d.revoked ? 'Revoked' : `Expires ${new Date(d.expiresAt).toLocaleTimeString()}`}
                    </div>
                  </div>
                  {!d.revoked && (
                    <button
                      type="button"
                      className="aura-btn-danger"
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={async () => {
                        const next = await window.aura.remote.revokeDevice(d.id);
                        setStatus(next);
                        pushToast('info', 'Device Revoked', `Disconnected ${d.name}`);
                      }}
                    >
                      <XCircle size={13} />
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div
            style={{
              padding: 10,
              borderRadius: 12,
              background: 'rgba(255,106,26,0.08)',
              border: '1px solid var(--border-subtle)',
              fontSize: 12,
              color: 'var(--text-secondary)',
              lineHeight: 1.5,
            }}
          >
            <strong style={{ color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Shield size={13} /> Security Boundary
            </strong>
            Local Wi-Fi / LAN access only. No paid relay or open internet port is opened automatically, and unrestricted OS tool execution is disabled for mobile clients.
          </div>
        </div>
      </div>
    </div>
  );
};
