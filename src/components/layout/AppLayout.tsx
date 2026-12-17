import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { APP_CONFIG } from '../../lib/constants';
import { useApp } from '../../context/AppContext';
import { ShieldCheck } from 'lucide-react';
import { PageTransition } from './PageTransition';

import { PWAInstallBanner } from '../common/PWAInstallBanner';
import { NetworkStatusBar } from '../common/NetworkStatusBar';

interface AppLayoutProps {
  children?: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { semesterSettings } = useApp();
  const location = useLocation();
  const isLoginPage = location.pathname.startsWith('/login');
  const footerBrand =
    isLoginPage && location.pathname !== '/login/cr'
      ? 'SPIHER Attendance Portal'
      : APP_CONFIG.appName;

  return (
    <div className="min-h-screen flex flex-col text-slate-900 overflow-x-clip">
      <PWAInstallBanner />
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-20 md:pb-8 flex flex-col">
        <PageTransition>
          {children || <Outlet />}
        </PageTransition>
      </main>

      <NetworkStatusBar />

      <footer className="bg-white/80 backdrop-blur-sm border-t border-slate-200/80 py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              <strong>{footerBrand}</strong> — {APP_CONFIG.institution}
            </span>
          </div>
          <div className="flex items-center gap-3 text-slate-400 flex-wrap justify-center">
            <span>{semesterSettings.semesterLabel}</span>
            <span>•</span>
            <span>{semesterSettings.classroom}</span>
            <span>•</span>
            <span>Rotating Day 1 → Day 6 Cycle</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
