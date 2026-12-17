export type QrTypeId =
  | 'website'
  | 'text'
  | 'image'
  | 'video'
  | 'file'
  | 'wifi'
  | 'phone'
  | 'email'
  | 'telegram'
  | 'contact'
  | 'location';

export type QrShapeId = 'square' | 'rounded' | 'dots' | 'diamond' | 'classy';
export type QrFormatId = 'png' | 'jpg' | 'svg';

export interface QrHistoryItem {
  id: number;
  user_id: string;
  qr_type: QrTypeId;
  title: string;
  payload: string;
  fg_color: string;
  bg_color: string;
  shape: QrShapeId;
  has_logo: number;
  format: QrFormatId;
  created_at: string;
  username?: string;
  first_name?: string;
}

export interface BotStatus {
  connected: boolean;
  username: string | null;
  firstName: string | null;
  reason: string | null;
  adminConfigured: boolean;
}

export interface AdminUser {
  telegram_id: string;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  is_banned: number;
  default_fg: string;
  default_bg: string;
  default_shape: QrShapeId;
  default_format: QrFormatId;
  created_at: string;
  last_active_at: string;
  qr_count: number;
  scan_count: number;
}

export interface AdminStats {
  totalUsers: number;
  telegramUsers: number;
  activeToday: number;
  bannedUsers: number;
  totalQrs: number;
  qrsToday: number;
  totalScans: number;
  logoQrs: number;
  byType: { qr_type: string; count: number }[];
  byShape: { shape: string; count: number }[];
  byFormat: { format: string; count: number }[];
  recentScans: {
    id: number;
    user_id: string;
    decoded_type: string;
    decoded_preview: string;
    created_at: string;
    username?: string;
    first_name?: string;
  }[];
}

export const QR_TYPE_LIST: { id: QrTypeId; label: string; hint: string }[] = [
  { id: 'website', label: 'Website', hint: 'URL havola' },
  { id: 'text', label: 'Matn', hint: 'Istalgan matn' },
  { id: 'image', label: 'Rasm (Foto)', hint: 'Foto yoki URL' },
  { id: 'video', label: 'Video', hint: 'MP4 yoki havola' },
  { id: 'file', label: 'Fayl / Audio', hint: 'PDF / MP3 / fayl' },
  { id: 'wifi', label: 'Wi-Fi', hint: 'Avto ulanish' },
  { id: 'phone', label: 'Telefon', hint: 'Qo‘ng‘iroq' },
  { id: 'email', label: 'Email', hint: 'Xat yuborish' },
  { id: 'telegram', label: 'Telegram', hint: 'Profil / Kanal' },
  { id: 'contact', label: 'Kontakt', hint: 'vCard 3.0' },
  { id: 'location', label: 'Joylashuv', hint: 'Geo koordinata' },
];

export const QR_SHAPE_LIST: { id: QrShapeId; label: string }[] = [
  { id: 'square', label: 'Klassik kvadrat' },
  { id: 'rounded', label: 'Yumaloq burchak' },
  { id: 'dots', label: 'Nuqtali (Dots)' },
  { id: 'diamond', label: 'Olmos (Diamond)' },
  { id: 'classy', label: 'Silliq bog‘langan' },
];

export const FG_COLORS = [
  { name: 'Qora', hex: '#0F172A' },
  { name: 'Ko‘k', hex: '#1D4ED8' },
  { name: 'Yashil', hex: '#15803D' },
  { name: 'Qizil', hex: '#B91C1C' },
  { name: 'Binafsha', hex: '#6D28D9' },
  { name: 'To‘q sariq', hex: '#C2410C' },
  { name: 'Moviy', hex: '#0369A1' },
];

export const BG_COLORS = [
  { name: 'Oq', hex: '#FFFFFF' },
  { name: 'Krem', hex: '#FAF7F2' },
  { name: 'Och ko‘k', hex: '#EFF6FF' },
  { name: 'Och yashil', hex: '#F0FDF4' },
  { name: 'Kulrang', hex: '#F1F5F9' },
  { name: 'Tungi', hex: '#09090B' },
];
