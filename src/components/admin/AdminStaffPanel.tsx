import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { WarehouseId, WarehouseStaffRecord } from '../../types/store';

interface AdminStaffPanelProps {
  staff: WarehouseStaffRecord[];
  onCreateStaff: (input: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    assignedLocations: WarehouseId[];
    active: boolean;
  }) => Promise<WarehouseStaffRecord>;
  onUpdateStaff: (
    staffId: string,
    patch: {
      fullName?: string;
      phone?: string;
      assignedLocations?: WarehouseId[];
      active?: boolean;
      newPassword?: string;
    }
  ) => Promise<{ staff: WarehouseStaffRecord; revokedSessions: number }>;
  onDeleteStaff: (staffId: string) => Promise<void>;
}

const HUB_OPTIONS: { id: WarehouseId; label: string }[] = [
  { id: 'noida', label: 'Noida / Dadri (UP — 203207)' },
  { id: 'bangalore', label: 'Bangalore / Malur (KA — 563130)' },
];

export function AdminStaffPanel({
  staff,
  onCreateStaff,
  onUpdateStaff,
  onDeleteStaff,
}: AdminStaffPanelProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [locations, setLocations] = useState<WarehouseId[]>(['noida']);
  const [active, setActive] = useState(true);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLocations, setEditLocations] = useState<WarehouseId[]>([]);
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const toggleLocation = (
    list: WarehouseId[],
    hub: WarehouseId
  ): WarehouseId[] => {
    if (list.includes(hub)) {
      return list.length > 1 ? list.filter((h) => h !== hub) : list;
    }
    return [...list, hub];
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (locations.length === 0) {
      setError('Assign at least one warehouse location.');
      return;
    }
    setCreating(true);
    try {
      const created = await onCreateStaff({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        assignedLocations: locations,
        active,
      });
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setLocations(['noida']);
      setActive(true);
      setNotice(
        `Created staff account for ${created.name}. They can sign in via the #admin portal and access only assigned hub stock.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create staff account.'
      );
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (member: WarehouseStaffRecord) => {
    setEditingId(member.id);
    setEditLocations(member.assignedLocations);
    setEditActive(member.active);
    setEditPassword('');
    setError(null);
    setNotice(null);
  };

  const handleSaveEdit = async (member: WarehouseStaffRecord) => {
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      const res = await onUpdateStaff(member.id, {
        assignedLocations: editLocations,
        active: editActive,
        ...(editPassword.trim().length > 0
          ? { newPassword: editPassword.trim() }
          : {}),
      });
      setEditingId(null);
      setEditPassword('');
      setNotice(
        `Updated ${res.staff.name}. ${
          res.revokedSessions > 0
            ? `${res.revokedSessions} active session(s) were signed out immediately.`
            : 'No active sessions needed sign-out.'
        }`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update staff account.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickToggle = async (member: WarehouseStaffRecord) => {
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      const res = await onUpdateStaff(member.id, { active: !member.active });
      setNotice(
        `${res.staff.name} is now ${res.staff.active ? 'active' : 'disabled'}.${
          res.revokedSessions > 0
            ? ` ${res.revokedSessions} active session(s) signed out.`
            : ''
        }`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update staff status.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (member: WarehouseStaffRecord) => {
    setBusyId(member.id);
    setError(null);
    setNotice(null);
    try {
      await onDeleteStaff(member.id);
      setNotice(`Removed staff account ${member.email}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to remove staff account.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111315] flex items-center gap-2">
          <Users className="w-5 h-5 text-[#0F5132]" />
          <span>Warehouse Staff Access</span>
        </h1>
        <p className="text-xs text-[#525860] mt-1">
          Assign staff accounts to Noida / Dadri or Bangalore / Malur. Every stock view and adjustment is restricted server-side to the assigned location(s).
        </p>
      </div>

      <div className="px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          Changing a staff member&rsquo;s assigned locations, disabling their account, or resetting their password immediately signs them out everywhere. Passwords are stored securely hashed and are never shown back.
        </p>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create Staff Form */}
      <form
        onSubmit={handleCreate}
        className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4 text-xs"
      >
        <h2 className="font-display text-sm font-bold text-[#111315] flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#0F5132]" />
          <span>Add Warehouse Staff Account</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block font-medium text-[#374151] mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Dadri Hub Manager"
              className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-[#374151] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@example.com"
              className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
            />
          </div>
          <div>
            <label className="block font-medium text-[#374151] mb-1">
              Phone (10 digits)
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#374151] mb-1">
              Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Set staff password"
              className="w-full px-3 py-2 border border-[#D1D5DB] rounded-lg"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-[#111315]">
              Assigned Hub(s):
            </span>
            {HUB_OPTIONS.map((opt) => (
              <label
                key={opt.id}
                className="inline-flex items-center gap-2 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={locations.includes(opt.id)}
                  onChange={() =>
                    setLocations((prev) => toggleLocation(prev, opt.id))
                  }
                  className="rounded border-[#D1D5DB]"
                />
                <span>{opt.label}</span>
              </label>
            ))}
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#0F5132] font-medium">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="rounded border-[#D1D5DB]"
              />
              <span>Active immediately</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{creating ? 'Creating...' : 'Create Staff Account'}</span>
          </button>
        </div>
      </form>

      {/* Staff List */}
      <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] bg-[#FAFAFA]">
          <h2 className="font-display text-sm font-bold text-[#111315]">
            Assigned Staff Accounts ({staff.length})
          </h2>
        </div>

        {staff.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6B7280]">
            No warehouse staff accounts created yet.
          </div>
        ) : (
          <div className="divide-y divide-[#F0F1F3]">
            {staff.map((member) => {
              const isEditing = editingId === member.id;
              const isBusy = busyId === member.id;
              return (
                <div key={member.id} className="p-5 space-y-3 text-xs">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[#111315] text-sm">
                          {member.name}
                        </p>
                        {member.isDemoStaff && (
                          <span className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[10px] font-semibold text-[#4B5563]">
                            Demo Staff
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            member.active
                              ? 'bg-[#ECFDF5] text-[#0F5132]'
                              : 'bg-[#FEF2F2] text-[#991B1B]'
                          }`}
                        >
                          {member.active ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <p className="text-[#525860] font-mono text-[11px]">
                        {member.email} · {member.phone}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {member.assignedLocations.map((hub) => (
                          <span
                            key={hub}
                            className="px-2 py-0.5 rounded bg-[#E0F2FE] text-[#075985] text-[10px] font-semibold"
                          >
                            {hub === 'noida'
                              ? 'Noida / Dadri (203207)'
                              : 'Bangalore / Malur (563130)'}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          isEditing ? setEditingId(null) : startEdit(member)
                        }
                        className="px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] font-semibold cursor-pointer"
                      >
                        {isEditing ? 'Cancel' : 'Edit Access / Password'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickToggle(member)}
                        className="px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] font-semibold cursor-pointer"
                      >
                        {member.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(member)}
                        aria-label={`Delete ${member.email}`}
                        className="p-1.5 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E5E7EB] space-y-3">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="font-semibold text-[#111315]">
                          Assigned Hub(s):
                        </span>
                        {HUB_OPTIONS.map((opt) => (
                          <label
                            key={opt.id}
                            className="inline-flex items-center gap-2 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={editLocations.includes(opt.id)}
                              onChange={() =>
                                setEditLocations((prev) =>
                                  toggleLocation(prev, opt.id)
                                )
                              }
                              className="rounded border-[#D1D5DB]"
                            />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                        <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                          <input
                            type="checkbox"
                            checked={editActive}
                            onChange={(e) => setEditActive(e.target.checked)}
                            className="rounded border-[#D1D5DB]"
                          />
                          <span>Account Active</span>
                        </label>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <div className="flex-1 max-w-xs">
                          <label className="block font-medium text-[#374151] mb-1 flex items-center gap-1">
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Password (optional, min 8 chars)</span>
                          </label>
                          <input
                            type="password"
                            minLength={8}
                            value={editPassword}
                            onChange={(e) => setEditPassword(e.target.value)}
                            placeholder="Leave blank to keep existing"
                            className="w-full px-3 py-1.5 bg-white border border-[#D1D5DB] rounded-lg"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveEdit(member)}
                          className="px-4 py-1.5 rounded-lg bg-[#111315] hover:bg-[#272B30] text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? 'Saving...' : 'Save & Revoke Old Sessions'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
