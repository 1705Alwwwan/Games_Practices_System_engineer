import React, { useRef, useState } from 'react';
import { ImagePlus, Link as LinkIcon, Trash2, Upload } from 'lucide-react';
import { ImageAttachment } from '../types';
import { compressImageFile, formatBytes, isValidImageUrl } from '../utils/imageUtils';
import { ResilientImagePreview } from './ImageLightbox';

interface ImageAttachmentFieldProps {
  label: string;
  helperText?: string;
  value?: ImageAttachment;
  onChange: (next?: ImageAttachment) => void;
  onZoom: (img: ImageAttachment) => void;
}

export const ImageAttachmentField: React.FC<ImageAttachmentFieldProps> = ({
  label,
  helperText,
  value,
  onChange,
  onZoom,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'upload' | 'url'>(value?.sourceType || 'upload');
  const [urlDraft, setUrlDraft] = useState(value?.sourceType === 'url' ? value.src : '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sizeNote, setSizeNote] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setIsProcessing(true);

    try {
      const result = await compressImageFile(file);
      onChange({
        id: value?.id || `img-${Date.now()}`,
        src: result.dataUrl,
        sourceType: 'upload',
        caption: value?.caption || '',
      });
      setSizeNote(
        `Dikompresi ${formatBytes(result.originalBytes)} → ${formatBytes(result.compressedBytes)} (${result.width}×${result.height})`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    setErrorMsg(null);
    if (!isValidImageUrl(urlDraft)) {
      setErrorMsg('Masukkan URL gambar yang valid (https:// atau http://).');
      return;
    }
    onChange({
      id: value?.id || `img-${Date.now()}`,
      src: urlDraft.trim(),
      sourceType: 'url',
      caption: value?.caption || '',
    });
    setSizeNote('Menggunakan tautan URL eksternal');
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0e1420] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-sm font-medium text-slate-200 flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-emerald-400" />
            {label}
          </label>
          {helperText && <p className="text-xs text-slate-400 mt-0.5">{helperText}</p>}
        </div>

        <div className="inline-flex rounded-lg bg-[#161e2e] p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`min-h-[36px] px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'upload'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`min-h-[36px] px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'url'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            URL Gambar
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#151d2c] px-4 py-2 text-sm font-medium text-slate-200 hover:border-emerald-500/50 hover:text-white transition-colors disabled:opacity-50"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            {isProcessing ? 'Mengompresi gambar...' : value ? 'Ganti Gambar' : 'Pilih Gambar dari Perangkat'}
          </button>
          {sizeNote && <span className="text-xs text-slate-400 font-mono">{sizeNote}</span>}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <LinkIcon className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="https://example.com/topologi-vlan.png"
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#151d2c] pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="button"
            onClick={handleApplyUrl}
            className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100 transition-colors whitespace-nowrap"
          >
            Pasang URL
          </button>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-rose-400" role="alert">
          {errorMsg}
        </p>
      )}

      {value && (
        <div className="space-y-2.5 pt-1">
          <ResilientImagePreview image={value} onZoom={onZoom} compact />
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={value.caption || ''}
              onChange={(e) => onChange({ ...value, caption: e.target.value })}
              placeholder="Caption gambar (opsional, misal: Topologi VLAN 10 & 20)"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-800 bg-[#151d2c] px-3 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => {
                onChange(undefined);
                setUrlDraft('');
                setSizeNote(null);
              }}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              Hapus Gambar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
