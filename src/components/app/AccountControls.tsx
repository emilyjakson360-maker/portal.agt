import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { ArrowRight, Eye, EyeOff, LockKeyhole, LogIn, LogOut, Mail } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { myWorkspaceAccess, type WorkspaceAccess } from '@/lib/workspace-access';
import { TEMPLATE_ONLY_MODE } from '@/lib/template-mode';

type AccountState = {
  user: User | null; loading: boolean; openSignIn: () => void;
  access: WorkspaceAccess | null; accessLoading: boolean; accessError: Error | null; refreshAccess: () => void;
};
const AccountContext = createContext<AccountState>({ user: null, loading: true, openSignIn: () => {}, access: null, accessLoading: false, accessError: null, refreshAccess: () => {} });
export const useAccount = () => useContext(AccountContext);
export function AccountProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!TEMPLATE_ONLY_MODE);
  const qc = useQueryClient();
  const navigate = useNavigate();
  useEffect(() => {
    if (TEMPLATE_ONLY_MODE) return;
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) {
        if (error) console.error('Could not restore Supabase session:', error);
        setUser(data.session?.user ?? null);
        setLoading(false);
      }
    }).catch((error) => {
      if (mounted) {
        console.error('Could not restore Supabase session:', error);
        setUser(null);
        setLoading(false);
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT', 'TOKEN_REFRESHED', 'USER_UPDATED', 'PASSWORD_RECOVERY'].includes(event)) return;
      setUser(session?.user ?? null);
      setLoading(false);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        qc.removeQueries({ queryKey: ['document'] });
        qc.removeQueries({ queryKey: ['cloud-history'] });
        qc.removeQueries({ queryKey: ['next-cloud-number'] });
        qc.removeQueries({ queryKey: ['workspace-members'] });
        qc.removeQueries({ queryKey: ['profit-loss-records'] });
      }
      void qc.invalidateQueries({ queryKey: ['workspace-access'] });
      void qc.invalidateQueries({ queryKey: ['documents'] });
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, [qc]);
  const access = useQuery({
    queryKey: ['workspace-access', user?.id],
    queryFn: myWorkspaceAccess,
    enabled: !!user,
    refetchOnWindowFocus: true,
    retry: 4,
    retryDelay: attempt => Math.min(250 * (2 ** attempt), 3000),
  });
  const value: AccountState = {
    user, loading,
    openSignIn: () => { void navigate({ to: '/login', search: { mode: 'signin' } }); },
    access: user ? access.data ?? null : null,
    accessLoading: !!user && access.isLoading,
    accessError: access.error,
    refreshAccess: () => { void access.refetch(); },
  };
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
export function useSignOut() {
  const qc = useQueryClient(); const navigate = useNavigate();
  return async () => {
    await qc.cancelQueries();
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch (error) {
      console.error('Could not contact Supabase during sign-out:', error);
      toast.message('Signing out locally. Supabase could not be reached.');
    } finally {
      qc.clear();
      void navigate({ to: '/login', search: { mode: 'signin' }, replace: true });
    }
  };
}
export function AccountControls() {
  const { user, openSignIn, loading } = useAccount();
  const signOut = useSignOut();
  return <div className="ml-auto shrink-0">{user ? <Button variant="ghost" size="sm" title={user.email} onClick={signOut}><LogOut className="h-4 w-4" /> Sign out</Button> : <Button variant="outline" size="sm" disabled={loading} onClick={openSignIn}><LogIn className="h-4 w-4" /> Sign in</Button>}</div>;
}
export function AccountForm({ recovery = false, allowSignup = true, returnPath = '/' }: { recovery?: boolean; allowSignup?: boolean; returnPath?: string }) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset' | 'recover'>(recovery ? 'recover' : 'signin');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [messageKind, setMessageKind] = useState<'status' | 'error'>('status');
  const [showPassword, setShowPassword] = useState(false);

  function authErrorMessage(error: unknown): string {
    const raw = error instanceof Error ? error.message : 'Authentication failed.';
    const message = raw.toLowerCase();
    if (message.includes('failed to fetch') || message.includes('network') || message.includes('load failed')) return 'Could not connect to Supabase. Check your internet connection and try again.';
    if (message.includes('invalid login credentials')) return 'The email or password is incorrect.';
    if (message.includes('email not confirmed')) return 'Please confirm your email address before signing in.';
    if (message.includes('user already registered')) return 'An account with this email already exists. Sign in or reset your password.';
    if (message.includes('password') && message.includes('characters')) return 'Password must contain at least 8 characters.';
    if (message.includes('captcha')) return 'Verification is required. Refresh the page and try again.';
    return raw;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setMessage('');
    setMessageKind('status');
    const cleanEmail = email.trim();
    if (mode !== 'recover' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setMessageKind('error');
      setMessage('Enter a valid email address.');
      setBusy(false);
      return;
    }
    if (mode !== 'reset' && password.length < 8) {
      setMessageKind('error');
      setMessage('Password must contain at least 8 characters.');
      setBusy(false);
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setMessageKind('error');
      setMessage('Passwords do not match.');
      setBusy(false);
      return;
    }
    try {
      const result = mode === 'signin' ? await supabase.auth.signInWithPassword({ email: cleanEmail, password })
        : mode === 'signup' ? await supabase.auth.signUp({ email: cleanEmail, password, options: { emailRedirectTo: `${window.location.origin}/login` } })
        : mode === 'reset' ? await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo: `${window.location.origin}/login?mode=recover` })
        : await supabase.auth.updateUser({ password });
      if (result.error) throw result.error;
      if (mode === 'signup') setMessage('Check your email to confirm your account. After that, the owner will review your access request.');
      else if (mode === 'reset') setMessage('Check your email for a password reset link.');
      else if (mode === 'recover') { setMessage('Password updated.'); setMode('signin'); }
      else { toast.success('Signed in.'); }
    } catch (error) {
      setMessageKind('error');
      setMessage(authErrorMessage(error));
    }
    finally { setBusy(false); }
  }
  async function signInWithGoogle() {
    setBusy(true);
    setMessage('');
    setMessageKind('status');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}${returnPath}` },
      });
      if (error) throw error;
    } catch (error) {
      setMessageKind('error');
      setMessage(authErrorMessage(error));
    }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <form onSubmit={submit} className="space-y-3">
      {mode !== 'recover' && <label className="block text-sm font-medium">
        <span className="block text-xs font-semibold text-[#17243D]">Email address</span>
        <span className="relative mt-1.5 flex h-11 items-center overflow-hidden rounded-lg border border-[#D9DEE7] focus-within:ring-2 focus-within:ring-[#17243D]/15">
          <span className="absolute inset-y-0 left-0 flex w-10 items-center justify-center border-r border-[#E5E9F0] bg-white text-[#718096]"><Mail className="h-4 w-4" aria-hidden /></span>
          <Input type="email" autoComplete="email" placeholder="name@company.com" className="h-full rounded-none border-0 bg-[#E8EFFB] pl-12 text-sm text-[#202A3A] placeholder:text-[#718096] focus-visible:ring-0" required value={email} onChange={e => setEmail(e.target.value)} />
        </span>
      </label>}
      {mode !== 'reset' && <label className="block text-sm font-medium">
        <span className="block text-xs font-semibold text-[#17243D]">{mode === 'recover' ? 'New password' : 'Password'}</span>
        <span className="relative mt-1.5 flex h-11 items-center overflow-hidden rounded-lg border border-[#D9DEE7] focus-within:ring-2 focus-within:ring-[#17243D]/15">
          <span className="absolute inset-y-0 left-0 flex w-10 items-center justify-center border-r border-[#E5E9F0] bg-white text-[#718096]"><LockKeyhole className="h-4 w-4" aria-hidden /></span>
          <Input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={mode === 'recover' ? 'New password' : 'Password'} className="h-full rounded-none border-0 bg-[#E8EFFB] pl-12 pr-11 text-sm text-[#202A3A] placeholder:text-[#718096] focus-visible:ring-0" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" className="absolute inset-y-0 right-0 flex w-10 items-center justify-center border-l border-[#E5E9F0] bg-white text-[#718096] hover:text-[#17243D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17243D]/20" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </span>
      </label>}
      {mode === 'signup' && <label className="block space-y-1.5 text-xs font-semibold text-[#17243D]">Confirm password<Input type="password" autoComplete="new-password" placeholder="Confirm password" className="h-11 rounded-lg border-[#D9DEE7] bg-[#E8EFFB] text-sm font-normal text-[#202A3A] placeholder:text-[#718096] focus-visible:ring-[#17243D]/20" minLength={8} required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} /></label>}
      {mode === 'signin' && <div className="flex justify-end"><Button type="button" variant="link" size="sm" className="h-auto px-0 py-0 text-xs text-[#17243D]" onClick={() => setMode('reset')}>Forgot password?</Button></div>}
      <Button type="submit" className="h-12 w-full rounded-lg bg-[#F5B000] text-base font-semibold text-[#17243D] shadow-sm hover:bg-[#E5A400]" disabled={busy}>
        {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Update password'}
        {mode === 'signin' && !busy && <ArrowRight className="h-4 w-4" />}
      </Button>
    </form>
    {message && <p role={messageKind === 'error' ? 'alert' : 'status'} className={`rounded-md px-3 py-2 text-sm ${messageKind === 'error' ? 'border border-destructive/30 bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'}`}>{message}</p>}
    {(mode === 'signin' || mode === 'signup') && <div className="space-y-3 pt-1">
      <div className="flex items-center gap-3 text-[10px] text-[#718096]"><span className="h-px flex-1 bg-[#E5E9F0]" />or continue with<span className="h-px flex-1 bg-[#E5E9F0]" /></div>
      <Button type="button" variant="outline" className="google-signin w-full rounded-lg" disabled={busy} onClick={signInWithGoogle}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.14-3.08-.4-4.55H24v9.02h12.88c-.58 2.96-2.25 5.47-4.72 7.16l7.62 5.91c4.45-4.1 7.2-10.14 7.2-17.54z"/><path fill="#FBBC05" d="M10.54 28.78A14.4 14.4 0 0 1 9.77 24c0-1.66.29-3.26.77-4.78l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.97l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.91l-7.62-5.91c-2.12 1.42-4.84 2.27-8.28 2.27-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
        Continue with Google
      </Button>
    </div>}
    {mode === 'signin' && allowSignup && <p className="pt-1 text-center text-xs text-muted-foreground">New to Document Studio? <Button type="button" variant="link" size="sm" className="h-auto p-0 font-semibold text-[#17243D]" onClick={() => setMode('signup')}>Create an account</Button></p>}
    {mode === 'signup' && <p className="text-center text-sm text-muted-foreground">Already have an account? <Button type="button" variant="link" size="sm" className="h-auto p-0 font-semibold" onClick={() => setMode('signin')}>Sign in</Button></p>}
    {mode === 'reset' && <Button type="button" variant="link" size="sm" className="mx-auto h-auto p-0" onClick={() => setMode('signin')}>Back to sign in</Button>}
  </div>;
}
