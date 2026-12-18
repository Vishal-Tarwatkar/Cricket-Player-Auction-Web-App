import {
  AlertTriangle,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Shield,
  ShieldAlert,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import AuthModal from '../components/AuthModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import PlayerAvatar from '../components/PlayerAvatar.jsx';
import { DemoBadge, PlayerStatusBadge, RoleBadge } from '../components/StatusBadge.jsx';
import TeamLogo from '../components/TeamLogo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSeason } from '../context/SeasonContext.jsx';
import { SPECIALTIES, getTeamAuctionStatus } from '../lib/auctionRules.js';
import { parsePlayersCsv, SAMPLE_CSV_CONTENT } from '../lib/csvParser.js';
import { formatCurrency } from '../lib/formatters.js';
import {
  bulkImportPlayers,
  clearCurrentBlock,
  deletePlayer,
  deleteTeam,
  removeAllDemoData,
  resetAuctionState,
  saveSeasonConfig,
  seedDemoSeasonData,
  subscribeToAllUsers,
  updateUserRole,
  uploadImageAsset,
  uploadPlayerPhoto,
  upsertPlayer,
  upsertTeam,
} from '../services/adminService.js';
import { adminCorrectSoldPlayer } from '../services/auctionService.js';
import { claimFirstAdmin } from '../services/authService.js';

const TABS = [
  { id: 'season', label: 'Season & Controls', icon: Settings },
  { id: 'teams', label: 'Teams', icon: Trophy },
  { id: 'players', label: 'Players & CSV', icon: Users },
  { id: 'corrections', label: 'Corrections', icon: ShieldAlert },
  { id: 'users', label: 'Users & Roles', icon: UserCheck },
  { id: 'demo', label: 'Demo Data', icon: Database },
];

export default function AdminPage() {
  const { user, role, isAdmin, actor, needsFirstAdminBootstrap } = useAuth();
  const { seasonId, season, auctionState, teams, players, counts } = useSeason();
  const [activeTab, setActiveTab] = useState('season');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900/90 p-8 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-white">Admin Sign-In Required</h1>
        <p className="text-sm text-slate-400">
          Sign in with an Admin account to configure the season, manage teams and players, or
          assign user roles.
        </p>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
        >
          Sign In
        </button>
        <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      </div>
    );
  }

  if (needsFirstAdminBootstrap) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-amber-500/40 bg-amber-500/10 p-8 text-center space-y-4">
        <Shield className="mx-auto h-12 w-12 text-amber-400" />
        <h1 className="font-display text-2xl font-bold text-white">First-Admin Setup</h1>
        <p className="text-sm text-amber-100/90">
          No Admin exists yet for this Firebase project. Claim the one-time First Admin role for{' '}
          <strong>{user.email}</strong> to unlock the Admin console.
        </p>
        <button
          type="button"
          onClick={async () => {
            try {
              await claimFirstAdmin(user);
              toast.success('First Admin initialized!');
            } catch (err) {
              toast.error(err?.message || 'Bootstrap failed');
            }
          }}
          className="rounded-xl bg-amber-500 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400"
        >
          Claim First Admin Role
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="font-display text-xl font-bold text-white">Admin Access Required</h1>
        <p className="text-sm text-slate-300">
          Your account (<span className="font-semibold">{user.email}</span>) currently has the{' '}
          <RoleBadge role={role} /> role. Ask an Admin to promote your account on the Users &
          Roles tab.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Admin Control Room
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure Season 7 rules, manage the 10 teams & player pool, import CSVs, and control
          user access.
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition ${
                active
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === 'season' && (
        <SeasonTab
          seasonId={seasonId}
          season={season}
          auctionState={auctionState}
          actor={actor}
        />
      )}
      {activeTab === 'teams' && (
        <TeamsTab seasonId={seasonId} season={season} teams={teams} />
      )}
      {activeTab === 'players' && (
        <PlayersTab
          seasonId={seasonId}
          season={season}
          players={players}
          currentPlayerId={auctionState?.currentPlayerId}
        />
      )}
      {activeTab === 'corrections' && (
        <CorrectionsTab
          seasonId={seasonId}
          season={season}
          players={players}
          teams={teams}
          actor={actor}
        />
      )}
      {activeTab === 'users' && <UsersTab currentUid={user.uid} />}
      {activeTab === 'demo' && (
        <DemoTab seasonId={seasonId} season={season} counts={counts} teamsCount={teams.length} />
      )}
    </div>
  );
}

