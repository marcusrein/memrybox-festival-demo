import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardOverviewTab from './components/DashboardOverviewTab';
import DashboardAnalyticsTab from './components/DashboardAnalyticsTab';
import DashboardManageTab from './components/DashboardManageTab';

import type { Screen } from '../types';

interface DemoDashboardScreenProps {
  onNavigate: (screen: Screen, params?: Record<string, unknown>) => void;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: '📊' },
  { id: 'analytics', label: 'Analytics', icon: '📈' },
  { id: 'manage', label: 'Manage', icon: '⚙️' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function DemoDashboardScreen({ onNavigate }: DemoDashboardScreenProps) {
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex flex-col">
      {/* Header */}
      <header className="px-4 pt-6 pb-3">
        <button
          onClick={() => onNavigate('demo')}
          className="text-white/60 hover:text-white text-sm flex items-center gap-1 transition-colors mb-2"
        >
          ← Back to Hub
        </button>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          🏢 Business Dashboard
        </h1>
        <p className="text-white/50 text-sm">Soundwave 2026 — Organizer View</p>
      </header>

      {/* Tab Bar */}
      <nav className="px-4 mb-2">
        <div className="flex gap-1 bg-white/5 rounded-xl p-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                  : 'text-white/50 hover:text-white/70'
              }`}
            >
              <span className="text-base">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </nav>

      {/* Tab Content */}
      <div className="flex-1 px-4 pb-6 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'overview' && <DashboardOverviewTab />}
            {activeTab === 'analytics' && <DashboardAnalyticsTab />}
            {activeTab === 'manage' && <DashboardManageTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
