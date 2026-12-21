import React, { useState } from 'react';
import { Check, Loader2, Receipt } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { apiJson } from '../lib/api';
import {
  formatTimestamp,
  isValidBdPhone,
  PAYMENT_METHODS,
  PaymentApplicationRecord,
  PaymentMethodName,
  PlanId,
  PLANS,
  SystemSettingRecord,
} from '../lib/types';

interface SubscriptionViewProps {
  currentPlanId: PlanId;
  userId: string;
  userDisplayName: string;
  userEmail: string;
  isManualAuth?: boolean;
  applications: PaymentApplicationRecord[];
  systemSettings: SystemSettingRecord | null;
  onRefresh: () => Promise<void>;
}

export function SubscriptionView({
  currentPlanId,
  userId,
  userDisplayName,
  userEmail,
  isManualAuth = false,
  applications,
  systemSettings,
  onRefresh,
}: SubscriptionViewProps) {
  const [selectedPlan, setSelectedPlan] = useState<'basic_20' | 'pro_30'>('basic_20');
  const [method, setMethod] = useState<PaymentMethodName>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanPhone = senderNumber.replace(/\s|-/g, '');
    if (!isValidBdPhone(cleanPhone)) {
      setError('Enter the sender Bangladesh mobile number in the format 01XXXXXXXXX.');
      return;
    }
    const cleanTx = transactionId.trim();
    if (!/^[a-zA-Z0-9_-]{4,80}$/.test(cleanTx)) {
      setError('Enter a valid transaction ID (4–80 letters, digits, dashes, or underscores).');
      return;
    }
    const duplicate = applications.some(
      (a) => a.transactionId.toLowerCase() === cleanTx.toLowerCase() && a.status !== 'rejected',
    );
    if (duplicate) {
      setError('This transaction ID has already been submitted.');
      return;
    }

    const plan = PLANS[selectedPlan];
    setSubmitting(true);
    try {
      if (isManualAuth) {
        await apiJson('/api/workspace/payments', {
          method: 'POST',
          body: JSON.stringify({
            planId: selectedPlan,
            method,
            senderNumber: cleanPhone,
            transactionId: cleanTx,
            proofNote: proofNote.trim().slice(0, 500),
          }),
        });
      } else {
        await addDoc(collection(db, 'paymentApplications'), {
          ownerId: userId,
          userDisplayName,
          userEmail,
          planId: selectedPlan,
          method,
          amountBDT: plan.priceBDT,
          senderNumber: cleanPhone,
          transactionId: cleanTx,
          proofNote: proofNote.trim().slice(0, 500),
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'notifications'), {
          recipientId: userId,
          type: 'payment',
          title: 'Payment application submitted',
          message: `Your ${plan.name} request (${plan.priceBDT} BDT via ${method}, TxID ${cleanTx}) is pending admin verification.`,
          read: false,
          createdAt: serverTimestamp(),
        });
      }
      setSenderNumber('');
      setTransactionId('');
      setProofNote('');
      setSuccess('Payment application submitted. Your quota will upgrade automatically after verification.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment application.');
      if (!isManualAuth) {
        handleFirestoreError(err, OperationType.CREATE, 'paymentApplications');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const receiverNumber = systemSettings?.receiverNumber || '01983663673';
  const instructions =
    systemSettings?.paymentInstructions ||
    'Send the exact BDT amount via Send Money / Payment to the receiver number below, then enter your sender number and transaction ID for verification.';

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">Storage Plans & Subscription</h2>
        <p className="text-sm text-slate-600 mt-1">
          Every account starts with 5 GB free. Files are never deleted if a paid plan expires — only new uploads pause if usage exceeds quota.
        </p>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {(['free', 'basic_20', 'pro_30'] as PlanId[]).map((planId) => {
          const plan = PLANS[planId];
          const isCurrent = currentPlanId === planId;
          const isSelected = selectedPlan === planId;
          return (
            <div
              key={planId}
              className={`bg-white border rounded-xl p-6 flex flex-col justify-between ${
                isCurrent ? 'border-blue-600' : isSelected ? 'border-slate-900' : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="font-display text-lg font-bold text-slate-900">{plan.name}</h3>
                  {isCurrent && (
                    <span className="text-xs font-medium text-blue-600">Current plan</span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mb-5">{plan.tagline}</p>
                <div className="mb-1">
                  <span className="font-mono tabular-nums text-3xl font-bold text-slate-900">
                    {plan.priceBDT.toLocaleString()}
                  </span>
                  <span className="text-sm text-slate-500 ml-1.5">BDT</span>
                </div>
                <p className="text-xs text-slate-500 mb-5">{plan.billingPeriod}</p>
                <ul className="space-y-2 text-xs text-slate-700 border-t border-slate-100 pt-4">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-mono tabular-nums">{plan.storageGB} GB</span> private storage
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Chunked resumable video uploads
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Built-in PDF reader & phone sharing
                  </li>
                </ul>
              </div>
              {planId !== 'free' && (
                <button
                  onClick={() => setSelectedPlan(planId)}
                  className={`mt-6 w-full py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  {isSelected ? `Selected: ${plan.name}` : `Select ${plan.name}`}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Payment Application Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-lg font-bold text-slate-900 mb-1">
          Submit payment for {PLANS[selectedPlan].name} ({PLANS[selectedPlan].priceBDT.toLocaleString()} BDT)
        </h3>
        <p className="text-xs text-slate-600 mb-5">{instructions}</p>

        <div className="mb-6 p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">Receiver account ({method})</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-0.5">
              {receiverNumber}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Exact amount</div>
            <div className="font-mono tabular-nums text-lg font-bold text-blue-600 mt-0.5">
              {PLANS[selectedPlan].priceBDT.toLocaleString()} BDT
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {success}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Payment method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethodName)}
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Sender mobile number
              </label>
              <input
                type="tel"
                inputMode="numeric"
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                required
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Transaction ID</label>
              <input
                type="text"
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. TXN8H9K2M"
                required
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Payment reference note (optional)
            </label>
            <input
              type="text"
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="Time sent or extra receipt reference"
              maxLength={500}
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Receipt className="w-4 h-4" />}
            Submit payment application
          </button>
        </form>
      </div>

      {/* Payment Application History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Payment History</h3>
        </div>
        {applications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No payment applications submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Plan</th>
                  <th className="px-5 py-3 font-medium">Method</th>
                  <th className="px-5 py-3 font-medium">TxID</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {formatTimestamp(app.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium text-slate-900">
                      {PLANS[app.planId]?.name || app.planId}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-700">{app.method}</td>
                    <td className="px-5 py-3 text-xs font-mono text-slate-700">{app.transactionId}</td>
                    <td className="px-5 py-3 text-xs font-mono tabular-nums text-right text-slate-900">
                      {app.amountBDT.toLocaleString()} BDT
                    </td>
                    <td className="px-5 py-3 text-xs capitalize">
                      <span
                        className={`font-medium ${
                          app.status === 'approved'
                            ? 'text-emerald-700'
                            : app.status === 'rejected'
                              ? 'text-red-600'
                              : 'text-amber-700'
                        }`}
                      >
                        {app.status}
                      </span>
                      {app.reviewNote && (
                        <span className="block text-[11px] text-slate-500 mt-0.5">{app.reviewNote}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
