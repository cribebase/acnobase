import React, { useState } from 'react';
import { MessageCircle, Mail, Send, Loader2, ExternalLink } from 'lucide-react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { apiJson } from '../lib/api';
import {
  formatTimestamp,
  SUPPORT_EMAIL,
  SUPPORT_EMAIL_URL,
  SUPPORT_WHATSAPP_INTL,
  SUPPORT_WHATSAPP_URL,
  SupportTicketRecord,
} from '../lib/types';

interface SupportViewProps {
  userId: string;
  userDisplayName: string;
  userEmail: string;
  isManualAuth?: boolean;
  tickets: SupportTicketRecord[];
  onRefresh: () => Promise<void>;
}

export function SupportView({
  userId,
  userDisplayName,
  userEmail,
  isManualAuth = false,
  tickets,
  onRefresh,
}: SupportViewProps) {
  const [fullName, setFullName] = useState(userDisplayName);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(userEmail);
  const [category, setCategory] = useState('Upload or video');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!subject.trim() || !description.trim()) {
      setError('Please enter a subject and description.');
      return;
    }
    setSubmitting(true);
    try {
      if (isManualAuth) {
        await apiJson('/api/workspace/tickets', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim().slice(0, 120),
            phone: phone.trim().slice(0, 24),
            email: email.trim().slice(0, 200),
            category,
            subject: subject.trim().slice(0, 160),
            description: description.trim().slice(0, 2000),
          }),
        });
      } else {
        await addDoc(collection(db, 'supportTickets'), {
          ownerId: userId,
          fullName: fullName.trim().slice(0, 120),
          phone: phone.trim().slice(0, 24),
          email: email.trim().slice(0, 200),
          category,
          subject: subject.trim().slice(0, 160),
          description: description.trim().slice(0, 2000),
          status: 'open',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSubject('');
      setDescription('');
      setSuccess('Support ticket submitted. Our team will respond directly inside this page.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send support ticket.');
      if (!isManualAuth) {
        handleFirestoreError(err, OperationType.CREATE, 'supportTickets');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">Contact & Support Center</h2>
        <p className="text-sm text-slate-600 mt-1">
          Reach ACNOBASE support directly on WhatsApp or email, or submit a tracked support ticket below. Created by THATA.
        </p>
      </div>

      {/* Direct Contact Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <a
          href={SUPPORT_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-6 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">WhatsApp Support</div>
              <div className="font-mono tabular-nums text-base font-bold text-slate-900">
                {SUPPORT_WHATSAPP_INTL}
              </div>
              <div className="text-xs text-emerald-700 font-medium mt-0.5">Contact on WhatsApp</div>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
        </a>

        <a
          href={SUPPORT_EMAIL_URL}
          className="bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-6 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">Email Support</div>
              <div className="font-mono text-base font-bold text-slate-900">{SUPPORT_EMAIL}</div>
              <div className="text-xs text-blue-700 font-medium mt-0.5">Send Email</div>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
        </a>
      </div>

      {/* Support Form */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-lg font-bold text-slate-900 mb-4">Submit a support request</h3>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Full name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 201 555 0123"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Issue category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
              >
                <option>Upload or video</option>
                <option>PDF preview</option>
                <option>Phone sharing</option>
                <option>Payment & subscription</option>
                <option>Account & security</option>
                <option>Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              required
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened and any steps to reproduce it..."
              required
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Send ticket
          </button>
        </form>
      </div>

      {/* Existing Tickets */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-bold text-slate-900">Your Support Tickets</h3>
        </div>
        {tickets.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">You have not opened any tickets yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {tickets.map((t) => (
              <div key={t.id} className="p-5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">{t.subject}</h4>
                  <span className="text-xs font-medium text-slate-600 capitalize">
                    {t.status.replace('_', ' ')} · {formatTimestamp(t.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{t.description}</p>
                {t.adminReply && (
                  <div className="mt-2 p-3 rounded-lg bg-blue-50 border border-blue-100 text-xs text-blue-900">
                    <span className="font-semibold">Support reply:</span> {t.adminReply}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
