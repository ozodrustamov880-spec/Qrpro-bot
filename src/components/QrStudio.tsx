import React, { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, Trash2, Check, RefreshCw, Upload } from 'lucide-react';
import {
  BG_COLORS,
  FG_COLORS,
  QR_SHAPE_LIST,
  QR_TYPE_LIST,
  type QrFormatId,
  type QrHistoryItem,
  type QrShapeId,
  type QrTypeId,
} from '../types';

interface QrStudioProps {
  onSaved: () => void;
  prefillType?: QrTypeId;
  prefillText?: string;
}

export function QrStudio({ onSaved, prefillType, prefillText }: QrStudioProps) {
  const [qrType, setQrType] = useState<QrTypeId>(prefillType || 'website');
  const [fgColor, setFgColor] = useState('#0F172A');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [shape, setShape] = useState<QrShapeId>('rounded');
  const [format, setFormat] = useState<QrFormatId>('png');
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string>('');

  // Form states for all 8 QR types
  const [url, setUrl] = useState(prefillText || 'https://t.me');
  const [text, setText] = useState('QR Master — Professional QR kod generatori');
  const [ssid, setSsid] = useState('Office_WiFi');
  const [wifiPass, setWifiPass] = useState('Secure2026');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [phone, setPhone] = useState('+998901234567');
  const [emailTo, setEmailTo] = useState('info@qrmaster.uz');
  const [emailSubject, setEmailSubject] = useState('Hamkorlik taklifi');
  const [emailBody, setEmailBody] = useState('Assalomu alaykum!');
  const [tgHandle, setTgHandle] = useState('@qrmaster_uz');
  const [contactName, setContactName] = useState('Azizbek Karimov');
  const [contactPhone, setContactPhone] = useState('+998901234567');
  const [contactEmail, setContactEmail] = useState('azizbek@company.uz');
  const [contactOrg, setContactOrg] = useState('QR Master Studio');
  const [lat, setLat] = useState('41.311081');
  const [lng, setLng] = useState('69.240562');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaName, setMediaName] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [previewPng, setPreviewPng] = useState<string>('');
  const [previewPayload, setPreviewPayload] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedItem, setSavedItem] = useState<QrHistoryItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (prefillType) setQrType(prefillType);
    if (prefillText) {
      if (prefillType === 'website') setUrl(prefillText);
      else if (prefillType === 'text') setText(prefillText);
    }
  }, [prefillType, prefillText]);

  function buildFormData() {
    switch (qrType) {
      case 'website':
        return { url };
      case 'text':
        return { text };
      case 'image':
      case 'video':
      case 'file':
        return { url: mediaUrl, name: mediaName };
      case 'wifi':
        return { ssid, password: wifiPass, encryption: wifiEnc };
      case 'phone':
        return { phone };
      case 'email':
        return { to: emailTo, subject: emailSubject, body: emailBody };
      case 'telegram':
        return { username: tgHandle };
      case 'contact':
        return { fullName: contactName, phone: contactPhone, email: contactEmail, org: contactOrg };
      case 'location':
        return { lat: Number(lat), lng: Number(lng) };
    }
  }

  async function refreshPreview() {
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await fetch('/api/qr/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrType,
          data: buildFormData(),
          fgColor,
          bgColor,
          shape,
          logoBase64,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || 'Oldindan ko‘rishda xatolik');
        return;
      }
      setPreviewPng(json.pngBase64);
      setPreviewPayload(json.payload);
    } catch {
      setError('Server bilan aloqa uzildi');
    } finally {
      setLoadingPreview(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      refreshPreview();
    }, 240);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    qrType,
    fgColor,
    bgColor,
    shape,
    logoBase64,
    url,
    text,
    ssid,
    wifiPass,
    wifiEnc,
    phone,
    emailTo,
    emailSubject,
    emailBody,
    tgHandle,
    contactName,
    contactPhone,
    contactEmail,
    contactOrg,
    lat,
    lng,
    mediaUrl,
    mediaName,
  ]);

  async function handleMediaUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingMedia(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('userId', 'web_studio');
      const res = await fetch('/api/media/upload', { method: 'POST', body: form });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || 'Media yuklashda xatolik');
        return;
      }
      setMediaUrl(json.url);
      setMediaName(json.originalName || file.name);
    } catch {
      setError('Media faylni yuklab bo‘lmadi');
    } finally {
      setUploadingMedia(false);
    }
  }

  function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveAndDownload() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/qr/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrType,
          data: buildFormData(),
          fgColor,
          bgColor,
          shape,
          format,
          logoBase64,
          userId: 'web_studio',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || 'Saqlashda xatolik');
        return;
      }
      setSavedItem(json.item);
      setPreviewPng(json.pngBase64);
      onSaved();
    } catch {
      setError('Server bilan aloqa xatoligi');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Type + Content + Design */}
      <div className="lg:col-span-7 space-y-6">
        {/* QR Type Selector */}
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">1. QR kod turini tanlang</h2>
            <span className="text-xs text-slate-500">11 ta format</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {QR_TYPE_LIST.map((t) => {
              const active = qrType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setQrType(t.id);
                    setSavedItem(null);
                  }}
                  className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-700 border-blue-700 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-sm font-medium whitespace-nowrap truncate">{t.label}</div>
                  <div className={`text-xs truncate ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                    {t.hint}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Form Fields */}
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">2. Ma’lumotlarni kiriting</h2>

          {qrType === 'website' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Sayt manzili (URL)</label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {qrType === 'text' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Matn mazmuni</label>
              <textarea
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="QR kodga joylanadigan matnni yozing..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {(qrType === 'image' || qrType === 'video' || qrType === 'file') && (
            <div className="space-y-4">
              <div>
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept={
                    qrType === 'image'
                      ? 'image/*'
                      : qrType === 'video'
                        ? 'video/*'
                        : '*/*'
                  }
                  onChange={handleMediaUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => mediaInputRef.current?.click()}
                  className="w-full py-4 px-4 border-2 border-dashed border-slate-300 hover:border-blue-600 rounded-xl bg-slate-50 hover:bg-blue-50/40 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-6 h-6 text-slate-500" />
                  <span className="text-sm font-medium text-slate-800">
                    {uploadingMedia
                      ? 'Yuklanmoqda...'
                      : qrType === 'image'
                        ? 'Kompyuter yoki telefondan rasm yuklash'
                        : qrType === 'video'
                          ? 'Video fayl yuklash (MP4 / MOV, 35 MB gacha)'
                          : 'Audio, PDF yoki istalgan fayl yuklash'}
                  </span>
                  {mediaName && (
                    <span className="text-xs text-emerald-700 font-medium">
                      Yuklangan: {mediaName}
                    </span>
                  )}
                </button>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Yoki to‘g‘ridan-to‘g‘ri havola (URL) kiriting
                </label>
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder={
                    qrType === 'video'
                      ? 'https://youtube.com/watch?v=...'
                      : 'https://example.com/media'
                  }
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {qrType === 'wifi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Tarmoq nomi (SSID)</label>
                <input
                  type="text"
                  value={ssid}
                  onChange={(e) => setSsid(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Xavfsizlik turi</label>
                <select
                  value={wifiEnc}
                  onChange={(e) => setWifiEnc(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="WPA">WPA / WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Parolsiz (Ochiq)</option>
                </select>
              </div>
              {wifiEnc !== 'nopass' && (
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Wi-Fi paroli</label>
                  <input
                    type="text"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}
            </div>
          )}

          {qrType === 'phone' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Telefon raqami</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+998901234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {qrType === 'email' && (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email manzili</label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Mavzu (ixtiyoriy)</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Xabar matni (ixtiyoriy)</label>
                <textarea
                  rows={2}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {qrType === 'telegram' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Telegram username yoki t.me havola
              </label>
              <input
                type="text"
                value={tgHandle}
                onChange={(e) => setTgHandle(e.target.value)}
                placeholder="@username"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {qrType === 'contact' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">To‘liq ism</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Telefon raqami</label>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email (ixtiyoriy)</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Tashkilot (ixtiyoriy)</label>
                <input
                  type="text"
                  value={contactOrg}
                  onChange={(e) => setContactOrg(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {qrType === 'location' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Kenglik (Latitude)</label>
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Uzunlik (Longitude)</label>
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}
        </section>

        {/* Design & Logo Customization */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <h2 className="text-base font-semibold text-slate-900">3. Dizayn, shakl va markaziy logo</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-700">QR rangi</span>
                <span className="text-xs font-mono text-slate-500">{fgColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {FG_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() => setFgColor(c.hex)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                      fgColor.toUpperCase() === c.hex ? 'ring-2 ring-blue-600 ring-offset-1 border-slate-900' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {fgColor.toUpperCase() === c.hex && <Check className="w-4 h-4 text-white" />}
                  </button>
                ))}
                <input
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value.toUpperCase())}
                  title="Maxsus rang tanlash"
                  className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-700">Fon rangi</span>
                <span className="text-xs font-mono text-slate-500">{bgColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {BG_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() => setBgColor(c.hex)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer ${
                      bgColor.toUpperCase() === c.hex ? 'ring-2 ring-blue-600 ring-offset-1 border-slate-900' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {bgColor.toUpperCase() === c.hex && (
                      <Check className={`w-4 h-4 ${c.hex === '#09090B' ? 'text-white' : 'text-slate-900'}`} />
                    )}
                  </button>
                ))}
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value.toUpperCase())}
                  title="Maxsus fon tanlash"
                  className="w-8 h-8 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                />
              </div>
            </div>
          </div>

          {/* Shape selector */}
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">Nuqtalar shakli</span>
            <div className="flex flex-wrap gap-2">
              {QR_SHAPE_LIST.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setShape(s.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    shape === s.id
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Logo upload */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-700">Markaziy logo</div>
              <div className="text-xs text-slate-500">
                {logoBase64 ? `Biriktirilgan: ${logoName || 'Logotip'}` : 'Ixtiyoriy PNG/JPG logotip yuklang'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                {logoBase64 ? 'Logoni almashtirish' : 'Logo yuklash'}
              </button>
              {logoBase64 && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoBase64(null);
                    setLogoName('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  O‘chirish
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Right column: Live Preview & Export */}
      <div className="lg:col-span-5 lg:sticky lg:top-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Jonli ko‘rinish</h3>
              <p className="text-xs text-slate-500">Haqiqiy skanerlanadigan QR kod</p>
            </div>
            {loadingPreview && <RefreshCw className="w-4 h-4 text-slate-400 animate-spin" />}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 flex items-center justify-center min-h-[300px]">
            {error ? (
              <div className="text-center text-sm text-red-600 max-w-xs">{error}</div>
            ) : previewPng ? (
              <img
                src={previewPng}
                alt="QR kod ko‘rinishi"
                className="w-64 h-64 object-contain rounded-lg shadow-sm"
              />
            ) : (
              <div className="text-sm text-slate-400">QR kod tayyorlanmoqda...</div>
            )}
          </div>

          {previewPayload && !error && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              <div className="text-xs text-slate-500 mb-1">Kodlangan ma’lumot</div>
              <div className="text-xs font-mono text-slate-800 break-all line-clamp-2">{previewPayload}</div>
            </div>
          )}

          <div>
            <div className="text-sm font-medium text-slate-700 mb-2">Asosiy eksport formati</div>
            <div className="grid grid-cols-3 gap-2">
              {(['png', 'jpg', 'svg'] as QrFormatId[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`py-2 text-sm font-mono font-medium rounded-lg border transition-colors cursor-pointer ${
                    format === fmt
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saving || Boolean(error)}
            onClick={handleSaveAndDownload}
            className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {saving ? 'Saqlanmoqda...' : 'Tarixga saqlash va yuklab olishga tayyorlash'}
          </button>

          {savedItem && (
            <div className="pt-3 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-medium text-emerald-700">
                QR kod #{savedItem.id} SQLite bazasiga saqlandi. Istalgan formatda yuklab oling:
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['png', 'jpg', 'svg'] as QrFormatId[]).map((fmt) => (
                  <a
                    key={fmt}
                    href={`/api/qr/download/${savedItem.id}/${fmt}`}
                    download={`qrmaster_${savedItem.id}.${fmt}`}
                    className="py-2 px-3 text-center text-xs font-mono font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors"
                  >
                    {fmt.toUpperCase()} yuklash
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
