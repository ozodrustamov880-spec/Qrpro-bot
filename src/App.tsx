import React, { useEffect, useState } from 'react';
import { QrCode, MessageSquare, ScanLine, History, BarChart3, Download } from 'lucide-react';
import { QrStudio } from './components/QrStudio';
import { BotSimulator } from './components/BotSimulator';
import { QrScanner } from './components/QrScanner';
import { HistoryView } from './components/HistoryView';
import { AdminView } from './components/AdminView';
import type { BotStatus, QrTypeId } from './types';

type TabId = 'studio' | 'simulator' | 'scanner' | 'history' | 'admin';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'studio', label: 'QR Studiya', icon: QrCode },
  { id: 'simulator', label: 'Bot Simulyator', icon: MessageSquare },
  { id: 'scanner', label: 'QR Skaner', icon: ScanLine },
  { id: 'history', label: 'QR Tarix', icon: History },
  { id: 'admin', label: 'Admin Panel', icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('studio');
  const [refreshKey, setRefreshKey] = useState(0);
  const [botStatus, setBotStatus] = useState<BotStatus | null>(null);
  const [prefill, setPrefill] = useState<{ type: QrTypeId; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/bot-status')
      .then((r) => r.json())
      .then((data) => setBotStatus(data))
      .catch(() => {});
  }, []);

  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  const pageTitles: Record<TabId, string> = {
    studio: 'QR Kod Studiyasi',
    simulator: 'Telegram Bot Simulyatori',
    scanner: 'QR Rasm Skaneri',
    history: 'Saqlangan QR Kodlar Tarixi',
    admin: 'Admin Panel va Statistika',
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            QR Master
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-3">
          <div className="space-y-1">
            <div className="font-medium text-slate-700">Telegram Bot</div>
            <div>
              {botStatus?.connected
                ? `Ulangan: @${botStatus.username}`
                : 'Token kutilmoqda (.env)'}
            </div>
          </div>
          <a
            href="/api/download-zip"
            download="qr-master-bot.zip"
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Loyihani ZIP yuklash
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
              {pageTitles[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span
              className={`hidden sm:inline text-xs font-medium whitespace-nowrap ${
                botStatus?.connected ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {botStatus?.connected ? `Bot faol: @${botStatus.username}` : 'Bot: .env token kutilmoqda'}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'simulator' ? 'studio' : 'simulator')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeTab === 'simulator' ? 'QR Studiyaga o‘tish' : 'Botni sinash'}
            </button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Workspace Viewport */}
        <main className="flex-1 p-5 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'studio' && (
            <QrStudio
              onSaved={bumpRefresh}
              prefillType={prefill?.type}
              prefillText={prefill?.text}
            />
          )}
          {activeTab === 'simulator' && <BotSimulator onDataChanged={bumpRefresh} />}
          {activeTab === 'scanner' && (
            <QrScanner
              onDecoded={bumpRefresh}
              onCreateFromDecoded={(type, raw) => {
                setPrefill({ type, text: raw });
                setActiveTab('studio');
              }}
            />
          )}
          {activeTab === 'history' && (
            <HistoryView
              refreshKey={refreshKey}
              onGoCreate={() => setActiveTab('studio')}
              onChanged={bumpRefresh}
            />
          )}
          {activeTab === 'admin' && <AdminView refreshKey={refreshKey} botStatus={botStatus} />}
        </main>
      </div>
    </div>
  );
}
