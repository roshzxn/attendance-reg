import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { CheckSquare, Mail, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { RoleLoginCard } from '../LoginPage';
import { cn } from '../../lib/utils';

const CR_CLASS_OPTIONS = [
  { classId: 'CSE-25', email: 'cr.cse25@spiher.ac.in', label: 'CSE-25' },
  { classId: 'AIDS-25', email: 'cr.aids25@spiher.ac.in', label: 'AIDS-25' },
] as const;

const CR_ALLOWED_PATHS = [
  '/attendance',
  '/attendance-report',
  '/report',
  '/backlog-entry',
  '/rapid-entry',
  '/students',
];

export const CRLoginPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { loginAsCR } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  const targetPath =
    fromPath && CR_ALLOWED_PATHS.some((p) => fromPath.startsWith(p)) ? fromPath : '/attendance';

  const handleSelectClass = (email: string) => {
    setIdentifier(email);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const cleanId = identifier.trim();
    const cleanPass = password.trim();

    if (!cleanId) {
      setErrorMsg('Please select a class or enter your CR email address.');
      setLoading(false);
      return;
    }
    if (!cleanPass) {
      setErrorMsg('Please enter your CR password.');
      setLoading(false);
      return;
    }

    try {
      const res = await loginAsCR(cleanId, cleanPass);
      if (res.success && res.user) {
        toast.success('Welcome, Class Representative!', 'CR Login Successful');
        navigate(targetPath, { replace: true });
      } else {
        setErrorMsg(res.error || 'CR login failed. Please check your credentials.');
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setLoading(false);
    }
  };

  const classSelector = (
    <div className="pt-2 border-t border-emerald-200/70 space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-900 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-emerald-600" />
          <span>Select Class Section:</span>
        </span>
        <span className="text-[10px] text-emerald-700 font-medium">Auto-fills CR email</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {CR_CLASS_OPTIONS.map((opt) => {
          const isSelected = identifier.trim().toLowerCase() === opt.email;
          return (
            <button
              key={opt.classId}
              type="button"
              onClick={() => handleSelectClass(opt.email)}
              className={cn(
                'px-3 py-2 rounded-xl text-xs font-extrabold transition-all border text-left cursor-pointer',
                isSelected
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                  : 'bg-white text-slate-700 border-emerald-200/90 hover:bg-emerald-100/60'
              )}
            >
              <div>{opt.label}</div>
              <div
                className={cn(
                  'text-[10px] font-mono truncate',
                  isSelected ? 'text-emerald-100' : 'text-slate-400'
                )}
              >
                {opt.email}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <RoleLoginCard
      theme="cr"
      portalTitle="SPIHER CR Attendance Portal"
      badgeText="Class Representative"
      heading="Class Representative Sign In"
      description="Choose your class section or enter your CR email to mark period attendance and share daily WhatsApp reports."
      headerTag="Daily Attendance"
      identifierLabel="CR Email Address"
      identifierPlaceholder="e.g. cr.cse25@spiher.ac.in or cr.aids25@spiher.ac.in"
      identifierValue={identifier}
      onIdentifierChange={(val) => {
        setIdentifier(val);
        if (errorMsg) setErrorMsg(null);
      }}
      passwordValue={password}
      onPasswordChange={(val) => {
        setPassword(val);
        if (errorMsg) setErrorMsg(null);
      }}
      submitLabel="Sign In as Class Representative"
      loading={loading}
      errorMsg={errorMsg}
      onSubmit={handleSubmit}
      icon={<CheckSquare className="w-7 h-7" />}
      identifierIcon={<Mail className="w-4 h-4 text-emerald-600" />}
      bannerExtra={classSelector}
      footerLabel="CR Attendance Auth"
    />
  );
};

export default CRLoginPage;
