import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { GraduationCap, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { RoleLoginCard } from '../LoginPage';

export const StudentLoginPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { loginAsStudent } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  const targetPath = fromPath && fromPath.startsWith('/student-portal') ? fromPath : '/student-portal';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const cleanId = identifier.trim();
    const cleanPass = password.trim();

    if (!cleanId) {
      setErrorMsg('Please enter your Roll Number or College Email.');
      setLoading(false);
      return;
    }
    if (!cleanPass) {
      setErrorMsg('Please enter your account password.');
      setLoading(false);
      return;
    }

    try {
      const res = await loginAsStudent(cleanId, cleanPass);
      if (res.success && res.user) {
        toast.success(`Welcome back, ${res.user.name}!`, 'Sign In Successful');
        navigate(targetPath, { replace: true });
      } else {
        setErrorMsg(res.error || 'Sign in failed. Please verify your Roll Number or College Email.');
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleLoginCard
      theme="student"
      portalTitle="SPIHER Student Portal"
      badgeText="Student Access"
      heading="Student Sign In"
      description="Enter your registered Roll Number (e.g. SPC25CSU001) or College Email ID to view your attendance records."
      identifierLabel="Roll Number or College Email"
      identifierPlaceholder="e.g. SPC25CSU001 or student@spiher.ac.in"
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
      submitLabel="Sign In to Student Portal"
      loading={loading}
      errorMsg={errorMsg}
      onSubmit={handleSubmit}
      icon={<GraduationCap className="w-7 h-7" />}
      identifierIcon={<Mail className="w-4 h-4 text-blue-500" />}
      footerLabel="Student Attendance Portal"
    />
  );
};

export default StudentLoginPage;
