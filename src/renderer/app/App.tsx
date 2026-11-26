import React from 'react';
import { AuraProvider, useAura } from '../hooks/useAuraContext.js';
import { AppShell } from '../layouts/AppShell.js';
import { ModalsAndToasts } from '../components/ModalsAndToasts.js';
import { OverviewPage } from '../pages/OverviewPage.js';
import { CompanionPage } from '../pages/CompanionPage.js';
import { VoiceStudioPage } from '../pages/VoiceStudioPage.js';
import { VoiceLabPage } from '../pages/VoiceLabPage.js';
import { MemoryPage } from '../pages/MemoryPage.js';
import { ProjectsPage } from '../pages/ProjectsPage.js';
import { TasksPage } from '../pages/TasksPage.js';
import { PcToolsPage } from '../pages/PcToolsPage.js';
import { ScreenVisionPage } from '../pages/ScreenVisionPage.js';
import { BriefingPage } from '../pages/BriefingPage.js';
import { MobileRemotePage } from '../pages/MobileRemotePage.js';
import { SettingsPage } from '../pages/SettingsPage.js';
import { DiagnosticsPage } from '../pages/DiagnosticsPage.js';
import { OnboardingPage } from '../pages/OnboardingPage.js';

const ActiveScreen: React.FC = () => {
  const { activePage, settings } = useAura();

  if (!settings) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: '#0d0604', color: '#f6eee8' }}>
        Loading AURA Personal AI...
      </div>
    );
  }

  if (activePage === 'onboarding') {
    return (
      <div style={{ height: '100vh', overflowY: 'auto', padding: 20, background: 'var(--bg-primary)' }}>
        <OnboardingPage />
      </div>
    );
  }

  return (
    <AppShell>
      {activePage === 'overview' && <OverviewPage />}
      {activePage === 'companion' && <CompanionPage />}
      {activePage === 'voice-studio' && <VoiceStudioPage />}
      {activePage === 'voice-lab' && <VoiceLabPage />}
      {activePage === 'memory' && <MemoryPage />}
      {activePage === 'projects' && <ProjectsPage />}
      {activePage === 'tasks' && <TasksPage />}
      {activePage === 'pc-tools' && <PcToolsPage />}
      {activePage === 'screen-vision' && <ScreenVisionPage />}
      {activePage === 'briefing' && <BriefingPage />}
      {activePage === 'mobile-remote' && <MobileRemotePage />}
      {activePage === 'settings' && <SettingsPage />}
      {activePage === 'diagnostics' && <DiagnosticsPage />}
    </AppShell>
  );
};

export const App: React.FC = () => (
  <AuraProvider>
    <ActiveScreen />
    <ModalsAndToasts />
  </AuraProvider>
);
