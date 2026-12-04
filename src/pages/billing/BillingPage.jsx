import { useEffect, useMemo, useState } from 'react';
import { CreditCard, Plus, Download, RotateCcw } from 'lucide-react';
import {
  addInstallmentPayment,
  createPaymentEntry,
  getPayments,
  recordAuthorizedRefund,
} from '../../services/paymentService.js';
import { getPatients } from '../../services/patientService.js';
import { getAppointments } from '../../services/appointmentService.js';
import { extractUserErrorMessage } from '../../firebase/firestore.js';
import { formatCurrency, formatDisplayDate, roundCurrency, todayISODate } from '../../utils/formatters.js';
import { exportPaymentReceiptPDF } from '../../utils/pdfGenerator.js';
import { isAdminRole, ROLES } from '../../firebase/collections.js';
import { useToast } from '../../context/ToastContext.jsx';
import DataTable from '../../components/common/DataTable.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusText from '../../components/common/StatusText.jsx';

const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Other'];

export default function BillingPage({ userProfile, departmentSettings, onOpenPatient }) {
  const { addToast } = useToast();
  const [payments, setPayments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewFilter, setViewFilter] = useState('all'); // 'all' | 'today' | 'outstanding'

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [installmentTarget, setInstallmentTarget] = useState(null);
  const [refundTarget, setRefundTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    appointmentId: '',
    consultationFee: String(departmentSettings?.defaultConsultationFee ?? 800),
    totalAmount: String(departmentSettings?.defaultConsultationFee ?? 800),
    amountPaid: String(departmentSettings?.defaultConsultationFee ?? 800),
    paymentDate: todayISODate(),
    paymentMethod: 'Cash',
    transactionReference: '',
    remarks: '',
  });

  const [installmentForm, setInstallmentForm] = useState({
    amount: '',
    paymentMethod: 'Cash',
    transactionReference: '',
    remarks: '',
  });

  const [refundReason, setRefundReason] = useState('');

  const canEnter =
    isAdminRole(userProfile?.role) ||
    userProfile?.role === ROLES.RECEPTIONIST ||
    userProfile?.role === ROLES.BILLING_STAFF;

  const isAdmin = isAdminRole(userProfile?.role);

  const loadData = async () => {
    setLoading(true);
    try {
      const [payList, pList, aList] = await Promise.all([
        getPayments(),
        getPatients(),
        getAppointments().catch(() => []),
      ]);
      setPayments(payList);
      setPatients(pList);
      setAppointments(aList);
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const computedBalance = useMemo(() => {
    const total = roundCurrency(form.totalAmount);
    const paid = roundCurrency(form.amountPaid);
    return roundCurrency(Math.max(0, total - paid));
  }, [form.totalAmount, form.amountPaid]);

  const summary = useMemo(() => {
    const today = todayISODate();
    const monthPrefix = today.slice(0, 7);
    const valid = payments.filter((p) => p.paymentStatus !== 'Refunded');
    return {
      todayCollection: valid
        .filter((p) => p.paymentDate === today)
        .reduce((acc, p) => acc + Number(p.amountPaid || 0), 0),
      monthlyCollection: valid
        .filter((p) => (p.paymentDate || '').startsWith(monthPrefix))
        .reduce((acc, p) => acc + Number(p.amountPaid || 0), 0),
      outstandingBalance: valid.reduce((acc, p) => acc + Number(p.balance || 0), 0),
    };
  }, [payments]);

  const filteredRows = useMemo(() => {
    const today = todayISODate();
    if (viewFilter === 'today') return payments.filter((p) => p.paymentDate === today);
    if (viewFilter === 'outstanding') {
      return payments.filter((p) => p.paymentStatus !== 'Refunded' && Number(p.balance || 0) > 0);
    }
    return payments;
  }, [payments, viewFilter]);

  const handleCreatePayment = async (e) => {
    e.preventDefault();
    const total = roundCurrency(form.totalAmount);
    const paid = roundCurrency(form.amountPaid);
    if (!form.patientId) {
      addToast('Please select a patient.', 'error');
      return;
    }
    if (total < 0 || paid < 0) {
      addToast('Amounts cannot be negative.', 'error');
      return;
    }
    if (paid > total) {
      addToast('Amount paid cannot exceed total fee amount.', 'error');
      return;
    }

    const pObj = patients.find((p) => p.patientId === form.patientId);
    setSaving(true);
    try {
      await createPaymentEntry(
        {
          ...form,
          patientName: pObj?.fullName || form.patientId,
          consultationFee: roundCurrency(form.consultationFee),
          totalAmount: total,
          amountPaid: paid,
        },
        userProfile
      );
      addToast('Manual payment recorded and receipt generated.');
      setNewModalOpen(false);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddInstallment = async (e) => {
    e.preventDefault();
    if (!installmentTarget) return;
    setSaving(true);
    try {
      await addInstallmentPayment(
        installmentTarget,
        installmentForm.amount,
        installmentForm.paymentMethod,
        installmentForm.transactionReference,
        installmentForm.remarks,
        userProfile
      );
      addToast('Additional payment recorded.');
      setInstallmentTarget(null);
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRefund = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    setSaving(true);
    try {
      await recordAuthorizedRefund(refundTarget, refundReason, userProfile);
      addToast(`Refund recorded for ${refundTarget.receiptNumber}.`);
      setRefundTarget(null);
      setRefundReason('');
      await loadData();
    } catch (err) {
      addToast(extractUserErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'receiptNumber', label: 'Receipt', mono: true },
    {
      key: 'patientName',
      label: 'Patient',
      render: (row) => (
        <button type="button" onClick={() => onOpenPatient(row.patientId)} className="text-left hover:text-teal-700">
          <span className="font-medium text-slate-900 block">{row.patientName}</span>
          <span className="font-mono text-xs text-slate-500">{row.patientId}</span>
        </button>
      ),
    },
    {
      key: 'paymentDate',
      label: 'Date',
      render: (row) => formatDisplayDate(row.paymentDate),
    },
    { key: 'paymentMethod', label: 'Method' },
    {
      key: 'totalAmount',
      label: 'Total Fee',
      align: 'right',
      render: (row) => <span className="font-mono text-xs">{formatCurrency(row.totalAmount)}</span>,
    },
    {
      key: 'amountPaid',
      label: 'Paid',
      align: 'right',
      render: (row) => <span className="font-mono text-xs text-emerald-700">{formatCurrency(row.amountPaid)}</span>,
    },
    {
      key: 'balance',
      label: 'Balance',
      align: 'right',
      render: (row) => (
        <span className={`font-mono text-xs ${row.balance > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'}`}>
          {formatCurrency(row.balance)}
        </span>
      ),
    },
    {
      key: 'paymentStatus',
      label: 'Status',
      render: (row) => <StatusText status={row.paymentStatus} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      render: (row) => (
        <div className="flex items-center gap-1.5">
          {canEnter && row.balance > 0 && row.paymentStatus !== 'Refunded' && (
            <button
              type="button"
              onClick={() => {
                setInstallmentTarget(row);
                setInstallmentForm({
                  amount: String(row.balance),
                  paymentMethod: row.paymentMethod || 'Cash',
                  transactionReference: '',
                  remarks: '',
                });
              }}
              className="px-2 py-1 text-xs font-medium bg-teal-50 text-teal-800 hover:bg-teal-100 rounded"
            >
              Pay Due
            </button>
          )}
          <button
            type="button"
            onClick={() => exportPaymentReceiptPDF(row, userProfile, departmentSettings)}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium border border-slate-200 hover:bg-slate-50 rounded"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Receipt</span>
          </button>
          {isAdmin && row.paymentStatus !== 'Refunded' && (
            <button
              type="button"
              onClick={() => setRefundTarget(row)}
              className="p-1 text-slate-400 hover:text-red-600"
              title="Record authorized refund"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Manual Billing & Payment Ledger</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Hospital counter payment entry, automatic balance tracking, outstanding dues, and official PDF receipts.
          </p>
        </div>

        {canEnter && (
          <button
            type="button"
            onClick={() => {
              const fee = String(departmentSettings?.defaultConsultationFee ?? 800);
              setForm({
                patientId: patients[0]?.patientId || '',
                appointmentId: '',
                consultationFee: fee,
                totalAmount: fee,
                amountPaid: fee,
                paymentDate: todayISODate(),
                paymentMethod: 'Cash',
                transactionReference: '',
                remarks: '',
              });
              setNewModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Record Manual Payment</span>
          </button>
        )}
      </div>

      {/* Collection Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Today's Collections</p>
          <p className="text-xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(summary.todayCollection)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Current Month Collections</p>
          <p className="text-xl font-display font-bold text-slate-900 mt-1 tabular-nums">
            {formatCurrency(summary.monthlyCollection)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Outstanding Balances</p>
          <p className="text-xl font-display font-bold text-amber-700 mt-1 tabular-nums">
            {formatCurrency(summary.outstandingBalance)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { key: 'all', label: 'All Transactions' },
          { key: 'today', label: 'Daily Collection' },
          { key: 'outstanding', label: 'Outstanding Balances' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setViewFilter(tab.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewFilter === tab.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <DataTable
        columns={columns}
        rows={filteredRows}
        loading={loading}
        searchPlaceholder="Search receipt number, patient, method, or reference..."
        searchKeys={['receiptNumber', 'patientId', 'patientName', 'paymentMethod', 'transactionReference']}
        filterKey="paymentStatus"
        filterOptions={[
          { value: 'Paid', label: 'Paid' },
          { value: 'Partially Paid', label: 'Partially Paid' },
          { value: 'Unpaid', label: 'Unpaid' },
          { value: 'Refunded', label: 'Refunded' },
        ]}
        emptyTitle="No payment entries found"
        emptyDescription="Record manual counter payments to generate official PDF receipts."
      />

      {/* New Manual Payment Modal */}
      <Modal
        isOpen={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="Manual Payment Entry"
        subtitle="Balance is calculated automatically as Total Fee minus Amount Paid."
      >
        <form onSubmit={handleCreatePayment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.patientId} value={p.patientId}>
                    {p.fullName} ({p.patientId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Linked Appointment (Optional)</label>
              <select
                value={form.appointmentId}
                onChange={(e) => setForm({ ...form, appointmentId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">None</option>
                {appointments
                  .filter((a) => !form.patientId || a.patientId === form.patientId)
                  .map((a) => (
                    <option key={a.appointmentId} value={a.appointmentId}>
                      {a.appointmentId} · {formatDisplayDate(a.appointmentDate)}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Total Fee (INR) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.totalAmount}
                onChange={(e) => setForm({ ...form, totalAmount: e.target.value, consultationFee: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount Paid (INR) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.amountPaid}
                onChange={(e) => setForm({ ...form, amountPaid: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Calculated Balance</label>
              <div className="px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800">
                {formatCurrency(computedBalance)}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method *</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date *</label>
              <input
                type="date"
                required
                value={form.paymentDate}
                onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Transaction Reference</label>
              <input
                type="text"
                value={form.transactionReference}
                onChange={(e) => setForm({ ...form, transactionReference: e.target.value })}
                placeholder="UPI ID / Card slip / Bank ref"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setNewModalOpen(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg"
            >
              <CreditCard className="w-4 h-4" />
              <span>{saving ? 'Recording...' : 'Record Payment'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Installment Payment Modal */}
      <Modal
        isOpen={Boolean(installmentTarget)}
        onClose={() => setInstallmentTarget(null)}
        title={`Collect Balance: ${installmentTarget?.receiptNumber || ''}`}
        subtitle={`Outstanding Balance: ${formatCurrency(installmentTarget?.balance || 0)}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddInstallment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Additional Amount (INR)</label>
            <input
              type="number"
              min="0.01"
              max={installmentTarget?.balance || 0}
              step="0.01"
              required
              value={installmentForm.amount}
              onChange={(e) => setInstallmentForm({ ...installmentForm, amount: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
            <select
              value={installmentForm.paymentMethod}
              onChange={(e) => setInstallmentForm({ ...installmentForm, paymentMethod: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
            <input
              type="text"
              value={installmentForm.transactionReference}
              onChange={(e) => setInstallmentForm({ ...installmentForm, transactionReference: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInstallmentTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-teal-700 text-white text-sm font-medium rounded-lg">
              {saving ? 'Saving...' : 'Apply Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Authorized Refund Modal */}
      <Modal
        isOpen={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Authorize Refund: ${refundTarget?.receiptNumber || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleRefund} className="space-y-4">
          <p className="text-xs text-slate-600">
            Recording a refund marks receipt <strong className="font-mono">{refundTarget?.receiptNumber}</strong> ({formatCurrency(refundTarget?.amountPaid || 0)}) as Refunded in the audit ledger.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Refund Reason *</label>
            <textarea
              rows={3}
              required
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Cancelled session / billing adjustment reason..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRefundTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg">
              {saving ? 'Processing...' : 'Authorize Refund'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
