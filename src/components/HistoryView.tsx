import React, { useEffect, useState } from 'react';
import { Search, Trash2, Download, Plus } from 'lucide-react';
import { QR_TYPE_LIST, type QrFormatId, type QrHistoryItem } from '../types';

interface HistoryViewProps {
  refreshKey: number;
  onGoCreate: () => void;
  onChanged: () => void;
}

export function HistoryView({ refreshKey, onGoCreate, onChanged }: HistoryViewProps) {
  const [items, setItems] = useState<QrHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  async function fetchHistory() {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        limit: '50',
        type: typeFilter,
        search,
      });
      const res = await fetch(`/api/history?${params.toString()}`);
      const json = await res.json();
      if (json.ok) {
        setItems(json.items || []);
        setTotal(json.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, typeFilter, search]);

  async function handleDelete(id: number) {
    await fetch(`/api/history/${id}`, { method: 'DELETE' });
    fetchHistory();
    onChanged();
  }

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nomi, ma’lumot yoki foydalanuvchi bo‘yicha qidirish..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Barcha turlar</option>
            {QR_TYPE_LIST.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500 tabular-nums">
          Jami saqlangan: <span className="font-semibold text-slate-900">{total}</span> ta
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-3">
            <div className="text-sm font-medium text-slate-700">Saqlangan QR kodlar topilmadi</div>
            <p className="text-xs text-slate-500">
              Yangi QR kod yarating — barcha yozuvlar SQLite bazasida saqlanadi.
            </p>
            <button
              type="button"
              onClick={onGoCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Birinchi QR kodni yaratish
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Nomi va turi</th>
                  <th className="py-3 px-4">Dizayn</th>
                  <th className="py-3 px-4">Sana</th>
                  <th className="py-3 px-4 text-right">Yuklab olish / Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">#{item.id}</td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-medium text-slate-900 truncate">{item.title}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {QR_TYPE_LIST.find((t) => t.id === item.qr_type)?.label || item.qr_type}
                        {' · '}
                        {item.username ? `@${item.username}` : item.first_name || item.user_id}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 text-xs text-slate-600">
                        <span
                          className="w-4 h-4 rounded border border-slate-300 inline-block shrink-0"
                          style={{ backgroundColor: item.fg_color }}
                        />
                        <span className="font-mono">{item.shape}</span>
                        {item.has_logo ? <span>· Logo</span> : null}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {item.created_at.slice(0, 16)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {(['png', 'jpg', 'svg'] as QrFormatId[]).map((fmt) => (
                          <a
                            key={fmt}
                            href={`/api/qr/download/${item.id}/${fmt}`}
                            download={`qrmaster_${item.id}.${fmt}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-medium text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded-md transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            {fmt.toUpperCase()}
                          </a>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          title="O‘chirish"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
