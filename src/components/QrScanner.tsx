import React, { useRef, useState } from 'react';
import { ScanLine, Upload, Copy, Check, ArrowRight } from 'lucide-react';
import type { QrTypeId } from '../types';

interface DecodedResult {
  type: QrTypeId;
  label: string;
  raw: string;
  details: Record<string, string>;
}

interface QrScannerProps {
  onDecoded: () => void;
  onCreateFromDecoded: (type: QrTypeId, raw: string) => void;
}

export function QrScanner({ onDecoded, onCreateFromDecoded }: QrScannerProps) {
  const [previewSrc, setPreviewSrc] = useState<string>('');
  const [decoding, setDecoding] = useState(false);
  const [result, setResult] = useState<DecodedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function processFile(file: File) {
    setDecoding(true);
    setError(null);
    setResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreviewSrc(reader.result);
    };
    reader.readAsDataURL(file);

    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('userId', 'web_studio');

      const res = await fetch('/api/qr/decode', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || 'Rasmdan QR kod topilmadi.');
        return;
      }
      setResult(json.decoded);
      onDecoded();
    } catch {
      setError('Server bilan aloqa xatoligi.');
    } finally {
      setDecoding(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  function handleCopy() {
    if (!result) return;
    navigator.clipboard.writeText(result.raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">QR rasmni yuklash</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            PNG, JPG yoki WebP formatidagi istalgan QR kod rasmini yuklang — Sharp va jsQR orqali aniqlanadi.
          </p>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed border-slate-300 hover:border-blue-600 rounded-xl p-8 text-center bg-slate-50 hover:bg-blue-50/40 transition-colors cursor-pointer"
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processFile(f);
            }}
            className="hidden"
          />
          {previewSrc ? (
            <img
              src={previewSrc}
              alt="Yuklangan QR"
              className="w-48 h-48 mx-auto object-contain rounded-lg border border-slate-200 bg-white mb-4"
            />
          ) : (
            <Upload className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          )}
          <div className="text-sm font-medium text-slate-800">
            {decoding ? 'QR kod o‘qilmoqda...' : 'Rasmni tanlang yoki shu yerga tashlang'}
          </div>
          <div className="text-xs text-slate-500 mt-1">Maksimal hajm: 8 MB</div>
        </div>
      </div>

      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4 min-h-[340px]">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Aniqlangan ma’lumot</h2>
          {result && (
            <span className="text-xs font-medium text-emerald-700">{result.label}</span>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {!result && !error && (
          <div className="py-16 text-center text-slate-400 space-y-2">
            <ScanLine className="w-9 h-9 mx-auto text-slate-300" />
            <div className="text-sm">Natija bu yerda ko‘rinadi</div>
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {Object.keys(result.details).length > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {Object.entries(result.details).map(([k, v]) =>
                  v ? (
                    <div key={k} className="px-4 py-2.5 flex items-center justify-between gap-4 bg-white">
                      <span className="text-xs text-slate-500 capitalize">{k}</span>
                      <span className="text-sm font-mono text-slate-900 text-right break-all">{v}</span>
                    </div>
                  ) : null
                )}
              </div>
            )}

            <div>
              <div className="text-xs text-slate-500 mb-1.5">To‘liq matn (Raw payload)</div>
              <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 whitespace-pre-wrap break-all">
                {result.raw}
              </pre>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Nusxalandi' : 'Nusxalash'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onCreateFromDecoded(
                    result.type === 'website' ? 'website' : 'text',
                    result.raw
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-blue-700 hover:bg-blue-800 text-white rounded-lg transition-colors cursor-pointer"
              >
                Qayta QR yaratish
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
