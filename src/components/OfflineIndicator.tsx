import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-20 md:bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#1a1610]/95 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-amber-200"
      role="status"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>Mode Offline — Data lokal tetap aktif</span>
    </div>
  );
};
