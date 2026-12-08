import { KeyRound, LogIn, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { isFirebaseConfigured } from '../lib/firebase.js';
import {
  claimFirstAdmin,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../services/authService.js';

export default function AuthModal({ open, onClose }) {
  const { user, needsFirstAdminBootstrap } = useAuth();
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        toast.success('Signed in successfully');
      } else {
        await signUpWithEmail({ email, password, displayName });
        toast.success('Account created! Role assigned.');
      }
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    try {
      await signInWithGoogle();
      toast.success('Signed in with Google');
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Google sign-in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAdmin = async () => {
    setSubmitting(true);
    try {
      await claimFirstAdmin(user);
      toast.success('You are now the project Admin!');
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Could not claim admin role');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-white">
              {user ? 'Account & Permissions' : mode === 'signin' ? 'Sign In' : 'Create Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isFirebaseConfigured ? (
          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            Firebase environment variables are not configured yet. Copy{' '}
            <code className="rounded bg-slate-950 px-1.5 py-0.5 text-amber-300">.env.example</code>{' '}
            to <code className="rounded bg-slate-950 px-1.5 py-0.5 text-amber-300">.env.local</code>{' '}
            and add your Firebase Web App config.
          </div>
        ) : needsFirstAdminBootstrap ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2 text-amber-300 font-semibold text-sm">
                <ShieldCheck className="h-4 w-4" />
                First-Admin Setup Available
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                No administrator has been registered for this Firebase project yet. You can
                claim the one-time First Admin role now, then promote other users to Operator or
                Admin from the Admin page.
              </p>
              <button
                type="button"
                onClick={handleClaimAdmin}
                disabled={submitting}
                className="mt-4 w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {submitting ? 'Initializing...' : 'Claim First Admin Role'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5 flex rounded-xl bg-slate-950 p-1 border border-slate-800">
              <button
                type="button"
                onClick={() => setMode('signin')}
                className={`flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'signin'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'signup'
                    ? 'bg-slate-800 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="h-4 w-4" />
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Auction Host"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 transition disabled:opacity-50"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'signin'
                    ? 'Sign In'
                    : 'Create Viewer Account'}
              </button>
            </form>

            <div className="my-4 flex items-center gap-3 text-xs text-slate-500">
              <div className="h-px flex-1 bg-slate-800" />
              <span>OR</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={submitting}
              className="w-full rounded-xl border border-slate-700 bg-slate-800/80 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 transition disabled:opacity-50"
            >
              Continue with Google
            </button>

            <p className="mt-4 text-center text-xs text-slate-400">
              New accounts start as <span className="text-slate-200 font-medium">Viewer</span>.
              If no Admin exists yet, you can claim First Admin right after signing in.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
