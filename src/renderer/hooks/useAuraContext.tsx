import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  ApiKeyStatus,
  AppSettings,
  BriefingCard,
  LiveSessionState,
  PageId,
  ProjectTask,
} from '../../shared/types/index.js';
import { liveVoiceEngine } from '../voice/live-voice-engine.js';

export interface ToastNotice {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  createdAt: string;
}

export interface ApprovalRequest {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  reason: string;
  createdAt: string;
}

interface AuraContextValue {
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  settings: AppSettings | null;
  refreshSettings: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<{ ok: boolean; error?: string }>;
  keyStatus: ApiKeyStatus | null;
  refreshKeyStatus: () => Promise<void>;
  liveState: LiveSessionState;
  audioLevels: { inputLevel: number; outputLevel: number };
  latestBriefing: BriefingCard | null;
  refreshLatestBriefing: () => Promise<void>;
  tasks: ProjectTask[];
  refreshTasks: () => Promise<void>;
  toasts: ToastNotice[];
  pushToast: (kind: ToastNotice['kind'], title: string, message: string) => void;
  dismissToast: (id: string) => void;
  pendingApproval: ApprovalRequest | null;
  resolveApproval: (approved: boolean) => Promise<void>;
  openApiSetupModal: boolean;
  setOpenApiSetupModal: (open: boolean) => void;
}

const AuraContext = createContext<AuraContextValue | null>(null);

export const AuraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [keyStatus, setKeyStatus] = useState<ApiKeyStatus | null>(null);
  const [liveState, setLiveState] = useState<LiveSessionState>(() => liveVoiceEngine.getState());
  const [audioLevels, setAudioLevels] = useState({ inputLevel: 0, outputLevel: 0 });
  const [latestBriefing, setLatestBriefing] = useState<BriefingCard | null>(null);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [pendingApproval, setPendingApproval] = useState<ApprovalRequest | null>(null);
  const [openApiSetupModal, setOpenApiSetupModal] = useState(false);

  const pushToast = useCallback((kind: ToastNotice['kind'], title: string, message: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, kind, title, message, createdAt: new Date().toISOString() }, ...prev.slice(0, 6)]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshSettings = useCallback(async () => {
    const s = await window.aura.settings.get();
    setSettings(s);
    document.documentElement.setAttribute('data-theme', s.appearance.theme);
    document.documentElement.setAttribute('data-reduced-motion', String(s.appearance.reducedMotion));
    if (!s.general.onboardingCompleted) {
      setActivePage('onboarding');
    }
  }, []);

  const refreshKeyStatus = useCallback(async () => {
    const st = await window.aura.secrets.status();
    setKeyStatus(st);
  }, []);

  const refreshLatestBriefing = useCallback(async () => {
    const res = await window.aura.briefing.list(false);
    setLatestBriefing(res.cards[0] ?? null);
  }, []);

  const refreshTasks = useCallback(async () => {
    const list = await window.aura.tasks.list({});
    setTasks(list);
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const res = await window.aura.settings.update(patch);
      setSettings(res.settings);
      document.documentElement.setAttribute('data-theme', res.settings.appearance.theme);
      document.documentElement.setAttribute('data-reduced-motion', String(res.settings.appearance.reducedMotion));
      if (res.shortcutResult && !res.shortcutResult.ok) {
        pushToast('warning', 'Shortcut Conflict', res.shortcutResult.error ?? 'Could not register global shortcut.');
        return { ok: false, error: res.shortcutResult.error };
      }
      return { ok: true };
    },
    [pushToast],
  );

  const resolveApproval = useCallback(
    async (approved: boolean) => {
      if (!pendingApproval) return;
      await window.aura.tools.resolveApproval(pendingApproval.id, approved);
      setPendingApproval(null);
    },
    [pendingApproval],
  );

  useEffect(() => {
    void refreshSettings();
    void refreshKeyStatus();
    void refreshLatestBriefing();
    void refreshTasks();

    const unsubLive = liveVoiceEngine.subscribe((snapshot, levels) => {
      setLiveState(snapshot);
      setAudioLevels(levels);
    });

    const unsubNav = window.aura.events.onNavigate((page) => {
      setActivePage(page);
    });

    const unsubPtt = window.aura.events.onPushToTalk(() => {
      setActivePage('voice-studio');
    });

    const unsubApproval = window.aura.events.onApprovalRequest((req) => {
      setPendingApproval(req);
    });

    return () => {
      unsubLive();
      unsubNav();
      unsubPtt();
      unsubApproval();
    };
  }, [refreshKeyStatus, refreshLatestBriefing, refreshSettings, refreshTasks]);

  return (
    <AuraContext.Provider
      value={{
        activePage,
        setActivePage,
        settings,
        refreshSettings,
        updateSettings,
        keyStatus,
        refreshKeyStatus,
        liveState,
        audioLevels,
        latestBriefing,
        refreshLatestBriefing,
        tasks,
        refreshTasks,
        toasts,
        pushToast,
        dismissToast,
        pendingApproval,
        resolveApproval,
        openApiSetupModal,
        setOpenApiSetupModal,
      }}
    >
      {children}
    </AuraContext.Provider>
  );
};

export function useAura(): AuraContextValue {
  const ctx = useContext(AuraContext);
  if (!ctx) throw new Error('useAura must be used inside AuraProvider');
  return ctx;
}
