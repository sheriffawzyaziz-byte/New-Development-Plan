import React, { useState } from 'react';
import {
  UserCheck,
  UserX,
  Clock,
  Plus,
  Shield,
  Phone,
  DollarSign,
  CheckCircle2,
  Lock,
  X,
  Users,
} from 'lucide-react';
import type { Locale, StaffMember, StaffAttendanceRecord } from '../types/tallybox';
import { t } from '../lib/i18n';

interface StaffViewProps {
  locale: Locale;
  activeBranchId: string;
  staffMembers: StaffMember[];
  attendanceRecords: StaffAttendanceRecord[];
  onClockIn: (staffId: string, pin: string) => boolean;
  onClockOut: (staffId: string, pin: string) => boolean;
  onAddStaffMember: (payload: {
    name: string;
    nameAr: string;
    role: StaffMember['role'];
    roleAr: string;
    pin: string;
    phone: string;
    hourlyRate: number;
    branchId: string;
  }) => void;
}

export const StaffView: React.FC<StaffViewProps> = ({
  locale,
  activeBranchId,
  staffMembers,
  attendanceRecords,
  onClockIn,
  onClockOut,
  onAddStaffMember,
}) => {
  const isAr = locale === 'ar';
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [modalAction, setModalAction] = useState<'clock_in' | 'clock_out' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);

  // New staff form state
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newRole, setNewRole] = useState<StaffMember['role']>('Cashier');
  const [newRoleAr, setNewRoleAr] = useState('كاشير');
  const [newPin, setNewPin] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newHourlyRate, setNewHourlyRate] = useState('75');

  const branchStaff = staffMembers.filter((s) => s.branchId === activeBranchId);
  const clockedInCount = branchStaff.filter((s) => s.status === 'clocked_in').length;

  const branchAttendance = attendanceRecords.filter((a) => a.branchId === activeBranchId);
  const totalHoursWorked = branchAttendance.reduce((sum, a) => sum + (a.totalHours ?? 0), 0);
  const estimatedPayroll = branchAttendance.reduce((sum, a) => {
    const st = staffMembers.find((s) => s.id === a.staffId);
    const rate = st?.hourlyRate ?? 70;
    return sum + (a.totalHours ?? 0) * rate;
  }, 0);

  const handleOpenClockModal = (staff: StaffMember, action: 'clock_in' | 'clock_out') => {
    setSelectedStaff(staff);
    setModalAction(action);
    setPinInput('');
    setPinError('');
  };

  const handleSubmitClock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !modalAction) return;

    let success = false;
    if (modalAction === 'clock_in') {
      success = onClockIn(selectedStaff.id, pinInput);
    } else {
      success = onClockOut(selectedStaff.id, pinInput);
    }

    if (!success) {
      setPinError(
        isAr ? 'رمز PIN غير صحيح لهذا الموظف.' : 'Incorrect PIN code for this staff member.'
      );
      return;
    }

    setSelectedStaff(null);
    setModalAction(null);
    setPinInput('');
    setPinError('');
  };

  const handleCreateStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPin.trim()) return;
    onAddStaffMember({
      name: newName.trim(),
      nameAr: newNameAr.trim() || newName.trim(),
      role: newRole,
      roleAr: newRoleAr.trim() || newRole,
      pin: newPin.trim(),
      phone: newPhone.trim() || '01000000000',
      hourlyRate: parseFloat(newHourlyRate) || 70,
      branchId: activeBranchId,
    });
    setAddModalOpen(false);
    setNewName('');
    setNewNameAr('');
    setNewPin('');
    setNewPhone('');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--tb-s1)] border border-[var(--tb-ln)] rounded-2xl p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs uppercase tracking-wider mb-1">
            <UserCheck className="h-4 w-4" />
            <span>{isAr ? 'إدارة الموظفين والورديات' : 'Staff Clock-In & Shifts'}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--tb-tx)]">
            {isAr ? 'حضور وفريق العمل' : 'Team Roster & Attendance'}
          </h1>
          <p className="text-sm text-[var(--tb-mu)] mt-1">
            {isAr
              ? 'متابعة الحضور والانصراف بالرقم السري (PIN)، ساعات العمل، وحساب الأجور التقديرية.'
              : 'PIN-verified clock-in/out, active shift rosters, and labor hour reporting.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>{t(locale, 'addStaffMember')}</span>
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--tb-s1)] border border-[var(--tb-ln)] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[var(--tb-mu)] text-xs font-semibold mb-1">
            <span>{isAr ? 'الموظفون المتواجدون الآن' : 'Clocked-In Staff'}</span>
            <Users className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[var(--tb-tx)]">
            {clockedInCount} <span className="text-xs text-[var(--tb-mu)] font-normal">/ {branchStaff.length}</span>
          </div>
        </div>

        <div className="bg-[var(--tb-s1)] border border-[var(--tb-ln)] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[var(--tb-mu)] text-xs font-semibold mb-1">
            <span>{t(locale, 'totalLaborHours')}</span>
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[var(--tb-tx)]">
            {totalHoursWorked.toFixed(1)} <span className="text-xs text-[var(--tb-mu)] font-normal">hrs</span>
          </div>
        </div>

        <div className="bg-[var(--tb-s1)] border border-[var(--tb-ln)] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-[var(--tb-mu)] text-xs font-semibold mb-1">
            <span>{t(locale, 'estimatedPayroll')}</span>
            <DollarSign className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono-num tabular-nums text-[var(--tb-tx)]">
            {estimatedPayroll.toLocaleString()} <span className="text-xs text-[var(--tb-mu)] font-normal">EGP</span>
          </div>
        </div>
      </div>

      {/* Staff Roster Grid */}
      <div className="bg-[var(--tb-s1)] border border-[var(--tb-ln)] rounded-2xl p-5 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-[var(--tb-tx)]">
          {t(locale, 'staffRoster')}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {branchStaff.map((staff) => {
            const isClockedIn = staff.status === 'clocked_in';
            return (
              <div
                key={staff.id}
                className="border border-[var(--tb-ln)] rounded-2xl p-4 bg-[var(--tb-bg)] flex flex-col justify-between gap-4 shadow-xs hover:border-emerald-500/50 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="font-bold text-sm text-[var(--tb-tx)]">
                        {isAr ? staff.nameAr : staff.name}
                      </div>
                      <div className="text-xs text-[var(--tb-mu)]">
                        {isAr ? staff.roleAr : staff.role}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        isClockedIn
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${isClockedIn ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-400'}`} />
                      {isClockedIn ? t(locale, 'clockedIn') : t(locale, 'clockedOut')}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-[var(--tb-mu)] pt-2 border-t border-[var(--tb-ln)]">
                    <div className="flex items-center justify-between">
                      <span>{t(locale, 'hourlyWage')}:</span>
                      <span className="font-mono-num font-semibold text-[var(--tb-tx)]">
                        {staff.hourlyRate} EGP/hr
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>{isAr ? 'الهاتف:' : 'Phone:'}</span>
                      <span className="font-mono-num">{staff.phone}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>PIN:</span>
                      <span className="font-mono-num font-bold tracking-wider">••••</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  {isClockedIn ? (
                    <button
                      type="button"
                      onClick={() => handleOpenClockModal(staff, 'clock_out')}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 dark:text-rose-400 text-xs font-bold transition-colors"
                    >
                      <UserX className="h-4 w-4" />
                      <span>{t(locale, 'clockOut')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenClockModal(staff, 'clock_in')}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-xs"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>{t(locale, 'clockIn')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Attendance Logs Table */}
      <div className="bg-[var(--tb-s1)] border border-[var(--tb-ln)] rounded-2xl p-5 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-[var(--tb-tx)]">
          {t(locale, 'attendanceHistory')}
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--tb-ln)] text-[var(--tb-mu)]">
                <th className="py-2.5 px-3 text-start">{isAr ? 'الموظف' : 'Staff Member'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'وقت الحضور' : 'Clock In'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'وقت الانصراف' : 'Clock Out'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'ساعات العمل' : 'Hours'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'ملاحظات' : 'Notes'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tb-ln)]">
              {branchAttendance.map((rec) => (
                <tr key={rec.id} className="hover:bg-[var(--tb-s2)] transition-colors">
                  <td className="py-3 px-3 font-semibold text-[var(--tb-tx)]">{rec.staffName}</td>
                  <td className="py-3 px-3 font-mono-num">{rec.clockInTime.replace('T', ' ')}</td>
                  <td className="py-3 px-3 font-mono-num">{rec.clockOutTime ? rec.clockOutTime.replace('T', ' ') : '—'}</td>
                  <td className="py-3 px-3 font-mono-num font-semibold">
                    {rec.totalHours ? `${rec.totalHours.toFixed(1)} hrs` : 'Active'}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md font-semibold text-[11px] ${
                        rec.status === 'clocked_in'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {rec.status === 'clocked_in' ? t(locale, 'clockedIn') : t(locale, 'clockedOut')}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[var(--tb-mu)]">{rec.notes ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PIN Verification Modal for Clock In/Out */}
      {selectedStaff && modalAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--tb-s1)] border border-[var(--tb-ln)] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-bold">
                  {modalAction === 'clock_in' ? t(locale, 'clockIn') : t(locale, 'clockOut')} — {isAr ? selectedStaff.nameAr : selectedStaff.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedStaff(null);
                  setModalAction(null);
                }}
                className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--tb-mu)]">
              {t(locale, 'enterPinToClock')} (Hint: PIN is <span className="font-mono-num font-bold text-[var(--tb-tx)]">{selectedStaff.pin}</span>)
            </p>

            <form onSubmit={handleSubmitClock} className="space-y-4">
              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full font-mono-num text-center text-xl tracking-widest px-3 py-3 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                />
                {pinError && <p className="mt-1.5 text-xs text-rose-500">{pinError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStaff(null);
                    setModalAction(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-[var(--tb-ln)] text-xs font-medium hover:bg-[var(--tb-s2)]"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  {isAr ? 'تأكيد' : 'Verify & Proceed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Staff Member Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[var(--tb-s1)] border border-[var(--tb-ln)] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--tb-tx)]">
                {t(locale, 'addStaffMember')}
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="h-8 w-8 flex items-center justify-center rounded-lg text-[var(--tb-mu)] hover:bg-[var(--tb-s2)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Omar Tarek"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'الاسم (عربي)' : 'Name (Arabic)'}
                  </label>
                  <input
                    type="text"
                    value={newNameAr}
                    onChange={(e) => setNewNameAr(e.target.value)}
                    placeholder="مثال: عمر طارق"
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'الدور الوظيفي' : 'Role'}
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => {
                      const r = e.target.value as StaffMember['role'];
                      setNewRole(r);
                      setNewRoleAr(
                        r === 'Shift Supervisor'
                          ? 'مشرف وردية'
                          : r === 'Branch Manager'
                          ? 'مدير الفرع'
                          : r === 'Kitchen Chef'
                          ? 'شيف عمومي'
                          : r === 'Waiter'
                          ? 'ويتر صالة'
                          : 'كاشير'
                      );
                    }}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                  >
                    <option value="Cashier">Cashier</option>
                    <option value="Shift Supervisor">Shift Supervisor</option>
                    <option value="Branch Manager">Branch Manager</option>
                    <option value="Kitchen Chef">Kitchen Chef</option>
                    <option value="Waiter">Waiter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'رمز PIN (4 أرقام)' : 'PIN Code (4 digits)'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="4411"
                    className="w-full font-mono-num text-xs px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'رقم الهاتف' : 'Phone'}
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="01012345678"
                    className="w-full font-mono-num text-xs px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--tb-mu)] mb-1">
                    {isAr ? 'الأجر بالساعة (EGP)' : 'Hourly Rate (EGP)'}
                  </label>
                  <input
                    type="number"
                    value={newHourlyRate}
                    onChange={(e) => setNewHourlyRate(e.target.value)}
                    className="w-full font-mono-num text-xs px-3 py-2 rounded-xl border border-[var(--tb-ln)] bg-[var(--tb-bg)] text-[var(--tb-tx)]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--tb-ln)] text-xs font-medium hover:bg-[var(--tb-s2)]"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  {isAr ? 'حفظ الموظف' : 'Save Staff Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
