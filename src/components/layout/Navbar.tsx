import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  CalendarCheck2,
  Users,
  Settings,
  GraduationCap,
  LogOut,
  LogIn,
  KeyRound,
  BookOpen,
  Shield,
  MessageCircle,
  Zap,
  Eye,
  Lock,
  X,
} from 'lucide-react';
import { ClassSelector } from '../common/ClassSelector';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { UserRole } from '../../types/auth';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';
import { StaggeredMenu } from './StaggeredMenu';
import { cn } from '../../lib/utils';
import {
  OfflineSyncStatus,
  subscribeToSyncStatus,
  syncOfflineQueueNow,
} from '../../services/offlineSyncService';

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'admin', label: 'Admin' },
  { value: 'cr', label: 'CR' },
  { value: 'faculty', label: 'Faculty' },
  { value: 'student', label: 'Student' },
];

const PREVIEW_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  cr: 'CR',
  faculty: 'Faculty',
  student: 'Student',
};

export const Navbar: React.FC = () => {
  const {
    user,
    isAuthenticated,
    realIsAdmin,
    effectiveRole,
    previewRole,
    setPreviewRole,
    logout,
  } = useAuth();
  const { selectedClassId, setSelectedClassId, semesterSettings } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<OfflineSyncStatus>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    pendingCount: 0,
    isSyncing: false,
    lastSyncedAt: null,
    lastError: null,
  });

  useEffect(() => {
    return subscribeToSyncStatus(setSyncStatus);
  }, []);

  const isLoginPage = location.pathname.startsWith('/login');
  const isStudentView = effectiveRole === 'student';
  const isFacultyView = effectiveRole === 'faculty';
  const isAdminView = effectiveRole === 'admin';
  const isCRView = effectiveRole === 'cr';
  const isClassLockedCR = isCRView && Boolean(user?.class_id);

  // Keep AppContext active class locked to the CR's assigned class_id
  useEffect(() => {
    if (isClassLockedCR && user?.class_id && selectedClassId !== user.class_id) {
      setSelectedClassId(user.class_id);
    }
  }, [isClassLockedCR, user?.class_id, selectedClassId, setSelectedClassId]);

  const handleLogoutClick = () => {
    logout();
    navigate('/login');
  };

  const handleSelectPreviewRole = (role: UserRole) => {
    if (role === 'admin') {
      setPreviewRole(null);
      return;
    }
    setPreviewRole(role);
    if (role === 'student' && location.pathname !== '/student-portal') {
      navigate('/student-portal');
    } else if (
      role === 'faculty' &&
      location.pathname !== '/faculty-report' &&
      location.pathname !== '/subject-report'
    ) {
      navigate('/faculty-report');
    } else if (
      role === 'cr' &&
      ![
        '/attendance',
        '/attendance-report',
        '/report',
        '/backlog-entry',
        '/rapid-entry',
        '/students',
      ].includes(location.pathname)
    ) {
      navigate('/attendance');
    }
  };

  const homeRoute = isLoginPage
    ? location.pathname
    : isStudentView
    ? '/student-portal'
    : isFacultyView
    ? '/faculty-report'
    : '/attendance';

  // ── Nav items for the StaggeredMenu sliding panel (strictly role-isolated) ─
  const mobileMenuItems = isStudentView
    ? [
        {
          label: 'My Dashboard',
          ariaLabel: 'My personal attendance dashboard',
          link: '/student-portal',
        },
      ]
    : isFacultyView
    ? [
        {
          label: user?.defaultSubject ? `${user.defaultSubject} Register` : 'Faculty Register',
          ariaLabel: 'Faculty subject attendance register and export portal',
          link: '/faculty-report',
        },
      ]
    : [
        {
          label: 'Attendance',
          ariaLabel: 'Mark daily attendance',
          link: '/attendance',
        },
        {
          label: 'WhatsApp Report',
          ariaLabel: 'Daily WhatsApp and absentees reports',
          link: '/attendance-report',
        },
        {
          label: 'Backlog',
          ariaLabel: 'Rapid handwritten register backlog entry wizard',
          link: '/backlog-entry',
        },
        {
          label: 'Students',
          ariaLabel: 'Students roster and reports',
          link: '/students',
        },
        ...(isAdminView
          ? [
              {
                label: 'Faculty',
                ariaLabel: 'Faculty subject-wise attendance register and exports',
                link: '/faculty-report',
              },
              {
                label: 'Student View',
                ariaLabel: 'Student attendance portal inspector',
                link: '/student-portal',
              },
              {
                label: 'Admin',
                ariaLabel: 'Admin centre — system management',
                link: '/admin',
              },
            ]
          : []),
      ];

  // ── Static Class Badge for class-scoped CRs ────────────────────────────────
  const lockedClassBadge = user?.class_id ? (
    <div
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-700 select-none shrink-0"
      title={`Class locked to ${user.class_id}`}
    >
      <Lock className="w-3 h-3 text-slate-400 shrink-0" />
      <span>{user.class_id}</span>
    </div>
  ) : null;

  // ── Role Preview ("View As") segmented bar for mobile panel & xl desktop ──
  const activePreviewSelection: UserRole = previewRole ?? 'admin';
  const renderPreviewSegmentedControl = (compact = false) => (
    <div
      className={cn(
        'inline-flex items-center bg-indigo-50/90 border border-indigo-200/80 rounded-xl p-0.5',
        compact ? 'gap-0.5' : 'gap-1 w-full justify-between'
      )}
      role="group"
      aria-label="View As Role Preview"
    >
      {ROLE_OPTIONS.map((opt) => {
        const active = activePreviewSelection === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => handleSelectPreviewRole(opt.value)}
            className={cn(
              'rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap',
              compact ? 'px-1.5 py-1 text-[11px]' : 'flex-1 py-1.5 text-xs text-center',
              active
                ? 'bg-indigo-600 text-white shadow-2xs font-black'
                : 'text-indigo-900/75 hover:text-indigo-950 hover:bg-indigo-100/80'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  // ── Branding Header inside the sliding panel ──────────────────────────────
  const mobilePanelHeader = (
    <div className="flex flex-col gap-3 pb-4 mb-2 border-b border-slate-100">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-700 via-indigo-600 to-blue-800 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
          <CalendarCheck2 className="w-5 h-5" />
        </div>
        <div>
          <div className="font-black text-base text-slate-900 tracking-tight">
            {isAdminView
              ? 'SPIHER Admin Portal'
              : isFacultyView
              ? 'SPIHER Faculty Portal'
              : isStudentView
              ? 'SPIHER Student Portal'
              : 'SPIHER CR Portal'}
          </div>
          <div className="text-xs text-slate-400 font-medium">
            {semesterSettings.classroom} • {semesterSettings.semesterLabel}
          </div>
        </div>
      </div>

      {realIsAdmin && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
            <Eye className="w-3 h-3" />
            <span>View As (Role Preview)</span>
          </div>
          {renderPreviewSegmentedControl(false)}
        </div>
      )}
    </div>
  );

  // ── User Identity Footer inside the sliding panel ────────────────────────
  const mobilePanelFooter = (
    <div className="pt-4 mt-2 border-t border-slate-100 space-y-3">
      {/* User info card */}
      {user && (
        <div className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200/80 rounded-2xl">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center text-sm font-black shrink-0 shadow-xs">
            {user.name.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-black text-slate-800 truncate">{user.name}</div>
            <div className="text-[11px] font-mono text-slate-500 capitalize">
              {user.role === 'admin'
                ? previewRole
                  ? `Administrator · Viewing as ${PREVIEW_ROLE_LABELS[previewRole]}`
                  : 'Administrator'
                : user.role === 'faculty'
                ? `Faculty (${user.assignedSubjects?.join(', ') || 'Subject'})`
                : user.role === 'cr'
                ? `Class Representative${user.class_id ? ` · ${user.class_id}` : ''}`
                : user.student_id}
            </div>
          </div>
        </div>
      )}

      {/* Action buttons (Change password + Logout) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setIsPasswordModalOpen(true)}
          className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors cursor-pointer shadow-2xs"
        >
          <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
          <span>Password</span>
        </button>

        <button
          type="button"
          onClick={handleLogoutClick}
          className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-rose-700 bg-rose-50/70 border border-rose-200 rounded-xl hover:bg-rose-100 hover:text-rose-800 transition-colors cursor-pointer shadow-2xs"
        >
          <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* ════════════════════════════════════════════════════════════════════
          STICKY HEADER + ROLE PREVIEW ISOLATION BANNER
         ════════════════════════════════════════════════════════════════════ */}
      <div className="sticky top-0 z-30">
        <header className="bg-white/95 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6">
            <div className="flex items-center justify-between h-16 gap-1.5 lg:gap-2">

              {/* Logo & Brand */}
              <div className="flex items-center gap-2.5 shrink-0">
                <NavLink to={homeRoute} className="flex items-center gap-2.5 group">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-blue-700 via-indigo-600 to-blue-800 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform shrink-0">
                    <CalendarCheck2 className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-sm sm:text-base text-slate-900 tracking-tight">
                        SPIHER
                      </span>
                      <span className="text-[10px] bg-blue-50 text-blue-700 font-extrabold px-1.5 py-0.5 rounded-md border border-blue-200/60">
                        {isLoginPage
                          ? 'Portal'
                          : isStudentView
                          ? 'Student'
                          : isFacultyView
                          ? 'Faculty'
                          : isAdminView
                          ? 'Admin'
                          : 'CR Portal'}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'text-[10px] text-slate-400 font-medium leading-none',
                        realIsAdmin ? 'hidden sm:inline lg:hidden 2xl:inline' : 'hidden sm:inline'
                      )}
                    >
                      {semesterSettings.classroom} • {semesterSettings.shortLabel}
                    </span>
                  </div>
                </NavLink>
              </div>

              {/* ── Desktop Navigation Links (Strictly Role-Isolated) ── */}
              {isAuthenticated && !isLoginPage && (
                <nav
                  className={cn(
                    'hidden items-center gap-0.5 min-w-0 overflow-x-auto no-scrollbar',
                    isAdminView ? 'xl:flex' : 'lg:flex lg:gap-1'
                  )}
                >
                  {isStudentView ? (
                    <NavLink
                      to="/student-portal"
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap',
                          isActive
                            ? 'bg-blue-600 text-white shadow-xs font-black'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        )
                      }
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>My Dashboard</span>
                    </NavLink>
                  ) : isFacultyView ? (
                    <NavLink
                      to="/faculty-report"
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap',
                          isActive ||
                            location.pathname === '/faculty-report' ||
                            location.pathname === '/subject-report'
                            ? 'bg-amber-600 text-white shadow-xs font-black'
                            : 'text-amber-900 bg-amber-50/80 hover:bg-amber-100 border border-amber-300 font-bold'
                        )
                      }
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {user?.defaultSubject ? `${user.defaultSubject} Register` : 'Faculty Register'}
                      </span>
                    </NavLink>
                  ) : (
                    <>
                      <NavLink
                        to="/attendance"
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                            isActive &&
                              location.pathname === '/attendance' &&
                              !location.search.includes('tab=report')
                              ? 'bg-blue-600 text-white shadow-xs font-black'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          )
                        }
                      >
                        <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Attendance</span>
                      </NavLink>

                      <NavLink
                        to="/attendance-report"
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                            isActive ||
                              location.pathname === '/attendance-report' ||
                              location.pathname === '/report' ||
                              location.search.includes('tab=report')
                              ? 'bg-emerald-600 text-white shadow-xs font-black'
                              : 'text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100 border border-emerald-300 font-bold'
                          )
                        }
                      >
                        <MessageCircle className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>WhatsApp Report</span>
                      </NavLink>

                      <NavLink
                        to="/backlog-entry"
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                            isActive || location.pathname === '/rapid-entry'
                              ? 'bg-blue-600 text-white shadow-xs font-black'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          )
                        }
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Backlog</span>
                      </NavLink>

                      <NavLink
                        to="/students"
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                            isActive
                              ? 'bg-blue-600 text-white shadow-xs font-black'
                              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          )
                        }
                      >
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span>Students</span>
                      </NavLink>

                      {/* Admin-only sections: Faculty, Student View, Admin */}
                      {isAdminView && (
                        <>
                          <NavLink
                            to="/faculty-report"
                            className={({ isActive }) =>
                              cn(
                                'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                                isActive || location.pathname === '/subject-report'
                                  ? 'bg-blue-600 text-white shadow-xs font-black'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                              )
                            }
                          >
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            <span>Faculty</span>
                          </NavLink>

                          <NavLink
                            to="/student-portal"
                            className={({ isActive }) =>
                              cn(
                                'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                                isActive
                                  ? 'bg-indigo-600 text-white shadow-xs font-black'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                              )
                            }
                          >
                            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                            <span>Student View</span>
                          </NavLink>

                          <NavLink
                            to="/admin"
                            className={({ isActive }) =>
                              cn(
                                'flex items-center gap-1 px-1.5 2xl:px-2.5 py-1.5 rounded-xl text-[11px] 2xl:text-xs font-bold transition-all whitespace-nowrap shrink-0',
                                isActive
                                  ? 'bg-blue-600 text-white shadow-xs font-black'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                              )
                            }
                          >
                            <Settings className="w-3.5 h-3.5 shrink-0" />
                            <span>Admin</span>
                          </NavLink>
                        </>
                      )}
                    </>
                  )}
                </nav>
              )}

              {/* ── Right Section (Desktop & Tablet) ── */}
              <div
                className={cn(
                  'hidden md:flex items-center gap-2 shrink-0 md:pr-24',
                  isAdminView ? 'xl:pr-0' : 'lg:pr-0'
                )}
              >
                {isLoginPage ? (
                  <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700">
                    <Shield className="w-4 h-4 text-blue-600" />
                    <span>Secure Authentication Portal</span>
                  </div>
                ) : (
                  <>
                    {/* Class Selector (locked static badge for class-scoped CRs) */}
                    {isAuthenticated &&
                      !isStudentView &&
                      (isClassLockedCR ? lockedClassBadge : <ClassSelector compact />)}

                    {/* Role Preview Selector ("View As") — only for real Admin */}
                    {isAuthenticated && realIsAdmin && (
                      <>
                        {/* Segmented pills on wide desktop (1536px+) */}
                        <div className="hidden 2xl:flex items-center gap-1.5">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-1 shrink-0">
                            <Eye className="w-3 h-3" />
                            <span>View As</span>
                          </span>
                          {renderPreviewSegmentedControl(true)}
                        </div>

                        {/* Compact select on md..xl */}
                        <div className="flex 2xl:hidden items-center gap-1 bg-indigo-50/90 border border-indigo-200/80 rounded-xl px-2 py-1">
                          <Eye className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          <select
                            aria-label="View As Role"
                            value={activePreviewSelection}
                            onChange={(e) => handleSelectPreviewRole(e.target.value as UserRole)}
                            className="bg-transparent text-[11px] font-bold text-indigo-900 focus:outline-none cursor-pointer"
                          >
                            {ROLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {isAuthenticated && user ? (
                      <div className="flex items-center gap-1 bg-slate-50 border border-slate-200/90 p-1 pl-2 rounded-2xl shadow-2xs">
                        {/* Live Cloud Sync indicator */}
                        <button
                          type="button"
                          onClick={() => {
                            if (syncStatus.pendingCount > 0 || syncStatus.lastError) {
                              void syncOfflineQueueNow();
                            }
                          }}
                          className={cn(
                            'flex items-center gap-1 pr-1 text-[10px] font-bold whitespace-nowrap',
                            !syncStatus.isOnline
                              ? 'text-amber-700'
                              : syncStatus.lastError
                              ? 'text-rose-700 cursor-pointer hover:underline'
                              : syncStatus.isSyncing
                              ? 'text-blue-700'
                              : syncStatus.pendingCount > 0
                              ? 'text-amber-700 cursor-pointer hover:underline'
                              : 'text-emerald-700'
                          )}
                          title={
                            !syncStatus.isOnline
                              ? `Offline (${syncStatus.pendingCount} pending locally)`
                              : syncStatus.lastError
                              ? `Sync error: ${syncStatus.lastError} (click to retry)`
                              : syncStatus.isSyncing
                              ? 'Syncing records with Supabase...'
                              : syncStatus.pendingCount > 0
                              ? `${syncStatus.pendingCount} queued record(s) pending — click to sync now`
                              : syncStatus.lastSyncedAt
                              ? `Supabase synced at ${syncStatus.lastSyncedAt}`
                              : 'Supabase Cloud Connected'
                          }
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full shrink-0',
                              !syncStatus.isOnline
                                ? 'bg-amber-500'
                                : syncStatus.lastError
                                ? 'bg-rose-500'
                                : syncStatus.isSyncing
                                ? 'bg-blue-500 animate-ping'
                                : syncStatus.pendingCount > 0
                                ? 'bg-amber-500 animate-pulse'
                                : 'bg-emerald-500'
                            )}
                          />
                          <span className="hidden 2xl:inline">
                            {!syncStatus.isOnline
                              ? 'Offline'
                              : syncStatus.lastError
                              ? 'Sync Err'
                              : syncStatus.isSyncing
                              ? 'Syncing'
                              : syncStatus.pendingCount > 0
                              ? `${syncStatus.pendingCount} Pending`
                              : 'Sync'}
                          </span>
                        </button>

                        <div className="h-4 w-px bg-slate-200" />

                        {/* User info */}
                        <div className="flex items-center gap-1.5 px-1">
                          <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                            {user.name.charAt(0)}
                          </div>
                          <div
                            className={cn(
                              'text-left truncate max-w-[110px]',
                              realIsAdmin ? 'hidden 2xl:block' : 'block'
                            )}
                          >
                            <div className="text-xs font-bold text-slate-800 truncate leading-tight">
                              {user.name}
                            </div>
                            <div className="text-[9px] text-slate-400 uppercase font-mono leading-none">
                              {user.role === 'admin'
                                ? previewRole
                                  ? `Admin → ${PREVIEW_ROLE_LABELS[previewRole]}`
                                  : 'Admin'
                                : user.role === 'faculty'
                                ? user.defaultSubject || 'Faculty'
                                : user.role === 'cr'
                                ? user.class_id || 'CR'
                                : user.student_id}
                            </div>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <button
                          type="button"
                          onClick={() => setIsPasswordModalOpen(true)}
                          className="w-7 h-7 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-colors cursor-pointer"
                          title="Change Password"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={handleLogoutClick}
                          className="w-7 h-7 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
                          title="Logout"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <NavLink
                        to="/login"
                        className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 rounded-xl shadow-xs transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Login</span>
                      </NavLink>
                    )}
                  </>
                )}
              </div>

              {/* ── Mobile Right Header Area ── */}
              <div className="flex md:hidden items-center gap-2 pr-20">
                {isLoginPage && (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-lg text-[10px] font-bold text-slate-700">
                    <Shield className="w-3.5 h-3.5 text-blue-600" />
                    <span>Secure Login</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* ── Prominent Slim Role Preview Banner ── */}
        {isAuthenticated && !isLoginPage && realIsAdmin && previewRole && (
          <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 text-white border-b border-indigo-700/40 shadow-xs">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                <Eye className="w-3.5 h-3.5 shrink-0 text-indigo-100" />
                <span className="truncate">
                  Previewing as{' '}
                  <span className="font-black underline decoration-white/50 underline-offset-2">
                    {PREVIEW_ROLE_LABELS[previewRole]}
                  </span>{' '}
                  — UI Isolation Active
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRole(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-black tracking-tight transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Exit Preview</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════════
          MOBILE & TABLET STAGGERED MENU OVERLAY
          Hidden when on login page, unauthenticated, or full desktop (lg+)
         ════════════════════════════════════════════════════════════════════ */}
      {isAuthenticated && !isLoginPage && (
        <div className={isAdminView ? 'xl:hidden' : 'lg:hidden'}>
          <StaggeredMenu
            position="right"
            items={mobileMenuItems}
            displaySocials={false}
            displayItemNumbering={true}
            colors={['#c7d2fe', '#6366f1', '#4338ca']}
            accentColor="#4f46e5"
            menuButtonColor="#0f172a"
            openMenuButtonColor="#0f172a"
            changeMenuColorOnOpen={false}
            closeOnClickAway={true}
            panelHeader={mobilePanelHeader}
            panelFooter={mobilePanelFooter}
          />
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
          MOBILE STICKY BOTTOM CLASS SELECTOR BAR
          Shown only on mobile (md:hidden) for authenticated non-student users
         ════════════════════════════════════════════════════════════════════ */}
      {isAuthenticated && !isLoginPage && !isStudentView && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-4 py-2">
          <div className="flex items-center justify-between gap-3 max-w-sm mx-auto">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0 flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
              <span>Active Class:</span>
            </span>
            {isClassLockedCR ? lockedClassBadge : <ClassSelector compact />}
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </>
  );
};

export default Navbar;
