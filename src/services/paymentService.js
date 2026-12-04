import {
  collection,
  doc,
  getDocs,
  query,
  orderBy,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/firebaseConfig.js';
import { COLLECTIONS } from '../firebase/collections.js';
import {
  generateDocId,
  getNextSequenceId,
  handleFirestoreError,
  OperationType,
  writeAuditLog,
} from '../firebase/firestore.js';
import { roundCurrency, todayISODate } from '../utils/formatters.js';

export function computePaymentStatus(totalAmount, amountPaid, isRefunded = false) {
  if (isRefunded) return 'Refunded';
  if (totalAmount <= 0 || amountPaid >= totalAmount) return 'Paid';
  if (amountPaid > 0) return 'Partially Paid';
  return 'Unpaid';
}

export async function getPayments() {
  try {
    const q = query(collection(db, COLLECTIONS.PAYMENTS), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.PAYMENTS);
    return [];
  }
}

export async function createPaymentEntry(data, actor) {
  const totalAmount = roundCurrency(data.totalAmount);
  const amountPaid = roundCurrency(data.amountPaid);

  if (totalAmount < 0 || amountPaid < 0) {
    throw new Error('Payment amounts cannot be negative.');
  }
  if (amountPaid > totalAmount) {
    throw new Error('Amount paid cannot exceed total fee amount.');
  }

  const balance = roundCurrency(totalAmount - amountPaid);
  const paymentStatus = computePaymentStatus(totalAmount, amountPaid);
  const paymentId = generateDocId('pay');
  const receiptNumber = await getNextSequenceId('receipts', 'RCP', 4);
  const path = `${COLLECTIONS.PAYMENTS}/${paymentId}`;
  const uid = auth.currentUser?.uid;
  const paymentDate = data.paymentDate || todayISODate();

  const historyEntry = {
    date: paymentDate,
    amount: amountPaid,
    method: data.paymentMethod || 'Cash',
    reference: String(data.transactionReference || '').trim(),
    recordedBy: actor?.displayName || actor?.email || uid,
    remarks: String(data.remarks || '').trim(),
  };

  try {
    const payload = {
      paymentId,
      receiptNumber,
      patientId: data.patientId,
      patientName: data.patientName,
      appointmentId: data.appointmentId || '',
      consultationFee: roundCurrency(data.consultationFee ?? totalAmount),
      totalAmount,
      amountPaid,
      balance,
      paymentDate,
      paymentMethod: data.paymentMethod || 'Cash',
      transactionReference: String(data.transactionReference || '').trim(),
      paymentStatus,
      remarks: String(data.remarks || '').trim(),
      paymentHistory: amountPaid > 0 ? [historyEntry] : [],
      refundRecord: null,
      enteredBy: uid,
      enteredByName: actor?.displayName || actor?.email || 'Billing Staff',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, COLLECTIONS.PAYMENTS, paymentId), payload);
    await writeAuditLog({
      actor,
      action: 'PAYMENT_RECORDED',
      resourceType: 'payments',
      resourceId: paymentId,
      patientId: data.patientId,
      details: `Receipt ${receiptNumber}: Paid ${amountPaid} of ${totalAmount} (${paymentStatus}) via ${payload.paymentMethod}`,
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addInstallmentPayment(existingPayment, additionalAmount, method, reference, remarks, actor) {
  const addVal = roundCurrency(additionalAmount);
  if (addVal <= 0) {
    throw new Error('Additional payment amount must be greater than zero.');
  }
  const newPaid = roundCurrency((existingPayment.amountPaid || 0) + addVal);
  const total = roundCurrency(existingPayment.totalAmount || 0);
  if (newPaid > total) {
    throw new Error(`Payment exceeds outstanding balance of ${roundCurrency(total - (existingPayment.amountPaid || 0))}.`);
  }

  const newBalance = roundCurrency(total - newPaid);
  const newStatus = computePaymentStatus(total, newPaid);
  const today = todayISODate();
  const prevHistory = Array.isArray(existingPayment.paymentHistory) ? existingPayment.paymentHistory : [];

  const path = `${COLLECTIONS.PAYMENTS}/${existingPayment.paymentId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.PAYMENTS, existingPayment.paymentId), {
      amountPaid: newPaid,
      balance: newBalance,
      paymentDate: today,
      paymentMethod: method || existingPayment.paymentMethod,
      transactionReference: String(reference || '').trim(),
      paymentStatus: newStatus,
      remarks: String(remarks || existingPayment.remarks || '').trim(),
      paymentHistory: [
        ...prevHistory,
        {
          date: today,
          amount: addVal,
          method: method || 'Cash',
          reference: String(reference || '').trim(),
          recordedBy: actor?.displayName || actor?.email || auth.currentUser?.uid,
          remarks: String(remarks || '').trim(),
        },
      ],
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog({
      actor,
      action: 'PAYMENT_INSTALLMENT_ADDED',
      resourceType: 'payments',
      resourceId: existingPayment.paymentId,
      patientId: existingPayment.patientId,
      details: `Added ${addVal} to ${existingPayment.receiptNumber}. Remaining balance: ${newBalance}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordAuthorizedRefund(existingPayment, refundReason, actor) {
  if (!refundReason || !refundReason.trim()) {
    throw new Error('Refund reason is required.');
  }
  const path = `${COLLECTIONS.PAYMENTS}/${existingPayment.paymentId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.PAYMENTS, existingPayment.paymentId), {
      paymentStatus: 'Refunded',
      refundRecord: {
        refundedAt: new Date().toISOString(),
        refundedBy: actor?.displayName || actor?.email || auth.currentUser?.uid,
        amountRefunded: existingPayment.amountPaid,
        reason: refundReason.trim(),
      },
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog({
      actor,
      action: 'PAYMENT_REFUNDED',
      resourceType: 'payments',
      resourceId: existingPayment.paymentId,
      patientId: existingPayment.patientId,
      details: `Refund authorized for ${existingPayment.receiptNumber}: ${refundReason.trim()}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
