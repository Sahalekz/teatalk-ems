import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Cadence, UserProfile } from '../types';
import { formatPeriodLabel, getAdjacentPeriodKey } from '../lib/constants';

export const Avatar: React.FC<{ user?: UserProfile; name?: string; size?: 'sm' | 'md' | 'lg' }> = ({
  user,
  name,
  size = 'md',
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : size === 'lg'
      ? 'w-11 h-11 text-sm'
      : 'w-9 h-9 text-xs';
  const initials =
    user?.avatar_initials ||
    (name ? name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase() : '?');
  const bg = user?.accent_color || '#3D0603';
  return (
    <div
      className={`${sizeClasses} rounded-full flex items-center justify-center font-semibold text-white shrink-0 select-none shadow-xs`}
      style={{ backgroundColor: bg }}
      title={user?.name || name}
    >
      {initials}
    </div>
  );
};

export const Pill: React.FC<{ className?: string; children: React.ReactNode }> = ({
  className = '',
  children,
}) => (
  <span
    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${className}`}
  >
    {children}
  </span>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-[2px] no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-2xl border border-[#EAE2D8] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#EAE2D8] bg-[#FCF9F4]">
          <div>
            <h3 className="text-lg font-bold text-[#24120F]">{title}</h3>
            {subtitle && <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-200/70 transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const PeriodSelector: React.FC<{
  cadence: Cadence;
  periodKey: string;
  onCadenceChange: (c: Cadence) => void;
  onPeriodKeyChange: (k: string) => void;
  onJumpCurrent?: () => void;
  showAllOption?: boolean;
  isAllSelected?: boolean;
  onSelectAll?: () => void;
}> = ({
  cadence,
  periodKey,
  onCadenceChange,
  onPeriodKeyChange,
  onJumpCurrent,
  showAllOption = false,
  isAllSelected = false,
  onSelectAll,
}) => (
  <div className="flex flex-wrap items-center gap-2 no-print">
    <div className="inline-flex p-0.5 rounded-xl bg-white border border-[#EAE2D8] shadow-2xs">
      {(['weekly', 'monthly'] as Cadence[]).map((c) => (
        <button
          key={c}
          onClick={() => onCadenceChange(c)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
            !isAllSelected && cadence === c
              ? 'bg-[#3D0603] text-[#F9B128] shadow-xs'
              : 'text-stone-600 hover:text-[#3D0603]'
          }`}
        >
          {c}
        </button>
      ))}
      {showAllOption && onSelectAll && (
        <button
          onClick={onSelectAll}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
            isAllSelected
              ? 'bg-[#3D0603] text-[#F9B128] shadow-xs'
              : 'text-stone-600 hover:text-[#3D0603]'
          }`}
        >
          All
        </button>
      )}
    </div>
    {!isAllSelected && (
      <>
        <div className="inline-flex items-center gap-1 bg-white border border-[#EAE2D8] rounded-xl px-1.5 py-1 shadow-2xs">
          <button
            onClick={() => onPeriodKeyChange(getAdjacentPeriodKey(cadence, periodKey, -1))}
            className="p-1 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition cursor-pointer"
            aria-label="Previous period"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-stone-800 px-2 min-w-[140px] text-center">
            {formatPeriodLabel(cadence, periodKey)}
          </span>
          <button
            onClick={() => onPeriodKeyChange(getAdjacentPeriodKey(cadence, periodKey, 1))}
            className="p-1 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition cursor-pointer"
            aria-label="Next period"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        {onJumpCurrent && (
          <button
            onClick={onJumpCurrent}
            className="px-2.5 py-1.5 text-xs font-medium text-[#3D0603] hover:bg-[#FEF6E5] rounded-lg transition cursor-pointer"
          >
            Today
          </button>
        )}
      </>
    )}
  </div>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-white rounded-2xl border border-dashed border-[#D8D1C5]">
    <div className="w-12 h-12 rounded-2xl bg-[#FCF7F1] text-[#3D0603] flex items-center justify-center mb-3">
      {icon}
    </div>
    <h4 className="text-sm font-semibold text-stone-800">{title}</h4>
    <p className="text-xs text-stone-500 max-w-sm mt-1 mb-4">{description}</p>
    {action}
  </div>
);
