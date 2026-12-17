import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Badge, BadgeProps } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  School,
} from 'lucide-react';
import { cn } from '../lib/utils';

export type LoginTheme = 'student' | 'cr' | 'faculty' | 'admin';

interface ThemeConfig {
  iconGradient: string;
  badgeVariant: NonNullable<BadgeProps['variant']>;
  banner: string;
  tag: string;
  inputFocus: string;
  submitBtn: string;
  shieldIcon: string;
}

const THEME_CONFIG: Record<LoginTheme, ThemeConfig> = {
  student: {
    iconGradient: 'from-blue-700 via-indigo-600 to-blue-800 shadow-blue-500/25',
    badgeVariant: 'info',
    banner: 'bg-blue-50/70 border-blue-200 text-blue-950',
    tag: 'bg-blue-200/70 text-blue-900',
    inputFocus: 'focus:ring-blue-500/20 focus:border-blue-600',
    submitBtn: 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20 focus:ring-blue-500',
    shieldIcon: 'text-blue-600',
  },
  cr: {
    iconGradient: 'from-emerald-600 via-teal-600 to-emerald-700 shadow-emerald-500/25',
    badgeVariant: 'success',
    banner: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
    tag: 'bg-emerald-200/70 text-emerald-900',
    inputFocus: 'focus:ring-emerald-500/20 focus:border-emerald-600',
    submitBtn: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/20 focus:ring-emerald-500',
    shieldIcon: 'text-emerald-600',
  },
  faculty: {
    iconGradient: 'from-amber-600 via-orange-500 to-amber-700 shadow-amber-500/25',
    badgeVariant: 'warning',
    banner: 'bg-amber-50/75 border-amber-200 text-amber-950',
    tag: 'bg-amber-200/80 text-amber-900',
    inputFocus: 'focus:ring-amber-500/20 focus:border-amber-600',
    submitBtn: 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20 focus:ring-amber-500',
    shieldIcon: 'text-amber-600',
  },
  admin: {
    iconGradient: 'from-slate-800 via-purple-700 to-slate-900 shadow-purple-500/25',
    badgeVariant: 'purple',
    banner: 'bg-purple-50/70 border-purple-200 text-purple-950',
    tag: 'bg-purple-200/70 text-purple-900',
    inputFocus: 'focus:ring-purple-500/20 focus:border-purple-600',
    submitBtn: 'bg-purple-700 hover:bg-purple-800 shadow-purple-500/20 focus:ring-purple-500',
    shieldIcon: 'text-purple-600',
  },
};

export interface RoleLoginCardProps {
  theme: LoginTheme;
  portalTitle: string;
  badgeText: string;
  heading: string;
  description: string;
  headerTag?: string;
  identifierLabel: string;
  identifierPlaceholder: string;
  identifierValue: string;
  onIdentifierChange: (value: string) => void;
  passwordValue: string;
  onPasswordChange: (value: string) => void;
  submitLabel: string;
  loading?: boolean;
  errorMsg?: string | null;
  onSubmit: (e: React.FormEvent) => void;
  icon?: React.ReactNode;
  identifierIcon?: React.ReactNode;
  bannerExtra?: React.ReactNode;
  footerLabel?: string;
}

/**
 * Shared role-isolated login card.
 * Each role renders its own dedicated page with no cross-role links or switchers.
 */
export const RoleLoginCard: React.FC<RoleLoginCardProps> = ({
  theme,
  portalTitle,
  badgeText,
  heading,
  description,
  headerTag,
  identifierLabel,
  identifierPlaceholder,
  identifierValue,
  onIdentifierChange,
  passwordValue,
  onPasswordChange,
  submitLabel,
  loading = false,
  errorMsg,
  onSubmit,
  icon,
  identifierIcon,
  bannerExtra,
  footerLabel = 'Secure Role-Based Auth',
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const { semesterSettings } = useApp();
  const styles = THEME_CONFIG[theme];

  return (
    <div className="min-h-[78vh] flex items-center justify-center py-6 px-3 sm:px-6">
      <div className="max-w-md w-full bg-white/95 backdrop-blur-md rounded-3xl shadow-xl border border-slate-200/90 overflow-hidden p-5 sm:p-8 space-y-6">
        {/* College Brand Header */}
        <div className="text-center space-y-2.5">
          <div
            className={cn(
              'w-14 h-14 rounded-2xl bg-gradient-to-tr flex items-center justify-center text-white shadow-xl mx-auto',
              styles.iconGradient
            )}
          >
            {icon || <School className="w-7 h-7" />}
          </div>
          <div className="flex items-center justify-center">
            <Badge variant={styles.badgeVariant} size="sm" className="font-bold">
              {badgeText}
            </Badge>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {portalTitle}
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            St. Peter&apos;s Institute of Higher Education and Research • {semesterSettings.classroom}
          </p>
        </div>

        {/* Portal Context Description Banner */}
        <div className={cn('p-3.5 rounded-2xl border transition-colors space-y-2.5', styles.banner)}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-black text-xs sm:text-sm">{heading}</h2>
            {headerTag && (
              <span className={cn('text-[10px] font-extrabold px-2 py-0.5 rounded-md shrink-0', styles.tag)}>
                {headerTag}
              </span>
            )}
          </div>

          <p className="text-[11px] text-slate-600 leading-relaxed">{description}</p>

          {bannerExtra}
        </div>

        {/* Error Alert Message */}
        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-start gap-2.5 shadow-2xs"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="font-semibold">{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-identifier"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
            >
              {identifierLabel}
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                {identifierIcon || <Mail className="w-4 h-4 text-slate-400" />}
              </span>
              <input
                id="login-identifier"
                type="text"
                required
                autoFocus
                autoComplete="username"
                placeholder={identifierPlaceholder}
                value={identifierValue}
                onChange={(e) => onIdentifierChange(e.target.value)}
                className={cn(
                  'w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 transition-all shadow-2xs',
                  styles.inputFocus
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
              >
                Password
              </label>
              <span className="text-[10px] text-slate-400 font-medium">256-bit Secure</span>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                placeholder="Enter password"
                value={passwordValue}
                onChange={(e) => onPasswordChange(e.target.value)}
                className={cn(
                  'w-full pl-10 pr-11 py-3 bg-slate-50 border border-slate-300 rounded-2xl text-xs sm:text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 transition-all font-mono shadow-2xs',
                  styles.inputFocus
                )}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            type="submit"
            isLoading={loading}
            className={cn(
              'w-full font-black text-xs sm:text-sm py-3.5 rounded-2xl gap-2 text-white shadow-md transition-all active:scale-98 cursor-pointer mt-2',
              styles.submitBtn
            )}
          >
            <span>{submitLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        {/* Security & Class Info Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-1 text-slate-500 font-medium">
            <ShieldCheck className={cn('w-3.5 h-3.5 shrink-0', styles.shieldIcon)} />
            <span>{footerLabel}</span>
          </div>

          <span className="font-mono text-slate-400">
            {semesterSettings.classroom} • {semesterSettings.shortLabel}
          </span>
        </div>
      </div>
    </div>
  );
};

export default RoleLoginCard;
