import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Eye, EyeOff, Lock, Mail, Loader2, Download } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { usePwaStore } from '../../stores/pwaStore';
import { installOrShowInstructions } from '../../lib/pwa';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';

export function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const { isStandalone } = usePwaStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return toast.error('Please fill in all fields');

    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      const { user } = res.data.data;
      // Cookie is set automatically by the backend (httpOnly)
      // We only store user metadata in the store for UI
      setAuth(user);
      toast.success('Welcome back!');
      navigate('/');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0E0F11] md:bg-background flex items-center justify-center px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="w-full max-w-sm py-8">
        {/* Logo */}
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-[#E4A84B] md:bg-primary flex items-center justify-center shadow-sm">
            <span className="text-[#0E0F11] md:text-primary-foreground font-bold text-lg">D</span>
          </div>
          <div>
            <span className="text-2xl font-semibold text-[#F5F2EB] md:text-foreground tracking-tight block leading-none">
              DevOS
            </span>
            <span className="text-[11px] text-[#8E929B] md:hidden">Personal Operating System</span>
          </div>
        </div>

        {/* Card */}
        <div className="bg-[#151619] border border-white/[0.08] md:bg-card md:border-border rounded-2xl md:rounded-lg p-6 shadow-lg">
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-[#F5F2EB] md:text-foreground">Sign in</h2>
            <p className="text-sm text-[#8E929B] md:text-muted-foreground mt-1">
              Enter your credentials to access your workspace
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9 h-11 md:h-9 text-base md:text-sm"
                  autoComplete="email"
                  disabled={loading}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-[#E4A84B] md:text-primary hover:underline py-1"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-11 h-11 md:h-9 text-base md:text-sm"
                  autoComplete="current-password"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full min-h-[44px] md:min-h-0 rounded-xl md:rounded-md" disabled={loading}>
              {loading ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Signing in...</>
              ) : 'Sign in'}
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-4">
          DevOS is invite-only. Contact your admin if you need access.
        </p>

        {!isStandalone && (
          <div className="mt-5 flex justify-center md:hidden">
            <button
              type="button"
              onClick={() => void installOrShowInstructions()}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#151619] border border-white/[0.1] text-xs font-medium text-[#F5F2EB] active:scale-95 transition-all shadow-sm"
            >
              <Download className="w-4 h-4 text-[#E4A84B]" />
              <span>Install DevOS App</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
