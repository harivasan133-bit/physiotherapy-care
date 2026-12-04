import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, formatDateTime, formatDisplayDate } from './formatters.js';
import { writeAuditLog } from '../firebase/firestore.js';
import { isAdminRole, isClinicalRole, ROLES } from '../firebase/collections.js';

function addHospitalHeader(doc, title, subtitle, settings) {
  const deptName = settings?.departmentName || 'PsychoCare – Psychotherapy Department';
  const contactLine = [settings?.contactPhone, settings?.contactEmail].filter(Boolean).join(' · ');

  doc.setFillColor(15, 23, 42); // Navy Slate
  doc.rect(0, 0, 210, 28, 'F');

  doc.setFillColor(13, 148, 136); // Teal Accent strip
  doc.rect(0, 28, 210, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(deptName, 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(contactLine || 'Hospital Psychotherapy & Behavioral Sciences Department', 14, 18);
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 14, 24);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(title, 14, 41);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(subtitle, 14, 47);
  }

  return subtitle ? 54 : 49;
}

function addConfidentialFooter(doc, actor) {
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `CONFIDENTIAL PATIENT RECORD · Downloaded by ${actor?.displayName || actor?.email || 'Staff'} (${actor?.role || 'Authorized'}) · Page ${i} of ${pageCount}`,
      14,
      288
    );
  }
}

