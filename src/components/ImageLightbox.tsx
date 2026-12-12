import React, { useEffect } from 'react';
import { X, ZoomIn } from 'lucide-react';
import { ImageAttachment } from '../types';

interface ImageLightboxProps {
  image: ImageAttachment | null;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ image, onClose }) => {
  useEffect(() => {
    if (!image) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau gambar diperbesar"
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#121824] border border-slate-700/70 rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <span className="text-sm font-medium text-slate-200 truncate">
            {image.caption || 'Pratinjau Lampiran Gambar'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Tutup pratinjau gambar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-auto flex items-center justify-center bg-[#0b0f17]">
          <img
            src={image.src}
            alt={image.caption || 'Lampiran skenario infrastruktur'}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[72vh] object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
};

interface ResilientImagePreviewProps {
  image: ImageAttachment;
  onZoom: (image: ImageAttachment) => void;
  compact?: boolean;
}

export const ResilientImagePreview: React.FC<ResilientImagePreviewProps> = ({
  image,
  onZoom,
  compact = false,
}) => {
  const [hasError, setHasError] = React.useState(false);

  useEffect(() => {
    setHasError(false);
  }, [image.src]);

  if (hasError) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-4 flex items-center justify-between gap-3 text-xs text-slate-400">
        <div>
          <p className="font-medium text-slate-300">Gambar tidak dapat dimuat</p>
          <p className="mt-0.5 text-slate-500 break-all">{image.caption || image.src}</p>
        </div>
      </div>
    );
  }

  return (
    <figure className="rounded-xl border border-slate-800 bg-[#0b0f17] overflow-hidden">
      <button
        type="button"
        onClick={() => onZoom(image)}
        className="group relative w-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        aria-label="Perbesar gambar lampiran"
      >
        <img
          src={image.src}
          alt={image.caption || 'Lampiran visual infrastruktur'}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`w-full object-contain bg-[#080b11] ${compact ? 'max-h-48' : 'max-h-72 sm:max-h-80'}`}
        />
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/85 border border-slate-700/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 group-hover:bg-slate-900 transition-colors">
          <ZoomIn className="w-3.5 h-3.5 text-emerald-400" />
          Perbesar
        </span>
      </button>
      {image.caption && (
        <figcaption className="px-3.5 py-2 text-xs text-slate-400 border-t border-slate-800/80">
          {image.caption}
        </figcaption>
      )}
    </figure>
  );
};
