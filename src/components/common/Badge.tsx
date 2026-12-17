import React from 'react';
import { cn } from '../../lib/utils';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'danger' | 'warning' | 'info' | 'purple';
  size?: 'sm' | 'md';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  size = 'md',
  className,
}) => {
  const baseStyles = 'inline-flex items-center font-semibold rounded-full border whitespace-nowrap';

  const variants = {
    default: 'bg-slate-100/90 text-slate-700 border-slate-200',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200/90',
    danger: 'bg-rose-50 text-rose-700 border-rose-200/90',
    warning: 'bg-amber-50 text-amber-800 border-amber-200/90',
    info: 'bg-blue-50 text-blue-700 border-blue-200/90',
    purple: 'bg-purple-50 text-purple-700 border-purple-200/90',
  };

  const sizes = {
    sm: 'px-2 py-0.5 text-[11px]',
    md: 'px-2.5 py-0.5 text-xs',
  };

  return (
    <span className={cn(baseStyles, variants[variant], sizes[size], className)}>
      {children}
    </span>
  );
};
