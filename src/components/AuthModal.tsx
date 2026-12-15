import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { RegionCode } from '../types/store';
import { type AuthUser, apiRequest } from '../utils/auth';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: AuthMode;
  resetToken: string | null;
  defaultRegion: RegionCode;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

const inputClass =
  'w-full border border-[#E5E2DC] rounded-md px-3 py-2.5 text-sm bg-white text-[#171614] focus:outline-none focus:border-[#7D2036]';

export function AuthModal({
  isOpen,
  initialMode,
  resetToken,
  defaultRegion,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [region, setRegion] = useState<RegionCode>(defaultRegion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrors({});
      setMessage('');
      setRegion(defaultRegion);
    }
  }, [isOpen, initialMode, defaultRegion]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrors({});
    setMessage('');
  };

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage('');
    try {
      if (mode === 'login' || mode === 'register') {
        const path = mode === 'login' ? '/api/auth/login/' : '/api/auth/register/';
        const body =
          mode === 'login'
            ? { email, password }
            : { fullName, email, mobile, password, region };
        const r = await apiRequest(path, 'POST', body);
        if (r.ok) {
          onAuthenticated(r.data.user, r.data.token);
          setPassword('');
          onClose();
        } else if (r.data?.errors) {
          setErrors(r.data.errors);
        } else {
          setErrors({ form: r.data?.error ?? 'Something went wrong. Please try again.' });
        }
      } else if (mode === 'forgot') {
        await apiRequest('/api/auth/password-reset/', 'POST', { email });
        setMessage('If that email has an account, a reset link has been sent. It expires in 30 minutes.');
      } else {
        const r = await apiRequest('/api/auth/password-reset/confirm/', 'POST', {
          token: resetToken,
          password,
        });
        if (r.ok) {
          setPassword('');
          setMode('login');
          setMessage('Password updated. Please sign in.');
          window.history.replaceState({}, '', window.location.pathname);
        } else {
          setErrors({ form: r.data?.error ?? 'Could not reset the password.' });
        }
      }
    } catch {
      setErrors({ form: 'We could not reach the server. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<AuthMode, string> = {
    login: 'Sign in',
    register: 'Create your account',
    forgot: 'Reset your password',
    reset: 'Choose a new password',
  };

  const err = (key: string) =>
    errors[key] ? (
      <p role="alert" className="text-xs text-[#881337] mt-1">{errors[key]}</p>
    ) : null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={titles[mode]}>
      <div className="fixed inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <form
        onSubmit={submit}
        noValidate
        className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FAF9F7] rounded-lg border border-[#E5E2DC] shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-start justify-between">
          <h2 className="font-display text-2xl font-semibold text-[#171614]">{titles[mode]}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[#E5E2DC] cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {message && <p className="text-sm text-[#166534]" role="status">{message}</p>}
        {errors.form && <p className="text-sm text-[#881337]" role="alert">{errors.form}</p>}

        {mode === 'register' && (
          <>
            <div>
              <label className="text-xs font-medium" htmlFor="auth-name">Full name</label>
              <input id="auth-name" className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
              {err('fullName')}
            </div>
            <fieldset>
              <legend className="text-xs font-medium mb-1">Region</legend>
              <div className="flex gap-4 text-sm">
                {(['PK', 'UK'] as RegionCode[]).map((r) => (
                  <label key={r} className="inline-flex items-center gap-2">
                    <input type="radio" name="region" checked={region === r} onChange={() => setRegion(r)} />
                    {r === 'PK' ? 'Pakistan' : 'United Kingdom'}
                  </label>
                ))}
              </div>
              {err('region')}
            </fieldset>
            <div>
              <label className="text-xs font-medium" htmlFor="auth-mobile">Mobile number</label>
              <input id="auth-mobile" className={inputClass} value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder={region === 'PK' ? '+923001234567' : '+447123456789'} autoComplete="tel" />
              {err('mobile')}
            </div>
          </>
        )}

        {mode !== 'reset' && (
          <div>
            <label className="text-xs font-medium" htmlFor="auth-email">Email address</label>
            <input id="auth-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            {err('email')}
          </div>
        )}

        {mode !== 'forgot' && (
          <div>
            <label className="text-xs font-medium" htmlFor="auth-password">{mode === 'reset' ? 'New password' : 'Password'}</label>
            <input id="auth-password" type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {err('password')}
            {mode !== 'login' && (
              <p className="text-xs text-[#5C5852] mt-1">At least 8 characters with upper case, lower case and a number.</p>
            )}
          </div>
        )}

        <button type="submit" disabled={busy} className="w-full py-3 bg-[#171614] text-[#FAF9F7] text-sm font-semibold rounded-md hover:bg-[#7D2036] transition-colors min-h-[44px] disabled:opacity-60 cursor-pointer">
          {busy ? 'Please wait…' : titles[mode]}
        </button>

        <div className="flex justify-between text-xs text-[#5C5852]">
          {mode === 'login' && (
            <>
              <button type="button" className="underline cursor-pointer" onClick={() => switchMode('register')}>Create an account</button>
              <button type="button" className="underline cursor-pointer" onClick={() => switchMode('forgot')}>Forgot password?</button>
            </>
          )}
          {(mode === 'register' || mode === 'forgot') && (
            <button type="button" className="underline cursor-pointer" onClick={() => switchMode('login')}>Back to sign in</button>
          )}
        </div>
      </form>
    </div>
  );
}
