import { AlertCircle, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext.jsx';
import { isFirebaseConfigured } from '../lib/firebase.js';
import { claimFirstAdmin } from '../services/authService.js';

export default function SetupBanner() {
  const { user, needsFirstAdminBootstrap } = useAuth();
  const [claiming, setClaiming] = useState(false);

  if (!isFirebaseConfigured) {
    return (
      <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs sm:text-sm text-amber-200">
        <div className="mx-auto flex max-w-7xl items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            <strong>Firebase setup required:</strong> Copy{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">.env.example</code>{' '}
            to <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">.env.local</code>{' '}
            with your Firebase Web App credentials and restart the dev server. See{' '}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">README.md</code>.
          </span>
        </div>
      </div>
    );
  }

  if (needsFirstAdminBootstrap && user) {
    const handleClaim = async () => {
      setClaiming(true);
      try {
        await claimFirstAdmin(user);
        toast.success('First Admin initialized! You now have full Admin access.');
      } catch (err) {
        toast.error(err?.message || 'Failed to claim Admin');
      } finally {
        setClaiming(false);
      }
    };

    return (
      <div className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs sm:text-sm text-amber-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              No Admin has been set up for this Firebase project yet. Claim the one-time First
              Admin role for <strong>{user.email}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={handleClaim}
            disabled={claiming}
            className="rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {claiming ? 'Claiming...' : 'Claim First Admin'}
          </button>
        </div>
      </div>
    );
  }

  return null;
}
