import React, { useEffect, useState } from 'react';
import { Send, ShieldBan, ShieldCheck, RefreshCw } from 'lucide-react';
import { QR_TYPE_LIST, type AdminStats, type AdminUser, type BotStatus } from '../types';

interface AdminViewProps {
  refreshKey: number;
  botStatus: BotStatus | null;
}

export function AdminView({ refreshKey, botStatus }: AdminViewProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [broadcastResult, setBroadcastResult] = useState<string | null>(null);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  async function loadAdminData() {
    const [statsRes, usersRes] = await Promise.all([
      fetch('/api/admin/stats'),
      fetch('/api/admin/users?limit=50'),
    ]);
    const statsJson = await statsRes.json();
    const usersJson = await usersRes.json();
    if (statsJson.ok) setStats(statsJson.stats);
    if (usersJson.ok) setUsers(usersJson.items || []);
  }

  useEffect(() => {
    loadAdminData();
  }, [refreshKey]);

  async function handleToggleBan(id: string) {
    const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}/ban`, {
      method: 'POST',
    });
    const json = await res.json();
    if (json.ok) {
      loadAdminData();
    }
  }

  async function handleBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!broadcastMsg.trim()) return;
    setSendingBroadcast(true);
    setBroadcastResult(null);
    try {
      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: broadcastMsg }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBroadcastResult(json.error || 'Yuborishda xatolik');
      } else {
        setBroadcastResult(`Yuborildi: ${json.sent} ta · Yetkazilmadi: ${json.failed} ta`);
        setBroadcastMsg('');
      }
    } finally {
      setSendingBroadcast(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Jami foydalanuvchilar</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {stats?.totalUsers ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Telegram: {stats?.telegramUsers ?? 0} · Bugun faol: {stats?.activeToday ?? 0}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Yaratilgan QR kodlar</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {stats?.totalQrs ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Bugun: {stats?.qrsToday ?? 0} · Logotipli: {stats?.logoQrs ?? 0}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Skanerlangan QR rasmlar</div>
          <div className="text-2xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {stats?.totalScans ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">Sharp + jsQR dekoder</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">Telegram Bot holati</div>
          <div
            className={`text-base font-semibold mt-1.5 ${
              botStatus?.connected ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {botStatus?.connected ? `@${botStatus.username}` : 'Token kutilmoqda'}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            {botStatus?.connected ? '24/7 Polling faol' : '.env fayliga BOT_TOKEN kiriting'}
          </div>
        </div>
      </div>

      {/* Breakdown + Broadcast */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">QR turlari bo‘yicha taqsimot</h2>
            <button
              type="button"
              onClick={loadAdminData}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              title="Yangilash"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          {stats?.byType && stats.byType.length > 0 ? (
            <div className="space-y-3">
              {stats.byType.map((row) => {
                const pct = stats.totalQrs ? Math.round((row.count / stats.totalQrs) * 100) : 0;
                const label = QR_TYPE_LIST.find((t) => t.id === row.qr_type)?.label || row.qr_type;
                return (
                  <div key={row.qr_type} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{label}</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-700 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-slate-500 py-6 text-center">Hali statistika ma’lumotlari yo‘q.</div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Telegram e’lon yuborish (Broadcast)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Botdan foydalangan barcha faol Telegram foydalanuvchilariga xabar yuboring.
            </p>
          </div>

          <form onSubmit={handleBroadcast} className="space-y-3">
            <textarea
              rows={3}
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              placeholder="E’lon matnini kiriting..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {broadcastResult && <span className="text-slate-800 font-medium">{broadcastResult}</span>}
              </div>
              <button
                type="submit"
                disabled={sendingBroadcast || !broadcastMsg.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {sendingBroadcast ? 'Yuborilmoqda...' : 'Barchaga yuborish'}
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-2">
            <div className="font-medium text-slate-800">24/7 Hosting va .env sozlamalari</div>
            <div>
              • <code className="bg-slate-100 px-1.5 py-0.5 rounded">BOT_TOKEN</code> — @BotFather tokeni
            </div>
            <div>
              • <code className="bg-slate-100 px-1.5 py-0.5 rounded">ADMIN_IDS</code> — Admin Telegram ID raqamlari
            </div>
            <div>
              • <code className="bg-slate-100 px-1.5 py-0.5 rounded">GET /health</code> — Uptime monitoring endpoint
            </div>
            <div className="pt-1">
              <a
                href="/api/download-zip"
                download="qr-master-bot.zip"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
              >
                Loyiha ZIP arxivini yuklab olish
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Foydalanuvchilar ro‘yxati</h2>
          <span className="text-xs text-slate-500 tabular-nums">{users.length} ta yozuv</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Foydalanuvchi</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4 text-right">QR soni</th>
                <th className="py-3 px-4 text-right">Skaner</th>
                <th className="py-3 px-4">Holat</th>
                <th className="py-3 px-4 text-right">Boshqaruv</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {users.map((u) => (
                <tr key={u.telegram_id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">{u.telegram_id}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{u.first_name || 'Noma’lum'}</div>
                    <div className="text-xs text-slate-500">{u.username ? `@${u.username}` : '—'}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono text-slate-700">{u.role}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{u.qr_count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{u.scan_count}</td>
                  <td className="py-3 px-4">
                    <span className={`text-xs font-medium ${u.is_banned ? 'text-red-700' : 'text-emerald-700'}`}>
                      {u.is_banned ? 'Bloklangan' : 'Faol'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {u.telegram_id !== 'web_studio' && u.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => handleToggleBan(u.telegram_id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                          u.is_banned
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        {u.is_banned ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Faollashtirish
                          </>
                        ) : (
                          <>
                            <ShieldBan className="w-3.5 h-3.5" />
                            Bloklash
                          </>
                        )}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
