export function PlayerStatusBadge({ status }) {
  if (status === 'sold') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 border border-emerald-500/30">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        Sold
      </span>
    );
  }
  if (status === 'unsold') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300 border border-rose-500/30">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
        Unsold
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-300 border border-sky-500/30">
      <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
      Available
    </span>
  );
}

export function RoleBadge({ role }) {
  if (role === 'admin') {
    return (
      <span className="inline-flex items-center rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-300 border border-amber-500/30">
        Admin
      </span>
    );
  }
  if (role === 'operator') {
    return (
      <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-emerald-300 border border-emerald-500/30">
        Operator
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-slate-700/60 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-slate-300 border border-slate-600/60">
      Viewer
    </span>
  );
}

export function DemoBadge() {
  return (
    <span
      className="inline-flex items-center rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-300 border border-purple-500/30"
      title="Synthetic demo record"
    >
      Demo
    </span>
  );
}
