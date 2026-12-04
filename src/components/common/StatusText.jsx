import { CheckCircle2, Clock, AlertCircle, XCircle, MinusCircle } from 'lucide-react';

export default function StatusText({ status }) {
  const s = String(status || 'Unknown');

  if (['Active', 'Completed', 'Paid', 'Confirmed', 'Consented', 'Finalized', 'Submitted'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  if (['Scheduled', 'Checked In', 'In Progress', 'Partially Paid', 'Pending', 'Waiting', 'Under Review', 'With Therapist', 'Rescheduled'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  if (['Cancelled', 'No Show', 'Unpaid', 'Missed', 'Withdrawn', 'Discontinued', 'Inactive'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  if (['Refunded', 'Archived', 'Draft', 'Not Started', 'On Leave', 'Paused', 'Left'].includes(s)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <MinusCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{s}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{s}</span>
    </span>
  );
}
