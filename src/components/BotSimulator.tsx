import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Send, RotateCcw } from 'lucide-react';
import {
  BG_COLORS,
  FG_COLORS,
  QR_SHAPE_LIST,
  type AdminStats,
  type QrFormatId,
  type QrHistoryItem,
  type QrShapeId,
  type QrTypeId,
} from '../types';

interface InlineButton {
  text: string;
  action: string;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  image?: string;
  buttons?: InlineButton[][];
  downloadId?: number;
}

interface BotSimulatorProps {
  onDataChanged: () => void;
}

export function BotSimulator({ onDataChanged }: BotSimulatorProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [fgColor, setFgColor] = useState('#0F172A');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [shape, setShape] = useState<QrShapeId>('rounded');
  const [format, setFormat] = useState<QrFormatId>('png');
  const [logoBase64, setLogoBase64] = useState<string | null>(null);

  const [mode, setMode] = useState<string | null>(null);
  const [wizard, setWizard] = useState<{ type: QrTypeId; step: number; data: Record<string, any> } | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function pushMessage(msg: Omit<ChatMessage, 'id'>) {
    setMessages((prev) => [...prev, { ...msg, id: `${Date.now()}-${Math.random()}` }]);
  }

  function mainMenuButtons(): InlineButton[][] {
    return [
      [
        { text: 'QR kod yaratish', action: 'menu:create' },
        { text: 'QR o‘qish (Skaner)', action: 'menu:scan' },
      ],
      [
        { text: 'Dizayn va Logo', action: 'menu:design' },
        { text: 'Mening QR tarixim', action: 'menu:history:0' },
      ],
      [
        { text: 'Yordam', action: 'menu:help' },
        { text: 'Admin panel', action: 'admin:main' },
      ],
    ];
  }

  function startBot() {
    setMode(null);
    setWizard(null);
    setMessages([]);
    pushMessage({
      sender: 'bot',
      text: `Assalomu alaykum!\n\nQR Master botining jonli sinov muhitiga xush kelibsiz.\n\nJoriy sozlamalar:\n• QR rangi: ${fgColor}\n• Fon rangi: ${bgColor}\n• Shakl: ${QR_SHAPE_LIST.find((s) => s.id === shape)?.label}\n• Format: ${format.toUpperCase()}\n• Markaziy logo: ${logoBase64 ? 'Biriktirilgan' : 'Yo‘q'}`,
      buttons: mainMenuButtons(),
    });
  }

  useEffect(() => {
    startBot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function generateAndPostQr(type: QrTypeId, data: Record<string, any>) {
    try {
      const res = await fetch('/api/qr/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrType: type,
          data,
          fgColor,
          bgColor,
          shape,
          format,
          logoBase64,
          userId: 'web_simulator',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        pushMessage({
          sender: 'bot',
          text: `Xatolik: ${json.error || 'QR yaratib bo‘lmadi'}`,
          buttons: [[{ text: 'Qaytadan urinish', action: 'menu:create' }]],
        });
        return;
      }
      const item: QrHistoryItem = json.item;
      onDataChanged();
      pushMessage({
        sender: 'bot',
        image: json.pngBase64,
        downloadId: item.id,
        text: `QR kod tayyor! (#${item.id})\nNomi: ${item.title}\nShakl: ${item.shape} · Rang: ${item.fg_color}`,
        buttons: [
          [
            { text: 'Yangi QR yaratish', action: 'menu:create' },
            { text: 'Asosiy menyu', action: 'menu:main' },
          ],
        ],
      });
    } catch {
      pushMessage({ sender: 'bot', text: 'Server bilan ulanishda xatolik.' });
    }
  }

  async function handleAction(action: string) {
    if (action === 'menu:main') {
      setMode(null);
      setWizard(null);
      pushMessage({
        sender: 'bot',
        text: `QR Master — Asosiy menyu\n\nRang: ${fgColor} · Fon: ${bgColor} · Shakl: ${shape} · Format: ${format.toUpperCase()}`,
        buttons: mainMenuButtons(),
      });
      return;
    }

    if (action === 'menu:help') {
      pushMessage({
        sender: 'bot',
        text: 'Qo‘llanma:\n1. QR kod yaratish orqali 8 xil turdagi QR yarating.\n2. Dizayn va Logo bo‘limidan rang, shakl va logotip qo‘shing.\n3. Skaner orqali QR rasmdan ma’lumot o‘qing.\n4. Tarixdan PNG/JPG/SVG formatda yuklab oling.',
        buttons: [[{ text: 'Asosiy menyu', action: 'menu:main' }]],
      });
      return;
    }

    if (action === 'menu:create') {
      setMode(null);
      setWizard(null);
      pushMessage({
        sender: 'bot',
        text: 'QR kod yaratish\nQaysi turdagi ma’lumot uchun QR yaratmoqchisiz?',
        buttons: [
          [
            { text: 'Website', action: 'create:website' },
            { text: 'Matn', action: 'create:text' },
          ],
          [
            { text: 'Rasm (Foto)', action: 'create:image' },
            { text: 'Video', action: 'create:video' },
          ],
          [
            { text: 'Fayl / Audio', action: 'create:file' },
            { text: 'Wi-Fi', action: 'create:wifi' },
          ],
          [
            { text: 'Telefon', action: 'create:phone' },
            { text: 'Email', action: 'create:email' },
          ],
          [
            { text: 'Telegram', action: 'create:telegram' },
            { text: 'Kontakt (vCard)', action: 'create:contact' },
          ],
          [
            { text: 'Joylashuv', action: 'create:location' },
            { text: 'Asosiy menyu', action: 'menu:main' },
          ],
        ],
      });
      return;
    }

    if (action === 'menu:scan') {
      setMode('scan_qr');
      setWizard(null);
      pushMessage({
        sender: 'bot',
        text: 'QR kodni skanerlash\nPastdagi rasm yuklash tugmasi orqali QR kod rasmini yuboring.',
        buttons: [[{ text: 'Bekor qilish', action: 'menu:main' }]],
      });
      return;
    }

    if (action === 'menu:design') {
      setMode(null);
      setWizard(null);
      pushMessage({
        sender: 'bot',
        text: `Dizayn va Logo sozlamalari:\n• QR rangi: ${fgColor}\n• Fon rangi: ${bgColor}\n• Shakli: ${shape}\n• Format: ${format.toUpperCase()}\n• Logo: ${logoBase64 ? 'Biriktirilgan' : 'Yo‘q'}`,
        buttons: [
          [
            { text: 'QR rangi', action: 'design:fg' },
            { text: 'Fon rangi', action: 'design:bg' },
          ],
          [
            { text: 'QR shakli', action: 'design:shape' },
            { text: 'Format', action: 'design:format' },
          ],
          [
            { text: 'Logo yuklash', action: 'design:logo' },
            { text: 'Logoni o‘chirish', action: 'design:logo_clear' },
          ],
          [{ text: 'Asosiy menyu', action: 'menu:main' }],
        ],
      });
      return;
    }

    if (action === 'design:fg') {
      const rows: InlineButton[][] = [];
      for (let i = 0; i < FG_COLORS.length; i += 2) {
        const r = [{ text: FG_COLORS[i].name, action: `set:fg:${FG_COLORS[i].hex}` }];
        if (FG_COLORS[i + 1]) r.push({ text: FG_COLORS[i + 1].name, action: `set:fg:${FG_COLORS[i + 1].hex}` });
        rows.push(r);
      }
      rows.push([{ text: 'Orqaga', action: 'menu:design' }]);
      pushMessage({ sender: 'bot', text: 'QR kod rangini tanlang:', buttons: rows });
      return;
    }

    if (action === 'design:bg') {
      const rows: InlineButton[][] = [];
      for (let i = 0; i < BG_COLORS.length; i += 2) {
        const r = [{ text: BG_COLORS[i].name, action: `set:bg:${BG_COLORS[i].hex}` }];
        if (BG_COLORS[i + 1]) r.push({ text: BG_COLORS[i + 1].name, action: `set:bg:${BG_COLORS[i + 1].hex}` });
        rows.push(r);
      }
      rows.push([{ text: 'Orqaga', action: 'menu:design' }]);
      pushMessage({ sender: 'bot', text: 'Fon rangini tanlang:', buttons: rows });
      return;
    }

    if (action === 'design:shape') {
      const rows = QR_SHAPE_LIST.map((s) => [{ text: s.label, action: `set:shape:${s.id}` }]);
      rows.push([{ text: 'Orqaga', action: 'menu:design' }]);
      pushMessage({ sender: 'bot', text: 'QR nuqtalar shaklini tanlang:', buttons: rows });
      return;
    }

    if (action === 'design:format') {
      pushMessage({
        sender: 'bot',
        text: 'Standart formatni tanlang:',
        buttons: [
          [
            { text: 'PNG', action: 'set:format:png' },
            { text: 'JPG', action: 'set:format:jpg' },
            { text: 'SVG', action: 'set:format:svg' },
          ],
          [{ text: 'Orqaga', action: 'menu:design' }],
        ],
      });
      return;
    }

    if (action === 'design:logo') {
      setMode('upload_logo');
      pushMessage({
        sender: 'bot',
        text: 'Markaziy logo qo‘shish uchun pastdagi rasm yuklash tugmasi orqali logotip rasmini yuboring.',
        buttons: [[{ text: 'Bekor qilish', action: 'menu:design' }]],
      });
      return;
    }

    if (action === 'design:logo_clear') {
      setLogoBase64(null);
      pushMessage({
        sender: 'bot',
        text: 'Markaziy logo olib tashlandi.',
        buttons: [[{ text: 'Dizayn menyusi', action: 'menu:design' }]],
      });
      return;
    }

    if (action.startsWith('set:')) {
      const [, field, value] = action.split(':');
      if (field === 'fg') setFgColor(value);
      if (field === 'bg') setBgColor(value);
      if (field === 'shape') setShape(value as QrShapeId);
      if (field === 'format') setFormat(value as QrFormatId);
      pushMessage({
        sender: 'bot',
        text: `Sozlama yangilandi: ${value}`,
        buttons: [
          [
            { text: 'QR yaratish', action: 'menu:create' },
            { text: 'Dizayn menyusi', action: 'menu:design' },
          ],
        ],
      });
      return;
    }

    if (action.startsWith('create:')) {
      const type = action.split(':')[1] as QrTypeId;
      setMode('wizard');
      setWizard({ type, step: 1, data: {} });
      const prompts: Record<QrTypeId, string> = {
        website: 'Website manzilini yozing (masalan: https://t.me):',
        text: 'QR kodga joylanadigan matnni yozing:',
        image: 'Pastdagi yuklash tugmasi orqali rasm yuboring yoki rasm havolasini (URL) kiriting:',
        video: 'Pastdagi yuklash tugmasi orqali video yuboring yoki YouTube/video havolasini kiriting:',
        file: 'Pastdagi yuklash tugmasi orqali fayl/audio yuboring yoki havola kiriting:',
        wifi: 'Wi-Fi tarmog‘i nomini (SSID) kiriting:',
        phone: 'Telefon raqamini kiriting (masalan: +998901234567):',
        email: 'Qabul qiluvchi Email manzilini kiriting:',
        telegram: 'Telegram @username yoki t.me havolani kiriting:',
        contact: 'Kontakt uchun to‘liq ismni kiriting:',
        location: 'Koordinatalarni yozing (masalan: 41.2995, 69.2401):',
      };
      const buttons =
        type === 'location'
          ? [[{ text: 'Toshkent markazi (namuna)', action: 'wizard:loc_sample' }], [{ text: 'Bekor qilish', action: 'menu:create' }]]
          : [[{ text: 'Bekor qilish', action: 'menu:create' }]];
      pushMessage({ sender: 'bot', text: prompts[type], buttons });
      return;
    }

    if (action === 'wizard:loc_sample') {
      setMode(null);
      setWizard(null);
      await generateAndPostQr('location', { lat: 41.311081, lng: 69.240562 });
      return;
    }

    if (action === 'wizard:wifi_nopass' && wizard?.type === 'wifi') {
      const data = { ...wizard.data, password: '', encryption: 'nopass' };
      setMode(null);
      setWizard(null);
      await generateAndPostQr('wifi', data);
      return;
    }

    if (action.startsWith('wizard:wifi_enc:') && wizard?.type === 'wifi') {
      const enc = action.split(':')[2];
      const data = { ...wizard.data, encryption: enc };
      setMode(null);
      setWizard(null);
      await generateAndPostQr('wifi', data);
      return;
    }

    if (action === 'wizard:skip' && wizard) {
      if (wizard.type === 'email' && wizard.step === 2) {
        setWizard({ ...wizard, step: 3, data: { ...wizard.data, subject: '' } });
        pushMessage({
          sender: 'bot',
          text: 'Xabar matnini kiriting yoki o‘tkazib yuboring:',
          buttons: [[{ text: 'O‘tkazib yuborish', action: 'wizard:skip' }]],
        });
        return;
      }
      if (wizard.type === 'email' && wizard.step === 3) {
        const data = { ...wizard.data, body: '' };
        setMode(null);
        setWizard(null);
        await generateAndPostQr('email', data);
        return;
      }
      if (wizard.type === 'contact' && wizard.step === 3) {
        setWizard({ ...wizard, step: 4, data: { ...wizard.data, email: '' } });
        pushMessage({
          sender: 'bot',
          text: 'Tashkilot nomini kiriting yoki o‘tkazib yuboring:',
          buttons: [[{ text: 'O‘tkazib yuborish', action: 'wizard:skip' }]],
        });
        return;
      }
      if (wizard.type === 'contact' && wizard.step === 4) {
        const data = { ...wizard.data, org: '' };
        setMode(null);
        setWizard(null);
        await generateAndPostQr('contact', data);
        return;
      }
    }

    if (action.startsWith('menu:history:')) {
      const page = Number(action.split(':')[2] || 0);
      const res = await fetch(`/api/history?limit=5&offset=${page * 5}`);
      const json = await res.json();
      const items: QrHistoryItem[] = json.items || [];
      if (items.length === 0) {
        pushMessage({
          sender: 'bot',
          text: 'Tarix bo‘sh. Birinchi QR kodni yarating!',
          buttons: [[{ text: 'QR kod yaratish', action: 'menu:create' }]],
        });
        return;
      }
      const listText = items
        .map((it) => `• #${it.id} [${it.qr_type}] ${it.title} (${it.created_at.slice(0, 10)})`)
        .join('\n');
      const rows = items.map((it) => [{ text: `#${it.id} ${it.title.slice(0, 22)}`, action: `hist:view:${it.id}` }]);
      rows.push([{ text: 'Asosiy menyu', action: 'menu:main' }]);
      pushMessage({
        sender: 'bot',
        text: `QR kodlar tarixi (Jami: ${json.total}):\n\n${listText}`,
        buttons: rows,
      });
      return;
    }

    if (action.startsWith('hist:view:')) {
      const id = Number(action.split(':')[2]);
      const res = await fetch(`/api/history?limit=50`);
      const json = await res.json();
      const item = (json.items as QrHistoryItem[])?.find((x) => x.id === id);
      if (!item) {
        pushMessage({ sender: 'bot', text: 'QR kod topilmadi.' });
        return;
      }
      pushMessage({
        sender: 'bot',
        text: `QR kod #${item.id}\nNomi: ${item.title}\nTuri: ${item.qr_type}\nShakl: ${item.shape} · Rang: ${item.fg_color}\nMa’lumot: ${item.payload}`,
        downloadId: item.id,
        buttons: [[{ text: 'Tarixga qaytish', action: 'menu:history:0' }]],
      });
      return;
    }

    if (action === 'admin:main') {
      const res = await fetch('/api/admin/stats');
      const json = await res.json();
      const s: AdminStats = json.stats;
      pushMessage({
        sender: 'bot',
        text: `Admin panel — Jonli statistika:\n\n• Jami foydalanuvchilar: ${s.totalUsers}\n• Jami QR kodlar: ${s.totalQrs} (Bugun: ${s.qrsToday})\n• Logotipli QR kodlar: ${s.logoQrs}\n• Skanerlangan QR rasmlar: ${s.totalScans}`,
        buttons: [[{ text: 'Asosiy menyu', action: 'menu:main' }]],
      });
    }
  }

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const val = inputText.trim();
    if (!val) return;
    setInputText('');
    pushMessage({ sender: 'user', text: val });

    if (val === '/start') {
      startBot();
      return;
    }

    if (mode === 'wizard' && wizard) {
      if (wizard.type === 'website') {
        setMode(null);
        setWizard(null);
        await generateAndPostQr('website', { url: val });
        return;
      }
      if (wizard.type === 'image' || wizard.type === 'video' || wizard.type === 'file') {
        const t = wizard.type;
        setMode(null);
        setWizard(null);
        await generateAndPostQr(t, { url: val });
        return;
      }
      if (wizard.type === 'text') {
        setMode(null);
        setWizard(null);
        await generateAndPostQr('text', { text: val });
        return;
      }
      if (wizard.type === 'phone') {
        setMode(null);
        setWizard(null);
        await generateAndPostQr('phone', { phone: val });
        return;
      }
      if (wizard.type === 'telegram') {
        setMode(null);
        setWizard(null);
        await generateAndPostQr('telegram', { username: val });
        return;
      }
      if (wizard.type === 'location') {
        const parts = val.split(/[,\s]+/).filter(Boolean);
        setMode(null);
        setWizard(null);
        await generateAndPostQr('location', { lat: Number(parts[0]), lng: Number(parts[1]) });
        return;
      }
      if (wizard.type === 'wifi') {
        if (wizard.step === 1) {
          setWizard({ ...wizard, step: 2, data: { ssid: val } });
          pushMessage({
            sender: 'bot',
            text: 'Wi-Fi parolini kiriting (yoki ochiq tarmoq tugmasini bosing):',
            buttons: [[{ text: 'Parolsiz (Ochiq)', action: 'wizard:wifi_nopass' }]],
          });
          return;
        }
        if (wizard.step === 2) {
          setWizard({ ...wizard, step: 3, data: { ...wizard.data, password: val } });
          pushMessage({
            sender: 'bot',
            text: 'Xavfsizlik turini tanlang:',
            buttons: [
              [
                { text: 'WPA / WPA2', action: 'wizard:wifi_enc:WPA' },
                { text: 'WEP', action: 'wizard:wifi_enc:WEP' },
              ],
            ],
          });
          return;
        }
      }
      if (wizard.type === 'email') {
        if (wizard.step === 1) {
          setWizard({ ...wizard, step: 2, data: { to: val } });
          pushMessage({
            sender: 'bot',
            text: 'Xat mavzusini kiriting yoki o‘tkazib yuboring:',
            buttons: [[{ text: 'O‘tkazib yuborish', action: 'wizard:skip' }]],
          });
          return;
        }
        if (wizard.step === 2) {
          setWizard({ ...wizard, step: 3, data: { ...wizard.data, subject: val } });
          pushMessage({
            sender: 'bot',
            text: 'Xabar matnini kiriting yoki o‘tkazib yuboring:',
            buttons: [[{ text: 'O‘tkazib yuborish', action: 'wizard:skip' }]],
          });
          return;
        }
        if (wizard.step === 3) {
          const data = { ...wizard.data, body: val };
          setMode(null);
          setWizard(null);
          await generateAndPostQr('email', data);
          return;
        }
      }
      if (wizard.type === 'contact') {
        if (wizard.step === 1) {
          setWizard({ ...wizard, step: 2, data: { fullName: val } });
          pushMessage({ sender: 'bot', text: 'Telefon raqamini kiriting (masalan: +998901234567):' });
          return;
        }
        if (wizard.step === 2) {
          setWizard({ ...wizard, step: 3, data: { ...wizard.data, phone: val } });
          pushMessage({
            sender: 'bot',
            text: 'Email manzilini kiriting yoki o‘tkazib yuboring:',
            buttons: [[{ text: 'O‘tkazib yuborish', action: 'wizard:skip' }]],
          });
          return;
        }
        if (wizard.step === 3) {
          setWizard({ ...wizard, step: 4, data: { ...wizard.data, email: val } });
          pushMessage({
            sender: 'bot',
            text: 'Tashkilot nomini kiriting yoki o‘tkazib yuboring:',
            buttons: [[{ text: 'O‘tkazib yuborish', action: 'wizard:skip' }]],
          });
          return;
        }
        if (wizard.step === 4) {
          const data = { ...wizard.data, org: val };
          setMode(null);
          setWizard(null);
          await generateAndPostQr('contact', data);
          return;
        }
      }
    }

    if (/^https?:\/\/(t\.me|telegram\.me)\//i.test(val) || /^@[a-zA-Z0-9_]{4,}$/.test(val)) {
      await generateAndPostQr('telegram', { username: val });
    } else if (/^https?:\/\//i.test(val) || /^[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(\/\S*)?$/.test(val)) {
      await generateAndPostQr('website', { url: val });
    } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      await generateAndPostQr('email', { to: val });
    } else if (/^\+?\d[\d\s()-]{6,18}$/.test(val)) {
      await generateAndPostQr('phone', { phone: val });
    } else {
      await generateAndPostQr('text', { text: val });
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const isImg = file.type.startsWith('image/');

    if (mode === 'upload_logo' && isImg) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        pushMessage({ sender: 'user', text: `Logo yuborildi: ${file.name}`, image: dataUrl });
        setLogoBase64(dataUrl);
        setMode(null);
        pushMessage({
          sender: 'bot',
          text: 'Markaziy logo muvaffaqiyatli biriktirildi!',
          buttons: [
            [
              { text: 'QR kod yaratish', action: 'menu:create' },
              { text: 'Dizayn menyusi', action: 'menu:design' },
            ],
          ],
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    pushMessage({ sender: 'user', text: `Fayl yuborildi: ${file.name}` });

    // If explicitly in scan_qr mode and image, decode QR
    if (mode === 'scan_qr' && isImg) {
      const form = new FormData();
      form.append('image', file);
      form.append('userId', 'web_simulator');
      const res = await fetch('/api/qr/decode', { method: 'POST', body: form });
      const json = await res.json();
      setMode(null);
      if (!res.ok || !json.ok) {
        pushMessage({
          sender: 'bot',
          text: json.error || 'Rasmdan QR kod aniqlanmadi.',
          buttons: [[{ text: 'Asosiy menyu', action: 'menu:main' }]],
        });
        return;
      }
      onDataChanged();
      pushMessage({
        sender: 'bot',
        text: `QR kod o‘qildi!\nTuri: ${json.decoded.label}\nMa’lumot:\n${json.decoded.raw}`,
        buttons: [[{ text: 'Asosiy menyu', action: 'menu:main' }]],
      });
      return;
    }

    // If image outside explicit image wizard, first try QR decode; if no QR inside, upload as media QR!
    if (isImg && !(mode === 'wizard' && wizard?.type === 'image')) {
      const scanForm = new FormData();
      scanForm.append('image', file);
      scanForm.append('userId', 'web_simulator');
      const scanRes = await fetch('/api/qr/decode', { method: 'POST', body: scanForm });
      if (scanRes.ok) {
        const scanJson = await scanRes.json();
        if (scanJson.ok) {
          onDataChanged();
          pushMessage({
            sender: 'bot',
            text: `QR kod o‘qildi!\nTuri: ${scanJson.decoded.label}\nMa’lumot:\n${scanJson.decoded.raw}`,
            buttons: [[{ text: 'Asosiy menyu', action: 'menu:main' }]],
          });
          return;
        }
      }
    }

    // Upload image / video / audio / file and generate QR code for it
    const upForm = new FormData();
    upForm.append('file', file);
    upForm.append('userId', 'web_simulator');
    const upRes = await fetch('/api/media/upload', { method: 'POST', body: upForm });
    const upJson = await upRes.json();
    if (!upRes.ok || !upJson.ok) {
      pushMessage({
        sender: 'bot',
        text: upJson.error || 'Media faylni saqlashda xatolik.',
        buttons: [[{ text: 'Asosiy menyu', action: 'menu:main' }]],
      });
      return;
    }
    setMode(null);
    setWizard(null);
    const qrKind: QrTypeId =
      upJson.mediaType === 'image' ? 'image' : upJson.mediaType === 'video' ? 'video' : 'file';
    await generateAndPostQr(qrKind, { url: upJson.url, name: upJson.originalName });
  }

  return (
    <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-[700px]">
      {/* Chat Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">QR Master Telegram Bot Simulyatori</h2>
          <p className="text-xs text-slate-500">
            Barcha inline tugmalar, Rasm/Video QR, Skaner, Logo va SQLite tarixi bilan jonli sinov
          </p>
        </div>
        <button
          type="button"
          onClick={startBot}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          /start qayta bosish
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-100/60">
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[82%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap border ${
                m.sender === 'user'
                  ? 'bg-blue-700 text-white border-blue-700'
                  : 'bg-white text-slate-800 border-slate-200'
              }`}
            >
              {m.image && (
                <img
                  src={m.image}
                  alt="Yuborilgan rasm"
                  className="w-52 h-52 object-contain rounded-lg mb-2.5 bg-white border border-slate-100"
                />
              )}
              <div>{m.text}</div>
              {m.downloadId && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-2">
                  {(['png', 'jpg', 'svg'] as QrFormatId[]).map((fmt) => (
                    <a
                      key={fmt}
                      href={`/api/qr/download/${m.downloadId}/${fmt}`}
                      download={`qrmaster_${m.downloadId}.${fmt}`}
                      className="px-2.5 py-1 text-xs font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded-md hover:bg-blue-100"
                    >
                      {fmt.toUpperCase()} yuklash
                    </a>
                  ))}
                </div>
              )}
            </div>

            {m.buttons && m.buttons.length > 0 && (
              <div className="mt-1.5 space-y-1.5 w-full max-w-[82%]">
                {m.buttons.map((row, rIdx) => (
                  <div key={rIdx} className="flex gap-1.5">
                    {row.map((btn) => (
                      <button
                        key={btn.action + btn.text}
                        type="button"
                        onClick={() => {
                          pushMessage({ sender: 'user', text: btn.text });
                          handleAction(btn.action);
                        }}
                        className="flex-1 py-2 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-medium rounded-lg transition-colors text-center truncate cursor-pointer"
                      >
                        {btn.text}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Composer */}
      <form onSubmit={handleTextSubmit} className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.zip"
          onChange={handleImageUpload}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          title="Rasm, video yoki fayl yuborish"
          className="p-2.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <ImagePlus className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Xabar yozing (masalan: /start yoki so‘ralgan ma’lumot)..."
          className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          Yuborish
        </button>
      </form>
    </div>
  );
}
