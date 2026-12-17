import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { buildDynamicFacultyAccounts, FacultyAccount } from '../../data/faculty';
import { fetchAllSubjects } from '../../services/subjectService';
import { RoleLoginCard } from '../LoginPage';
import { cn } from '../../lib/utils';

export const FacultyLoginPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedFacultySubject, setSelectedFacultySubject] = useState<string | null>(null);
  const [facultyAccounts, setFacultyAccounts] = useState<FacultyAccount[]>([]);

  const { loginAsFaculty } = useAuth();
  const { semesterSettings } = useApp();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    fetchAllSubjects()
      .then((subs) => {
        setFacultyAccounts(buildDynamicFacultyAccounts(subs));
      })
      .catch(() => {
        setFacultyAccounts(buildDynamicFacultyAccounts([]));
      });
  }, []);

  const subjectFacultyChips = facultyAccounts.filter((f) => f.id !== 'faculty_general');

  const handleSelectQuickSubject = (fac: FacultyAccount) => {
    setSelectedFacultySubject(fac.defaultSubject);
    setIdentifier(fac.username);
    setPassword('');
    setErrorMsg(null);
  };

  const handleSelectGeneralAdvisor = () => {
    setSelectedFacultySubject(null);
    setIdentifier('faculty@spiher.ac.in');
    setPassword('');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const cleanId = identifier.trim();
    const cleanPass = password.trim();

    if (!cleanId) {
      setErrorMsg('Please enter your subject code or faculty email.');
      setLoading(false);
      return;
    }
    if (!cleanPass) {
      setErrorMsg('Please enter your faculty password.');
      setLoading(false);
      return;
    }

    try {
      const res = await loginAsFaculty(cleanId, cleanPass);
      if (res.success && res.user) {
        const targetSubj =
          res.user.defaultSubject ||
          (res.user.assignedSubjects && res.user.assignedSubjects[0]) ||
          '';
        toast.success(
          targetSubj
            ? `Welcome, ${res.user.name}! Routing to ${targetSubj} register…`
            : `Welcome, ${res.user.name}!`,
          'Faculty Login Verified'
        );
        navigate(
          targetSubj
            ? `/faculty-report?subject=${encodeURIComponent(targetSubj)}`
            : '/faculty-report',
          { replace: true }
        );
      } else {
        setErrorMsg(res.error || 'Faculty login failed. Please check your subject code or password.');
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setLoading(false);
    }
  };

  const subjectSelector = (
    <div className="pt-2 border-t border-amber-200/70 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-900 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-600" />
          <span>Tap Your Subject:</span>
        </span>
        <span className="text-[10px] text-amber-700 font-medium">Auto-fills login ID</span>
      </div>

      {subjectFacultyChips.length > 0 ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
          {subjectFacultyChips.map((fac) => {
            const isSelected =
              selectedFacultySubject === fac.defaultSubject ||
              identifier.trim().toLowerCase() === fac.username.toLowerCase();
            return (
              <button
                key={fac.id}
                type="button"
                onClick={() => handleSelectQuickSubject(fac)}
                className={cn(
                  'px-2 py-1.5 rounded-xl text-[11px] font-extrabold transition-all border text-center truncate cursor-pointer',
                  isSelected
                    ? 'bg-amber-600 text-white border-amber-700 shadow-2xs scale-[1.02]'
                    : 'bg-white text-slate-700 border-amber-200/90 hover:bg-amber-100/60'
                )}
                title={`${fac.name} — ${fac.assignedSubjects.join(', ')}`}
              >
                {fac.defaultSubject}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-amber-800 bg-white/75 border border-amber-200 rounded-xl px-2.5 py-2">
          No {semesterSettings.shortLabel} subjects configured yet. Sign in with{' '}
          <code className="font-mono font-bold">faculty@spiher.ac.in</code> for Class Advisor access.
        </p>
      )}

      <button
        type="button"
        onClick={handleSelectGeneralAdvisor}
        className={cn(
          'w-full px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all text-left flex items-center justify-between cursor-pointer',
          identifier.trim().toLowerCase() === 'faculty@spiher.ac.in' ||
            identifier.trim().toLowerCase() === 'faculty'
            ? 'bg-amber-600 text-white border-amber-700'
            : 'bg-white/80 text-amber-900 border-amber-200/90 hover:bg-amber-100/60'
        )}
      >
        <span>Class Advisor / General Faculty</span>
        <span className="font-mono text-[10px] opacity-85">faculty@spiher.ac.in</span>
      </button>
    </div>
  );

  return (
    <RoleLoginCard
      theme="faculty"
      portalTitle="SPIHER Faculty Portal"
      badgeText="Subject Faculty"
      heading="Subject Faculty In-Charge Sign In"
      description="Select your configured subject below or enter your subject code / faculty@spiher.ac.in to open your subject register."
      headerTag="Subject-Direct Access"
      identifierLabel="Subject Code or Faculty Email"
      identifierPlaceholder="e.g. faculty@spiher.ac.in or subject code"
      identifierValue={identifier}
      onIdentifierChange={(val) => {
        setIdentifier(val);
        setSelectedFacultySubject(null);
        if (errorMsg) setErrorMsg(null);
      }}
      passwordValue={password}
      onPasswordChange={(val) => {
        setPassword(val);
        if (errorMsg) setErrorMsg(null);
      }}
      submitLabel="Sign In to Faculty Subject Portal"
      loading={loading}
      errorMsg={errorMsg}
      onSubmit={handleSubmit}
      icon={<BookOpen className="w-7 h-7" />}
      identifierIcon={<BookOpen className="w-4 h-4 text-amber-600" />}
      bannerExtra={subjectSelector}
      footerLabel="Faculty Subject Auth"
    />
  );
};

export default FacultyLoginPage;
