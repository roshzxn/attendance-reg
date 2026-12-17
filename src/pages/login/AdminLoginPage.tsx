import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Shield, Mail } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { RoleLoginCard } from '../LoginPage';

export const AdminLoginPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { loginAsAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  const targetPath = fromPath && !fromPath.startsWith('/login') ? fromPath : '/admin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const cleanId = identifier.trim();
    const cleanPass = password.trim();

    if (!cleanId) {
      setErrorMsg('Please enter your administrator email address.');
      setLoading(false);
      return;
    }
    if (!cleanPass) {
      setErrorMsg('Please enter your administrator password.');
      setLoading(false);
      return;
    }

    try {
      const res = await loginAsAdmin(cleanId, cleanPass);
      if (res.success && res.user) {
        toast.success('Welcome, Administrator!', 'Admin Login Successful');
        navigate(targetPath, { replace: true });
      } else {
        setErrorMsg(res.error || 'Administrator login failed. Please check your credentials.');
      }
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleLoginCard
      theme="admin"
      portalTitle="SPIHER Admin Console"
      badgeText="Administrator"
      heading="Administrator Sign In"
      description="Enter your administrator email and password to manage rosters, subjects, timetables, and system settings."
      headerTag="System Control"
      identifierLabel="Administrator Email"
      identifierPlaceholder="e.g. admin@spiher.ac.in"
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
      submitLabel="Sign In as Administrator"
      loading={loading}
      errorMsg={errorMsg}
      onSubmit={handleSubmit}
      icon={<Shield className="w-7 h-7" />}
      identifierIcon={<Mail className="w-4 h-4 text-purple-600" />}
      footerLabel="Restricted Admin Auth"
    />
  );
};

export default AdminLoginPage;
