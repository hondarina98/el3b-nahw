import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Loader2 } from 'lucide-react';

// Optimised 256px copy of the official transparent logo (original 1024px PNG is kept untouched).
export const LOGO_SRC = '/assets/brand/logo-256.png';
export const LOGO_SMALL_SRC = '/assets/brand/logo-96.png';

export const BrandLogo: React.FC<{ className?: string; alt?: string }> = ({ className = 'h-12 w-auto', alt = 'شعار العب نحو' }) => (
  <motion.img
    src={LOGO_SRC}
    alt={alt}
    className={`object-contain select-none ${className}`}
    draggable={false}
    whileHover={{ scale: 1.05, rotate: -1.5 }}
    whileTap={{ scale: 0.93, rotate: 1.5 }}
    transition={{ type: 'spring', stiffness: 320, damping: 16 }}
  />
);

interface ModalProps {
  isOpen: boolean;
  onClose?: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  closable?: boolean;
  closeOnBackdrop?: boolean;
  headerClassName?: string;
  zIndex?: number;
  /** Renders as a normal in-flow screen panel (used by bottom-tab screens). */
  inline?: boolean;
}

const SIZE_CLASS: Record<string, string> = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  children,
  footer,
  size = 'md',
  closable = true,
  closeOnBackdrop = true,
  headerClassName = '',
  zIndex,
  inline = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closable && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closable, onClose]);

  const panelInner = (
    <>
      {(title || closable) && (
        <div className={`modal-header ${headerClassName}`}>
          <div className="flex items-center gap-3 min-w-0">
            {icon && <div className="shrink-0 text-[#6d28d9]">{icon}</div>}
            <div className="min-w-0 text-right">
              {title && <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#2b1b4f] leading-snug">{title}</h2>}
              {subtitle && <p className="text-xs sm:text-[13px] text-[#6e6483] font-semibold mt-0.5 leading-relaxed">{subtitle}</p>}
            </div>
          </div>
          {closable && onClose && (
            <button type="button" onClick={onClose} className="icon-btn" aria-label="إغلاق">
              <X size={18} />
            </button>
          )}
        </div>
      )}
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </>
  );

  if (inline) {
    if (!isOpen) return null;
    return (
      <div className={`modal-panel relative !my-0 !max-h-none ${SIZE_CLASS[size] || SIZE_CLASS.md} !w-full mx-auto`} role="region" aria-label={typeof title === 'string' ? title : 'شاشة'}>
        {panelInner}
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="modal-backdrop"
          style={zIndex ? { zIndex } : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => {
            if (closeOnBackdrop && closable && onClose && e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'نافذة'}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className={`modal-panel ${SIZE_CLASS[size] || SIZE_CLASS.md}`}
          >
            {panelInner}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const ProgressBar: React.FC<{ value: number; className?: string; color?: string }> = ({
  value,
  className = '',
  color,
}) => (
  <div className={`progress-track ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
    <div
      className="progress-fill"
      style={{ width: `${Math.max(0, Math.min(100, value))}%`, ...(color ? { background: color } : {}) }}
    />
  </div>
);

export const Spinner: React.FC<{ className?: string; label?: string }> = ({ className = 'w-6 h-6', label }) => (
  <span className="inline-flex items-center gap-2 text-[#6d28d9]" role="status">
    <Loader2 className={`${className} animate-spin`} aria-hidden />
    {label && <span className="text-xs font-bold">{label}</span>}
  </span>
);

export const Alert: React.FC<{
  type?: 'error' | 'success' | 'info' | 'warning';
  children: React.ReactNode;
  className?: string;
}> = ({ type = 'info', children, className = '' }) => {
  const styles: Record<string, string> = {
    error: 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]',
    success: 'bg-[#f0fdf4] border-[#bbf7d0] text-[#15803d]',
    info: 'bg-[#eff6ff] border-[#bfdbfe] text-[#1d4ed8]',
    warning: 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]',
  };
  const icons: Record<string, string> = { error: '⚠️', success: '✓', info: 'ℹ️', warning: '💡' };
  return (
    <div className={`rounded-2xl border-2 px-3.5 py-2.5 text-xs sm:text-[13px] font-bold leading-relaxed flex items-start gap-2 ${styles[type]} ${className}`} role={type === 'error' ? 'alert' : 'status'}>
      <span className="shrink-0">{icons[type]}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
};

export const EmptyState: React.FC<{ icon?: React.ReactNode; title: string; description?: string; action?: React.ReactNode }> = ({
  icon = '🗂️',
  title,
  description,
  action,
}) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-4 gap-3">
    <div className="w-16 h-16 rounded-3xl bg-[#f3ecfc] border border-[#e2d7f0] flex items-center justify-center text-3xl">{icon}</div>
    <div>
      <h3 className="font-extrabold text-[#2b1b4f]">{title}</h3>
      {description && <p className="text-xs sm:text-sm text-[#6e6483] font-semibold mt-1 leading-relaxed max-w-sm">{description}</p>}
    </div>
    {action}
  </div>
);

export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({
  checked,
  onChange,
  label,
  disabled,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${checked ? 'bg-[#6d28d9]' : 'bg-[#d8cfe6]'} ${disabled ? 'opacity-50' : ''}`}
  >
    <span
      className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? '-translate-x-5' : 'translate-x-0'}`}
    />
  </button>
);

export const Tabs: React.FC<{
  tabs: Array<{ id: string; label: string; icon?: React.ReactNode }>;
  active: string;
  onChange: (id: string) => void;
  className?: string;
}> = ({ tabs, active, onChange, className = '' }) => (
  <div className={`flex gap-1.5 p-1.5 bg-[#f5f0fb] rounded-2xl overflow-x-auto no-scrollbar ${className}`} role="tablist">
    {tabs.map((t) => (
      <button
        key={t.id}
        type="button"
        role="tab"
        aria-selected={active === t.id}
        onClick={() => onChange(t.id)}
        className={`flex-1 min-w-fit whitespace-nowrap rounded-xl px-2 sm:px-3.5 py-2 text-[11px] sm:text-[13px] font-extrabold transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
          active === t.id ? 'bg-white text-[#6d28d9] shadow-sm' : 'text-[#6e6483] hover:text-[#2b1b4f]'
        }`}
      >
        {t.icon}
        <span>{t.label}</span>
      </button>
    ))}
  </div>
);