// ============================================================================
// 1. Season & Auction Controls Tab
// ============================================================================
function SeasonTab({ seasonId, season, auctionState, actor }) {
  const [form, setForm] = useState({
    name: season.name || 'Season 7',
    currencyLabel: season.currencyLabel || 'PTS',
    currencyPosition: season.currencyPosition || 'suffix',
    basePrice: season.basePrice || 1000,
    bidStep: season.bidStep || 200,
    enablePurseLimit: Boolean(season.enablePurseLimit),
    defaultTeamPurse: season.defaultTeamPurse || 25000,
    enableSquadLimit: Boolean(season.enableSquadLimit),
    maxSquadSize: season.maxSquadSize || 10,
    playerOrder: season.playerOrder || 'sequential',
  });
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setForm({
      name: season.name || 'Season 7',
      currencyLabel: season.currencyLabel || 'PTS',
      currencyPosition: season.currencyPosition || 'suffix',
      basePrice: season.basePrice || 1000,
      bidStep: season.bidStep || 200,
      enablePurseLimit: Boolean(season.enablePurseLimit),
      defaultTeamPurse: season.defaultTeamPurse || 25000,
      enableSquadLimit: Boolean(season.enableSquadLimit),
      maxSquadSize: season.maxSquadSize || 10,
      playerOrder: season.playerOrder || 'sequential',
    });
  }, [season]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSeasonConfig(seasonId, form, actor);
      toast.success('Season settings saved');
    } catch (err) {
      toast.error(err?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSave}
        className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-5"
      >
        <h2 className="font-display text-lg font-bold text-white">Season Configuration</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Season Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Player Draw Order
            </label>
            <select
              value={form.playerOrder}
              onChange={(e) => setForm((f) => ({ ...f, playerOrder: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="sequential">Sequential (Order #)</option>
              <option value="random">Random Draw</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Currency Label (e.g. PTS, Coins, ₹, $)
            </label>
            <input
              type="text"
              value={form.currencyLabel}
              onChange={(e) => setForm((f) => ({ ...f, currencyLabel: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Currency Label Position
            </label>
            <select
              value={form.currencyPosition}
              onChange={(e) => setForm((f) => ({ ...f, currencyPosition: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="suffix">After number (1,000 PTS)</option>
              <option value="prefix">Before number (₹1,000)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Default Base Price
            </label>
            <input
              type="number"
              min={1}
              required
              value={form.basePrice}
              onChange={(e) => setForm((f) => ({ ...f, basePrice: Number(e.target.value) }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono-num text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Quick-Bid Increment Step
            </label>
            <input
              type="number"
              min={1}
              required
              value={form.bidStep}
              onChange={(e) => setForm((f) => ({ ...f, bidStep: Number(e.target.value) }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono-num text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={form.enablePurseLimit}
                onChange={(e) => setForm((f) => ({ ...f, enablePurseLimit: e.target.checked }))}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Enforce Team Purse Limit
            </label>
            {form.enablePurseLimit && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Default Team Purse</label>
                <input
                  type="number"
                  min={1}
                  value={form.defaultTeamPurse}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, defaultTeamPurse: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono-num text-sm text-white"
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={form.enableSquadLimit}
                onChange={(e) => setForm((f) => ({ ...f, enableSquadLimit: e.target.checked }))}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Enforce Max Squad Size
            </label>
            {form.enableSquadLimit && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Auction Players per Team (excludes Owner &amp; Captain)
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.maxSquadSize}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxSquadSize: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono-num text-sm text-white"
                />
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Max Bid reserves base price for each remaining empty slot automatically.
                </p>
              </div>
            )}
          </div>
        </div>

        {form.enablePurseLimit &&
          form.enableSquadLimit &&
          Number(form.defaultTeamPurse) < Number(form.maxSquadSize) * Number(form.basePrice) && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
              <strong>Purse Warning:</strong> Default Team Purse (
              {Number(form.defaultTeamPurse).toLocaleString()}) is less than{' '}
              {form.maxSquadSize} slots × {Number(form.basePrice).toLocaleString()} base price (
              {(Number(form.maxSquadSize) * Number(form.basePrice)).toLocaleString()}). Teams will
              not be able to buy a full squad at base price.
            </div>
          )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Season Settings'}
        </button>
      </form>

      <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-white">Auction Recovery Controls</h2>
        <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs space-y-1">
          <div className="text-slate-400">
            Status: <strong className="text-white uppercase">{auctionState?.status || 'idle'}</strong>
          </div>
          <div className="text-slate-400">
            Round: <strong className="text-white">{auctionState?.roundNumber || 0}</strong> (
            {auctionState?.roundPool || 'available'})
          </div>
          <div className="text-slate-400">
            Current Player ID:{' '}
            <strong className="text-white font-mono-num">
              {auctionState?.currentPlayerId || 'None'}
            </strong>
          </div>
        </div>

        <button
          type="button"
          disabled={!auctionState?.currentPlayerId}
          onClick={async () => {
            try {
              await clearCurrentBlock(seasonId, actor);
              toast.success('Cleared current player from live block');
            } catch (err) {
              toast.error(err?.message || 'Failed to clear block');
            }
          }}
          className="w-full rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
        >
          Clear Current Player from Block
        </button>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reset Auction State to Idle
        </button>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Resetting auction state returns the live stage to Idle without deleting teams, players,
          or completed sales.
        </p>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Auction State"
        message="Reset the live auction state back to Idle (Round 0)? Existing Sold/Unsold player statuses and team rosters will NOT be deleted."
        confirmLabel="Reset State"
        onConfirm={async () => {
          try {
            await resetAuctionState(seasonId, actor);
            toast.success('Auction state reset to Idle');
            setConfirmReset(false);
          } catch (err) {
            toast.error(err?.message || 'Reset failed');
          }
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}

// ============================================================================
// 2. Teams Management Tab
// ============================================================================
function TeamsTab({ seasonId, season, teams }) {
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    shortName: '',
    color: '#10b981',
    logoUrl: '',
    ownerName: '',
    captainName: '',
    captainSpecialty: '',
    captainPhotoUrl: '',
    purseLimit: '',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCaptainPhoto, setUploadingCaptainPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: '',
      shortName: '',
      color: '#10b981',
      logoUrl: '',
      ownerName: '',
      captainName: '',
      captainSpecialty: '',
      captainPhotoUrl: '',
      purseLimit: '',
    });
  };

  const handleCaptainPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCaptainPhoto(true);
    try {
      const result = await uploadImageAsset(file);
      setForm((f) => ({ ...f, captainPhotoUrl: result.url }));
      toast.success(
        result.provider === 'cloudinary'
          ? 'Captain photo uploaded to Cloudinary!'
          : 'Captain photo compressed and attached!'
      );
    } catch (err) {
      toast.error(err?.message || 'Captain photo upload failed');
    } finally {
      setUploadingCaptainPhoto(false);
      e.target.value = '';
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const result = await uploadImageAsset(file);
      setForm((f) => ({ ...f, logoUrl: result.url }));
      toast.success(
        result.provider === 'cloudinary'
          ? 'Team logo uploaded to Cloudinary!'
          : 'Team logo compressed and attached!'
      );
    } catch (err) {
      toast.error(err?.message || 'Team logo upload failed');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertTeam(seasonId, form, editingId);
      toast.success(editingId ? 'Team updated' : 'Team added');
      resetForm();
    } catch (err) {
      toast.error(err?.message || 'Failed to save team');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4 h-fit"
      >
        <h2 className="font-display text-lg font-bold text-white">
          {editingId ? 'Edit Team' : 'Add Team'}
        </h2>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Team Name *</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Royal Challengers"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Short Code *</label>
            <input
              type="text"
              required
              maxLength={5}
              value={form.shortName}
              onChange={(e) => setForm((f) => ({ ...f, shortName: e.target.value.toUpperCase() }))}
              placeholder="RCB"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Team Color</label>
            <input
              type="color"
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              className="h-9 w-full rounded-xl border border-slate-700 bg-slate-950 p-1 cursor-pointer"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Team Logo URL (or upload below)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={form.logoUrl.startsWith('data:image/') ? '' : form.logoUrl}
              onChange={(e) => setForm((f) => ({ ...f, logoUrl: e.target.value }))}
              placeholder={
                form.logoUrl.startsWith('data:image/')
                  ? 'Compressed logo attached (paste https:// URL to replace)'
                  : 'https://...'
              }
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
            {form.logoUrl && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, logoUrl: '' }))}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-300 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
              <Upload className="h-3.5 w-3.5" />
              {uploadingLogo ? 'Processing...' : 'Upload Logo'}
              <input
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                disabled={uploadingLogo}
                className="hidden"
              />
            </label>
            <TeamLogo
              team={{
                name: form.name || 'Team',
                shortName: form.shortName || 'TEAM',
                color: form.color,
                logoUrl: form.logoUrl,
              }}
              size="sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Team Owner *
            </label>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
              placeholder="Owner full name"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Team Captain *
            </label>
            <input
              type="text"
              required
              value={form.captainName}
              onChange={(e) => setForm((f) => ({ ...f, captainName: e.target.value }))}
              placeholder="Captain full name"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3">
          <div className="text-xs font-semibold text-amber-300">
            Playing Captain Profile (No Base Price — Listed in Players &amp; Team)
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Captain Specialty / Expertise *
            </label>
            <input
              type="text"
              required
              list="captain-specialty-options"
              value={form.captainSpecialty}
              onChange={(e) => setForm((f) => ({ ...f, captainSpecialty: e.target.value }))}
              placeholder="Select or type specialty"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
            <datalist id="captain-specialty-options">
              {SPECIALTIES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Captain Photo URL (or upload below)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={form.captainPhotoUrl.startsWith('data:image/') ? '' : form.captainPhotoUrl}
                onChange={(e) => setForm((f) => ({ ...f, captainPhotoUrl: e.target.value }))}
                placeholder={
                  form.captainPhotoUrl.startsWith('data:image/')
                    ? 'Compressed photo attached (paste https:// URL to replace)'
                    : 'https://...'
                }
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
              {form.captainPhotoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, captainPhotoUrl: '' }))}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-300 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
                <Upload className="h-3.5 w-3.5" />
                {uploadingCaptainPhoto ? 'Processing...' : 'Upload Captain Photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCaptainPhotoUpload}
                  disabled={uploadingCaptainPhoto}
                  className="hidden"
                />
              </label>
              {form.captainPhotoUrl && (
                <PlayerAvatar
                  name={form.captainName || 'Captain'}
                  photoUrl={form.captainPhotoUrl}
                  size="sm"
                  accentColor={form.color}
                />
              )}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          Owner &amp; Playing Captain are added with the team;{' '}
          {season?.enableSquadLimit ? season.maxSquadSize || 10 : 10} additional players join via
          auction.
        </p>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">
            Custom Purse Override (blank = {season.defaultTeamPurse})
          </label>
          <input
            type="number"
            min={1}
            value={form.purseLimit}
            onChange={(e) => setForm((f) => ({ ...f, purseLimit: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 font-mono-num text-sm text-white"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving || uploadingLogo || uploadingCaptainPhoto}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {editingId ? 'Update Team' : 'Add Team'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">
            Configured Teams ({teams.length})
          </h2>
        </div>

        {teams.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No teams added yet.</p>
        ) : (
          <div className="space-y-2.5">
            {teams.map((t) => {
              const status = getTeamAuctionStatus(t, season);
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <TeamLogo team={t} size="sm" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{t.name}</span>
                        {t.isDemo && <DemoBadge />}
                      </div>
                      <div className="text-xs text-slate-400">
                        {t.ownerName ? `Owner: ${t.ownerName}` : 'No owner'} •{' '}
                        {t.captainName
                          ? `Capt: ${t.captainName}${t.captainSpecialty ? ` (${t.captainSpecialty})` : ''}`
                          : 'No captain'}
                      </div>
                      <div className="text-xs text-slate-400 font-mono-num">
                        {status.playerCount}
                        {season?.enableSquadLimit ? `/${status.maxSquad}` : ''} auction players •
                        Spent {formatCurrency(status.spent, season)}
                        {status.maxBid !== null &&
                          ` • Max Bid ${formatCurrency(status.maxBid, season)}`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(t.id);
                        setForm({
                          name: t.name || '',
                          shortName: t.shortName || '',
                          color: t.color || '#10b981',
                          logoUrl: t.logoUrl || '',
                          ownerName: t.ownerName || '',
                          captainName: t.captainName || '',
                          captainSpecialty: t.captainSpecialty || '',
                          captainPhotoUrl: t.captainPhotoUrl || '',
                          purseLimit: t.purseLimit || '',
                        });
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white"
                      aria-label={`Edit ${t.name}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await deleteTeam(seasonId, t);
                          toast.success(`Deleted ${t.name}`);
                        } catch (err) {
                          toast.error(err?.message || 'Cannot delete team');
                        }
                      }}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                      aria-label={`Delete ${t.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. Players & CSV Import Tab
// ============================================================================
function PlayersTab({ seasonId, season, players, currentPlayerId }) {
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: '',
    specialty: '',
    basePrice: '',
    photoUrl: '',
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);

  // CSV Import state
  const [csvText, setCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');

  const existingNames = useMemo(() => players.map((p) => p.name), [players]);
  const csvPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    return parsePlayersCsv(csvText, existingNames);
  }, [csvText, existingNames]);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const result = await uploadPlayerPhoto(seasonId, file);
      setForm((f) => ({ ...f, photoUrl: result.url }));
      toast.success(
        result.provider === 'cloudinary'
          ? 'Photo uploaded to Cloudinary!'
          : 'Photo compressed and attached!'
      );
    } catch (err) {
      toast.error(err?.message || 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await upsertPlayer(seasonId, form, editingId, players.length);
      toast.success(editingId ? 'Player updated' : 'Player added');
      setEditingId(null);
      setForm({ name: '', specialty: '', basePrice: '', photoUrl: '' });
    } catch (err) {
      toast.error(err?.message || 'Failed to save player');
    } finally {
      setSaving(false);
    }
  };

  const handleCsvFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCsvText(String(ev.target?.result || ''));
    };
    reader.readAsText(file);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-players.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImport = async () => {
    if (!csvPreview?.players?.length) return;
    setImporting(true);
    try {
      const maxOrder = players.reduce((m, p) => Math.max(m, Number(p.orderIndex || 0)), 0);
      const count = await bulkImportPlayers(seasonId, csvPreview.players, maxOrder + 1);
      toast.success(`Imported ${count} players!`);
      setCsvText('');
    } catch (err) {
      toast.error(err?.message || 'Bulk import failed');
    } finally {
      setImporting(false);
    }
  };

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) || p.specialty?.toLowerCase().includes(q)
    );
  }, [players, playerSearch]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add / Edit Single Player */}
        <form
          onSubmit={handleSavePlayer}
          className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-white">
            {editingId ? 'Edit Player' : 'Add Single Player'}
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Player Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Player full name"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Specialty / Expertise *
              </label>
              <input
                type="text"
                required
                list="specialty-options"
                value={form.specialty}
                onChange={(e) => setForm((f) => ({ ...f, specialty: e.target.value }))}
                placeholder="Select or type specialty"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
              <datalist id="specialty-options">
                {SPECIALTIES.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Base Price (blank = {season.basePrice})
              </label>
              <input
                type="number"
                min={1}
                value={form.basePrice}
                onChange={(e) => setForm((f) => ({ ...f, basePrice: e.target.value }))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 font-mono-num text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Photo URL (or upload below)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={form.photoUrl.startsWith('data:image/') ? '' : form.photoUrl}
                onChange={(e) => setForm((f) => ({ ...f, photoUrl: e.target.value }))}
                placeholder={
                  form.photoUrl.startsWith('data:image/')
                    ? 'Compressed photo attached (paste https:// URL to replace)'
                    : 'https://...'
                }
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
              />
              {form.photoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, photoUrl: '' }))}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-300 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
                <Upload className="h-3.5 w-3.5" />
                {uploadingPhoto ? 'Processing...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  disabled={uploadingPhoto}
                  className="hidden"
                />
              </label>
              {form.photoUrl && (
                <PlayerAvatar name={form.name || 'Preview'} photoUrl={form.photoUrl} size="sm" />
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {editingId ? 'Update Player' : 'Add Player'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm({ name: '', specialty: '', basePrice: '', photoUrl: '' });
                }}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        {/* CSV Bulk Import */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-emerald-400" />
              <h2 className="font-display text-lg font-bold text-white">CSV Bulk Import</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Sample CSV
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-600/20 border border-sky-500/40 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-600/30">
                <Upload className="h-3.5 w-3.5" />
                Choose .csv File
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
              </label>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            Required columns: <code className="text-slate-200">name</code>,{' '}
            <code className="text-slate-200">specialty</code>. Optional:{' '}
            <code className="text-slate-200">base_price</code>,{' '}
            <code className="text-slate-200">photo_url</code>.
          </p>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={SAMPLE_CSV_CONTENT}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
          />

          {csvPreview && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Parsed <strong>{csvPreview.totalRows}</strong> rows:{' '}
                  <strong className="text-emerald-300">{csvPreview.players.length} valid</strong>,{' '}
                  <strong className="text-rose-300">{csvPreview.errors.length} errors</strong>
                </span>
                <button
                  type="button"
                  disabled={!csvPreview.players.length || importing}
                  onClick={handleBulkImport}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {importing
                    ? 'Importing...'
                    : `Import ${csvPreview.players.length} Valid Players`}
                </button>
              </div>

              {csvPreview.errors.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-1">
                  <div className="font-bold text-rose-300">Row Validation Errors:</div>
                  {csvPreview.errors.map((err, i) => (
                    <div key={i}>
                      <span className="font-mono-num font-semibold">Row {err.row}:</span>{' '}
                      {err.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Player Directory List */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-white">
            All Players ({players.length})
          </h2>
          <input
            type="search"
            value={playerSearch}
            onChange={(e) => setPlayerSearch(e.target.value)}
            placeholder="Filter players..."
            className="w-full sm:w-64 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white"
          />
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-800/70">
          {filteredPlayers.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar name={p.name} photoUrl={p.photoUrl} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs text-slate-500">
                      #{p.orderIndex || '—'}
                    </span>
                    <span className="truncate text-sm font-semibold text-white">{p.name}</span>
                    {p.isDemo && <DemoBadge />}
                  </div>
                  <div className="text-xs text-slate-400">
                    {p.specialty} • Base {formatCurrency(p.basePrice || season.basePrice, season)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <PlayerStatusBadge status={p.status} />
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(p.id);
                    setForm({
                      name: p.name || '',
                      specialty: p.specialty || '',
                      basePrice: p.basePrice || '',
                      photoUrl: p.photoUrl || '',
                    });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                  aria-label={`Edit ${p.name}`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={p.status === 'sold' || p.id === currentPlayerId}
                  onClick={async () => {
                    try {
                      await deletePlayer(seasonId, p, currentPlayerId);
                      toast.success(`Deleted ${p.name}`);
                    } catch (err) {
                      toast.error(err?.message || 'Delete failed');
                    }
                  }}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-30"
                  aria-label={`Delete ${p.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. Explicit Audited Corrections Tab
// ============================================================================
function CorrectionsTab({ seasonId, season, players, teams, actor }) {
  const soldPlayers = useMemo(
    () => players.filter((p) => p.status === 'sold'),
    [players]
  );

  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [correctionType, setCorrectionType] = useState('reassign');
  const [newTeamId, setNewTeamId] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const selectedPlayer = soldPlayers.find((p) => p.id === selectedPlayerId) || null;

  useEffect(() => {
    if (selectedPlayer) {
      setNewTeamId(selectedPlayer.soldToTeamId || '');
      setNewPrice(String(selectedPlayer.soldPrice || season.basePrice));
    }
  }, [selectedPlayer?.id, season.basePrice]);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await adminCorrectSoldPlayer({
        seasonId,
        playerId: selectedPlayer.id,
        correctionType,
        newTeamId,
        newPrice: Number(newPrice),
        reason,
        actor,
      });
      toast.success('Correction applied and recorded in History');
      setSelectedPlayerId('');
      setReason('');
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err?.message || 'Correction failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl rounded-2xl border border-amber-500/30 bg-slate-900/85 p-6 space-y-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-6 w-6 shrink-0 text-amber-400" />
        <div>
          <h2 className="font-display text-lg font-bold text-white">
            Explicit Sold-Player Correction
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
            Sold players never return to any auction queue automatically. Only use this tool to
            correct an operator mistake. Every correction updates team purses atomically and writes
            an immutable <code className="text-amber-300">ADMIN_CORRECTION</code> audit entry.
          </p>
        </div>
      </div>

      {soldPlayers.length === 0 ? (
        <p className="text-sm text-slate-400">No sold players to correct yet.</p>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Select Sold Player
            </label>
            <select
              value={selectedPlayerId}
              onChange={(e) => setSelectedPlayerId(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
            >
              <option value="">— Choose a sold player —</option>
              {soldPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.soldToTeamName} — {formatCurrency(p.soldPrice, season)})
                </option>
              ))}
            </select>
          </div>

          {selectedPlayer && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Correction Action
                </label>
                <select
                  value={correctionType}
                  onChange={(e) => setCorrectionType(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                >
                  <option value="reassign">Reassign Team / Adjust Price</option>
                  <option value="revert_unsold">Revert to Unsold Queue</option>
                  <option value="revert_available">Revert to Available Queue</option>
                </select>
              </div>

              {correctionType === 'reassign' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Target Team
                    </label>
                    <select
                      value={newTeamId}
                      onChange={(e) => setNewTeamId(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Adjusted Sale Price
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono-num text-sm text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Audit Reason (Required) *
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Misclicked team during Round 1 bid"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <button
                type="button"
                disabled={!reason.trim()}
                onClick={() => setConfirmOpen(true)}
                className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                Apply Audited Correction
              </button>
            </>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Admin Correction"
        message={`Apply this correction to ${selectedPlayer?.name}? Team spend, squad count, and audit history will be updated atomically.`}
        confirmLabel="Apply Correction"
        loading={submitting}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

// ============================================================================
// 5. Users & Roles Tab
// ============================================================================
function UsersTab({ currentUid }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToAllUsers(
      (list) => {
        setUsers(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, []);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-white">User Access & Roles</h2>
        <p className="mt-1 text-xs text-slate-400">
          Users appear here automatically after signing in or registering. Promote trusted hosts to{' '}
          <strong className="text-emerald-300">Operator</strong> or{' '}
          <strong className="text-amber-300">Admin</strong>.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-400">Loading users...</p>
      ) : users.length === 0 ? (
        <p className="text-sm text-slate-400">No user profiles found.</p>
      ) : (
        <div className="divide-y divide-slate-800/80">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">
                    {u.displayName || 'Unnamed User'}
                  </span>
                  {u.id === currentUid && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      YOU
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400">{u.email}</div>
              </div>

              <div className="flex items-center gap-2">
                <RoleBadge role={u.role} />
                <select
                  value={u.role || 'viewer'}
                  disabled={u.id === currentUid}
                  onChange={async (e) => {
                    try {
                      await updateUserRole(u.id, e.target.value);
                      toast.success(`Updated ${u.displayName || u.email} to ${e.target.value}`);
                    } catch (err) {
                      toast.error(err?.message || 'Role update failed');
                    }
                  }}
                  aria-label={`Role for ${u.email}`}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                >
                  <option value="viewer">Viewer</option>
                  <option value="operator">Operator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. Demo Data Tab
// ============================================================================
function DemoTab({ seasonId, season, counts, teamsCount }) {
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);

  return (
    <div className="max-w-2xl rounded-2xl border border-purple-500/30 bg-slate-900/80 p-6 space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg font-bold text-white">
            Synthetic Demo Dataset Generator
          </h2>
          <DemoBadge />
        </div>
        <p className="mt-2 text-xs text-slate-300 leading-relaxed">
          Generate clearly labeled synthetic test records (<code className="text-purple-300">Demo Strikers</code>,{' '}
          <code className="text-purple-300">Demo Player 001</code>…) to rehearse the auction workflow
          quickly—either a <strong>1 Team + 10 Players</strong> quick test or the full{' '}
          <strong>10 Teams + 100 Players</strong> simulation. Demo records can be wiped in one
          click.
        </p>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs text-slate-300 flex flex-wrap gap-4">
        <span>
          Current Teams: <strong className="font-mono-num text-white">{teamsCount}</strong>
        </span>
        <span>
          Total Players: <strong className="font-mono-num text-white">{counts.total}</strong>
        </span>
        <span>
          Demo Players: <strong className="font-mono-num text-purple-300">{counts.demoCount}</strong>
        </span>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            setConfirmAction({
              type: 'seed_small',
              teamCount: 1,
              playerCount: 10,
              title: 'Generate 1 Demo Team & 10 Players',
              message:
                'Add 1 synthetic demo team and 10 synthetic demo players (tagged DEMO) for a quick auction test?',
              confirmLabel: 'Generate 1 Team & 10 Players',
              variant: 'primary',
            })
          }
          className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          Generate 1 Team & 10 Players
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            setConfirmAction({
              type: 'seed_full',
              teamCount: 10,
              playerCount: 100,
              title: 'Load 10 Demo Teams & 100 Players',
              message:
                'Add 10 synthetic demo teams and 100 synthetic demo players (tagged DEMO) to test the full auction?',
              confirmLabel: 'Load 10 Teams & 100 Players',
              variant: 'primary',
            })
          }
          className="rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-500 disabled:opacity-50"
        >
          Load 10 Teams & 100 Players
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() =>
            setConfirmAction({
              type: 'wipe',
              title: 'Remove All Demo Data',
              message:
                'Delete all records tagged as Demo (demo teams, demo players, and demo events) and reset the live auction block to Idle?',
              confirmLabel: 'Remove Demo Data',
              variant: 'danger',
            })
          }
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-5 py-2.5 text-sm font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
        >
          Remove All Demo Data
        </button>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        variant={confirmAction?.variant}
        confirmLabel={confirmAction?.confirmLabel}
        loading={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            if (confirmAction.type === 'seed_small' || confirmAction.type === 'seed_full') {
              await seedDemoSeasonData(seasonId, season.basePrice, {
                teamCount: confirmAction.teamCount,
                playerCount: confirmAction.playerCount,
                existingTeamsCount: teamsCount,
                existingPlayersCount: counts.total,
              });
              toast.success(
                `Loaded ${confirmAction.teamCount} demo team${confirmAction.teamCount > 1 ? 's' : ''} and ${confirmAction.playerCount} demo players!`
              );
            } else {
              const deleted = await removeAllDemoData(seasonId);
              toast.success(`Removed ${deleted} demo records`);
            }
            setConfirmAction(null);
          } catch (err) {
            toast.error(err?.message || 'Demo operation failed');
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