export async function exportPaymentReceiptPDF(payment, actor, settings) {
  const doc = new jsPDF();
  let y = addHospitalHeader(
    doc,
    'Official Payment Receipt',
    `Receipt No: ${payment.receiptNumber} · Date: ${formatDisplayDate(payment.paymentDate)}`,
    settings
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42] },
    body: [
      ['Patient ID', payment.patientId, 'Patient Name', payment.patientName],
      ['Payment Method', payment.paymentMethod, 'Payment Status', payment.paymentStatus],
      ['Transaction Ref', payment.transactionReference || 'N/A', 'Recorded By', payment.enteredByName || payment.enteredBy],
    ],
  });

  y = doc.lastAutoTable.finalY + 8;

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    headStyles: { fillColor: [13, 148, 136] },
    head: [['Description', 'Amount (INR)']],
    body: [
      ['Consultation / Therapy Total Fee', formatCurrency(payment.totalAmount)],
      ['Amount Paid', formatCurrency(payment.amountPaid)],
      ['Outstanding Balance', formatCurrency(payment.balance)],
    ],
  });

  if (payment.remarks) {
    y = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Remarks: ${payment.remarks}`, 14, y, { maxWidth: 180 });
  }

  addConfidentialFooter(doc, actor);
  doc.save(`Receipt_${payment.receiptNumber}_${payment.patientId}.pdf`);

  await writeAuditLog({
    actor,
    action: 'PDF_EXPORT_RECEIPT',
    resourceType: 'payments',
    resourceId: payment.paymentId,
    patientId: payment.patientId,
    details: `Exported payment receipt ${payment.receiptNumber}`,
  });
}

export async function exportAssessmentPDF(assessment, actor, settings) {
  const doc = new jsPDF();
  let y = addHospitalHeader(
    doc,
    'Psychological Assessment Report',
    `Assessment ID: ${assessment.assessmentId} · Patient: ${assessment.patientName || assessment.patientId}`,
    settings
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    body: [
      ['Patient ID', assessment.patientId, 'Assessment Date', formatDisplayDate(assessment.assessmentDate)],
      ['Assessment Type', assessment.assessmentType, 'Instrument', assessment.instrument || 'Clinical Interview'],
      ['Clinician', assessment.therapistName || assessment.therapistId, 'Status', assessment.status],
      ['Recorded Score', assessment.score !== null && assessment.score !== undefined ? String(assessment.score) : 'N/A', 'Review Date', formatDisplayDate(assessment.reviewDate)],
    ],
  });

  y = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Clinician Interpretation', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(assessment.interpretation || 'Not recorded.', 14, y + 6, { maxWidth: 182 });

  y += 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Clinical Observations & Notes', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    [assessment.clinicalObservations, assessment.clinicalNotes].filter(Boolean).join('\n\n') || 'None recorded.',
    14,
    y + 6,
    { maxWidth: 182 }
  );

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Clinical Notice: Instrument scores support clinical review only and do not constitute an autonomous psychiatric diagnosis.',
    14,
    274,
    { maxWidth: 182 }
  );

  addConfidentialFooter(doc, actor);
  doc.save(`Assessment_${assessment.patientId}_${assessment.assessmentId}.pdf`);

  await writeAuditLog({
    actor,
    action: 'PDF_EXPORT_ASSESSMENT',
    resourceType: 'assessments',
    resourceId: assessment.assessmentId,
    patientId: assessment.patientId,
    details: `Exported ${assessment.assessmentType} PDF`,
  });
}

export async function exportTreatmentPlanPDF(plan, actor, settings) {
  const doc = new jsPDF();
  let y = addHospitalHeader(
    doc,
    'Clinical Treatment Plan',
    `Plan ID: ${plan.planId} · Patient: ${plan.patientName || plan.patientId}`,
    settings
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    body: [
      ['Patient ID', plan.patientId, 'Status', plan.status],
      ['Assigned Therapist', plan.therapistName || plan.therapistId, 'Session Frequency', plan.sessionFrequency || 'Weekly'],
      ['Start Date', formatDisplayDate(plan.startDate), 'Expected Review', formatDisplayDate(plan.reviewDate)],
      ['Therapy Methods', plan.therapyMethods || '—', 'Updated', formatDateTime(plan.updatedAt)],
    ],
  });

  y = doc.lastAutoTable.finalY + 8;
  const sections = [
    ['Presenting Patient Concerns', plan.patientConcerns],
    ['Short-Term Goals', plan.shortTermGoals],
    ['Long-Term Goals', plan.longTermGoals],
    ['Treatment Objectives', plan.objectives],
    ['Planned Interventions', plan.interventions],
    ['Progress Notes', plan.progressNotes],
  ];

  autoTable(doc, {
    startY: y,
    theme: 'striped',
    headStyles: { fillColor: [13, 148, 136] },
    head: [['Clinical Section', 'Details']],
    body: sections.map(([label, val]) => [label, val || 'Not specified']),
    columnStyles: { 0: { cellWidth: 48, fontStyle: 'bold' } },
  });

  addConfidentialFooter(doc, actor);
  doc.save(`TreatmentPlan_${plan.patientId}_${plan.planId}.pdf`);

  await writeAuditLog({
    actor,
    action: 'PDF_EXPORT_TREATMENT_PLAN',
    resourceType: 'treatmentPlans',
    resourceId: plan.planId,
    patientId: plan.patientId,
    details: `Exported treatment plan ${plan.planId}`,
  });
}

export async function exportTherapySessionPDF(session, actor, settings) {
  const doc = new jsPDF();
  let y = addHospitalHeader(
    doc,
    `Therapy Session Record (${session.noteFormat || 'SOAP'})`,
    `Session ID: ${session.sessionId} · Patient: ${session.patientName || session.patientId}`,
    settings
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    body: [
      ['Session Date', formatDisplayDate(session.sessionDate), 'Time', `${session.startTime || '—'} – ${session.endTime || '—'}`],
      ['Session Type', session.sessionType, 'Status', session.status],
      ['Therapist', session.therapistName || session.therapistId, 'Next Session', formatDisplayDate(session.nextSessionDate)],
    ],
  });

  const notesEntries = Object.entries(session.structuredNotes || {}).map(([k, v]) => [
    k.toUpperCase(),
    v || '—',
  ]);
  notesEntries.push(['Interventions Used', session.interventionsUsed || '—']);
  notesEntries.push(['Patient Response', session.patientResponse || '—']);

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 8,
    theme: 'striped',
    headStyles: { fillColor: [13, 148, 136] },
    head: [['Section', 'Clinical Documentation']],
    body: notesEntries,
    columnStyles: { 0: { cellWidth: 44, fontStyle: 'bold' } },
  });

  addConfidentialFooter(doc, actor);
  doc.save(`Session_${session.patientId}_${session.sessionId}.pdf`);

  await writeAuditLog({
    actor,
    action: 'PDF_EXPORT_SESSION',
    resourceType: 'therapySessions',
    resourceId: session.sessionId,
    patientId: session.patientId,
    details: `Exported therapy session ${session.sessionId}`,
  });
}

export async function exportCompletePatientReportPDF({
  patient,
  emergencyContact,
  appointments = [],
  assessments = [],
  treatmentPlans = [],
  sessions = [],
  clinicalNotes = [],
  payments = [],
  followUps = [],
  selectedSections = ['profile', 'appointments', 'assessments', 'treatmentPlans', 'sessions', 'notes', 'payments'],
  dateRange = { from: '', to: '' },
  actor,
  settings,
}) {
  if (patient.consentStatus === 'Withdrawn' && !isAdminRole(actor?.role)) {
    throw new Error('Patient consent has been withdrawn. Record export is restricted to Department Admin oversight.');
  }

  const canIncludeClinical = isAdminRole(actor?.role) || actor?.role === ROLES.DEPARTMENT_HEAD || isClinicalRole(actor?.role);
  const canIncludeBilling = isAdminRole(actor?.role) || actor?.role === ROLES.DEPARTMENT_HEAD || actor?.role === ROLES.RECEPTIONIST || actor?.role === ROLES.BILLING_STAFF;

  const filterByDate = (dateStr) => {
    if (!dateStr) return true;
    if (dateRange.from && dateStr < dateRange.from) return false;
    if (dateRange.to && dateStr > dateRange.to) return false;
    return true;
  };

  const doc = new jsPDF();
  let y = addHospitalHeader(
    doc,
    'Comprehensive Patient Record Report',
    `${patient.fullName} (${patient.patientId}) · Consent: ${patient.consentStatus}`,
    settings
  );

  if (selectedSections.includes('profile')) {
    const profileRows = [
      ['Patient ID', patient.patientId, 'Full Name', patient.fullName],
      ['Age / DOB', `${patient.age ?? '—'} yrs (${patient.dateOfBirth || '—'})`, 'Gender', patient.gender || 'Unspecified'],
      ['Mobile', patient.phone, 'Email', patient.email || '—'],
      ['Category', patient.registrationType, 'Registered On', formatDisplayDate(patient.registrationDate)],
      ['Assigned Therapist', patient.assignedTherapistName || 'Unassigned', 'Status', patient.status],
      ['Reason for Visit', patient.reasonForVisit || '—', 'Referral Source', patient.referralSource || 'Self'],
    ];
    if (emergencyContact && (canIncludeClinical || isAdminRole(actor?.role))) {
      profileRows.push([
        'Emergency Contact',
        `${emergencyContact.contactName} (${emergencyContact.relationship || 'Contact'})`,
        'Emergency Phone',
        emergencyContact.phone,
      ]);
    }

    autoTable(doc, {
      startY: y,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42] },
      head: [['Field', 'Value', 'Field', 'Value']],
      body: profileRows,
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  const filteredAppts = appointments.filter((a) => filterByDate(a.appointmentDate));
  if (selectedSections.includes('appointments') && filteredAppts.length > 0) {
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      headStyles: { fillColor: [13, 148, 136] },
      head: [['Date', 'Time', 'Type', 'Therapist', 'Status']],
      body: filteredAppts.map((a) => [
        formatDisplayDate(a.appointmentDate),
        `${a.startTime}–${a.endTime}`,
        a.consultationType,
        a.therapistName || a.therapistId,
        a.status,
      ]),
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  if (canIncludeClinical && selectedSections.includes('assessments')) {
    const filtered = assessments.filter((x) => filterByDate(x.assessmentDate));
    if (filtered.length > 0) {
      autoTable(doc, {
        startY: y,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42] },
        head: [['Date', 'Type', 'Instrument', 'Score', 'Interpretation']],
        body: filtered.map((a) => [
          formatDisplayDate(a.assessmentDate),
          a.assessmentType,
          a.instrument || '—',
          a.score !== null && a.score !== undefined ? String(a.score) : '—',
          a.interpretation || '—',
        ]),
      });
      y = doc.lastAutoTable.finalY + 8;
    }
  }

  if (canIncludeClinical && selectedSections.includes('treatmentPlans') && treatmentPlans.length > 0) {
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      headStyles: { fillColor: [13, 148, 136] },
      head: [['Plan ID', 'Start Date', 'Methods', 'Goals', 'Status']],
      body: treatmentPlans.map((p) => [
        p.planId,
        formatDisplayDate(p.startDate),
        p.therapyMethods || '—',
        p.shortTermGoals || p.objectives || '—',
        p.status,
      ]),
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  if (canIncludeClinical && selectedSections.includes('sessions')) {
    const filtered = sessions.filter((s) => filterByDate(s.sessionDate));
    if (filtered.length > 0) {
      autoTable(doc, {
        startY: y,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42] },
        head: [['Date', 'Type', 'Format', 'Interventions', 'Status']],
        body: filtered.map((s) => [
          formatDisplayDate(s.sessionDate),
          s.sessionType,
          s.noteFormat,
          s.interventionsUsed || '—',
          s.status,
        ]),
      });
      y = doc.lastAutoTable.finalY + 8;
    }
  }

  if (canIncludeClinical && selectedSections.includes('notes') && clinicalNotes.length > 0) {
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      headStyles: { fillColor: [13, 148, 136] },
      head: [['Type', 'Title', 'Status', 'Author', 'Summary']],
      body: clinicalNotes.map((n) => [
        n.noteType,
        n.title,
        n.status,
        n.authorName || n.authorId,
        (n.content || '').slice(0, 180),
      ]),
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  if (canIncludeBilling && selectedSections.includes('payments')) {
    const filtered = payments.filter((p) => filterByDate(p.paymentDate));
    if (filtered.length > 0) {
      autoTable(doc, {
        startY: y,
        theme: 'striped',
        headStyles: { fillColor: [15, 23, 42] },
        head: [['Receipt', 'Date', 'Method', 'Total', 'Paid', 'Balance', 'Status']],
        body: filtered.map((p) => [
          p.receiptNumber,
          formatDisplayDate(p.paymentDate),
          p.paymentMethod,
          formatCurrency(p.totalAmount),
          formatCurrency(p.amountPaid),
          formatCurrency(p.balance),
          p.paymentStatus,
        ]),
      });
      y = doc.lastAutoTable.finalY + 8;
    }
  }

  if (followUps.length > 0 && selectedSections.includes('appointments')) {
    autoTable(doc, {
      startY: y,
      theme: 'striped',
      headStyles: { fillColor: [13, 148, 136] },
      head: [['Follow-Up Date', 'Therapist', 'Status', 'Remarks']],
      body: followUps.map((f) => [
        formatDisplayDate(f.followUpDate),
        f.therapistName || f.therapistId,
        f.status,
        f.remarks || '—',
      ]),
    });
  }

  addConfidentialFooter(doc, actor);
  doc.save(`PatientRecord_${patient.patientId}.pdf`);

  await writeAuditLog({
    actor,
    action: 'PDF_EXPORT_PATIENT_RECORD',
    resourceType: 'patients',
    resourceId: patient.patientId,
    patientId: patient.patientId,
    details: `Exported sections [${selectedSections.join(', ')}] for patient ${patient.patientId}`,
  });
}

export async function exportClinicalNotePDF(note, actor, settings) {
  const doc = new jsPDF();
  let y = addHospitalHeader(
    doc,
    `${note.noteType} (${note.status})`,
    `Note ID: ${note.noteId} · Patient: ${note.patientName || note.patientId}`,
    settings
  );

  autoTable(doc, {
    startY: y,
    theme: 'grid',
    body: [
      ['Title', note.title, 'Author', note.authorName || note.authorId],
      ['Patient ID', note.patientId, 'Updated', formatDateTime(note.updatedAt)],
    ],
  });

  y = doc.lastAutoTable.finalY + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Clinical Documentation', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(note.content || '', 14, y + 7, { maxWidth: 182 });

  if (Array.isArray(note.amendments) && note.amendments.length > 0) {
    autoTable(doc, {
      startY: y + 40,
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42] },
      head: [['Amended By', 'Timestamp', 'Reason']],
      body: note.amendments.map((a) => [a.amendedBy || 'Clinician', a.amendedAt || '—', a.reason || '—']),
    });
  }

  addConfidentialFooter(doc, actor);
  doc.save(`ClinicalNote_${note.patientId}_${note.noteId}.pdf`);

  await writeAuditLog({
    actor,
    action: 'PDF_EXPORT_CLINICAL_NOTE',
    resourceType: 'clinicalNotes',
    resourceId: note.noteId,
    patientId: note.patientId,
    details: `Exported ${note.noteType} ${note.noteId}`,
  });
}
