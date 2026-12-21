import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Inbox,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { apiJson } from '../../lib/api';
import { DEFAULT_PUBLIC_SITE_CONTENT, PublicSiteContent } from '../../lib/publicContent';
import { AdminToast, fmtDateTime, statusTextClass } from './adminTypes';

interface ContactInquiry {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  category: string;
  subject: string;
  message: string;
  ipHashShort: string;
  status: 'new' | 'reviewed' | 'resolved';
  createdAt: number;
}

interface AdminSiteContentSectionProps {
  notify: (text: string, type?: AdminToast['type']) => void;
  onChanged: () => Promise<void>;
}

export function AdminSiteContentSection({ notify, onChanged }: AdminSiteContentSectionProps) {
  const [subTab, setSubTab] = useState<'content' | 'inbox'>('content');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [content, setContent] = useState<PublicSiteContent>(DEFAULT_PUBLIC_SITE_CONTENT);
  const [messages, setMessages] = useState<ContactInquiry[]>([]);
  const [filter, setFilter] = useState<'all' | 'new' | 'reviewed' | 'resolved'>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [contentRes, msgRes] = await Promise.all([
        apiJson<{ content: Partial<PublicSiteContent> }>('/api/admin/site-content'),
        apiJson<{ messages: ContactInquiry[] }>('/api/admin/contact-messages'),
      ]);
      if (contentRes.content) {
        setContent({
          ...DEFAULT_PUBLIC_SITE_CONTENT,
          ...contentRes.content,
          faqs: Array.isArray(contentRes.content.faqs)
            ? contentRes.content.faqs
            : DEFAULT_PUBLIC_SITE_CONTENT.faqs,
        });
      }
      setMessages(Array.isArray(msgRes.messages) ? msgRes.messages : []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load public site data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiJson('/api/admin/site-content', {
        method: 'POST',
        body: JSON.stringify(content),
      });
      notify('Public homepage content saved and live.', 'success');
      await onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save site content.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateFaq = (idx: number, field: 'q' | 'a', value: string) => {
    setContent((prev) => ({
      ...prev,
      faqs: prev.faqs.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    }));
  };

  const handleAddFaq = () => {
    setContent((prev) => ({
      ...prev,
      faqs: [...prev.faqs, { q: '', a: '' }],
    }));
  };

  const handleRemoveFaq = (idx: number) => {
    setContent((prev) => ({
      ...prev,
      faqs: prev.faqs.filter((_, i) => i !== idx),
    }));
  };

  const handleMessageStatus = async (id: string, status: 'new' | 'reviewed' | 'resolved') => {
    setUpdatingId(id);
    try {
      await apiJson(`/api/admin/contact-messages/${encodeURIComponent(id)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, status } : m)));
      notify(`Inquiry marked as ${status}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update inquiry status.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const newCount = messages.filter((m) => m.status === 'new').length;
  const visibleMessages = filter === 'all' ? messages : messages.filter((m) => m.status === filter);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
        Loading public site content & contact inbox...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Public Site & Contact Inbox</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Update live homepage messaging, billing period notes, support contact details, FAQs, and manage visitor inquiries.
          </p>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 bg-white rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setSubTab('content')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            subTab === 'content'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Globe className="w-4 h-4" />
          Public Site Content
        </button>
        <button
          type="button"
          onClick={() => setSubTab('inbox')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            subTab === 'inbox'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Inbox className="w-4 h-4" />
          Contact Inquiries
          {newCount > 0 && (
            <span className="font-mono text-[11px] font-bold text-blue-700">({newCount})</span>
          )}
        </button>
      </div>

      {subTab === 'content' ? (
        <form onSubmit={handleSaveContent} className="space-y-6">
          {/* Hero & Branding */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">Homepage Hero & Identity</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Hero headline</label>
                <input
                  type="text"
                  value={content.heroHeadline}
                  onChange={(e) => setContent((p) => ({ ...p, heroHeadline: e.target.value }))}
                  maxLength={180}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Hero subheadline</label>
                <textarea
                  rows={2}
                  value={content.heroSubheadline}
                  onChange={(e) => setContent((p) => ({ ...p, heroSubheadline: e.target.value }))}
                  maxLength={500}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Creator credit</label>
                <input
                  type="text"
                  value={content.creatorCredit}
                  onChange={(e) => setContent((p) => ({ ...p, creatorCredit: e.target.value }))}
                  maxLength={120}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Billing period label</label>
                <input
                  type="text"
                  value={content.billingPeriodLabel}
                  onChange={(e) => setContent((p) => ({ ...p, billingPeriodLabel: e.target.value }))}
                  placeholder="e.g. Monthly (30 days)"
                  maxLength={120}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Maintenance notice (optional — shown on public site when non-empty)
                </label>
                <input
                  type="text"
                  value={content.maintenanceNotice}
                  onChange={(e) => setContent((p) => ({ ...p, maintenanceNotice: e.target.value }))}
                  placeholder="Leave blank when operating normally"
                  maxLength={400}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </section>

          {/* Support & Payments */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">Support Contact & Payment Instructions</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Support email</label>
                <input
                  type="email"
                  value={content.supportEmail}
                  onChange={(e) => setContent((p) => ({ ...p, supportEmail: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Support WhatsApp (intl)</label>
                <input
                  type="text"
                  value={content.supportWhatsapp}
                  onChange={(e) => setContent((p) => ({ ...p, supportWhatsapp: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment receiver number</label>
                <input
                  type="text"
                  value={content.receiverNumber || ''}
                  onChange={(e) => setContent((p) => ({ ...p, receiverNumber: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment instructions</label>
                <textarea
                  rows={2}
                  value={content.paymentInstructions || ''}
                  onChange={(e) => setContent((p) => ({ ...p, paymentInstructions: e.target.value }))}
                  maxLength={600}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">International payments note</label>
                <textarea
                  rows={2}
                  value={content.internationalPaymentsNote}
                  onChange={(e) => setContent((p) => ({ ...p, internationalPaymentsNote: e.target.value }))}
                  maxLength={600}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </section>

          {/* About & Vision */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">About & Mission</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mission statement</label>
                <textarea
                  rows={3}
                  value={content.aboutMission}
                  onChange={(e) => setContent((p) => ({ ...p, aboutMission: e.target.value }))}
                  maxLength={1000}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vision statement</label>
                <textarea
                  rows={3}
                  value={content.aboutVision}
                  onChange={(e) => setContent((p) => ({ ...p, aboutVision: e.target.value }))}
                  maxLength={1000}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </section>

          {/* FAQs */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">Homepage FAQs</h2>
                <p className="text-xs text-slate-500">Up to 20 questions displayed on the public homepage.</p>
              </div>
              <button
                type="button"
                onClick={handleAddFaq}
                disabled={content.faqs.length >= 20}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add FAQ
              </button>
            </div>
            <div className="space-y-3">
              {content.faqs.map((faq, idx) => (
                <div key={idx} className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-slate-500">FAQ #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFaq(idx)}
                      className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                  <input
                    type="text"
                    value={faq.q}
                    onChange={(e) => handleUpdateFaq(idx, 'q', e.target.value)}
                    placeholder="Question"
                    maxLength={240}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                  <textarea
                    rows={2}
                    value={faq.a}
                    onChange={(e) => handleUpdateFaq(idx, 'a', e.target.value)}
                    placeholder="Answer"
                    maxLength={1000}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              ))}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save public site changes
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'new', 'reviewed', 'resolved'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border capitalize cursor-pointer ${
                  filter === status
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          {visibleMessages.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
              No public contact inquiries in this view yet.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleMessages.map((msg) => (
                <div key={msg.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{msg.subject}</h3>
                        <span className={`px-2 py-0.5 border rounded text-[11px] font-mono uppercase ${statusTextClass(msg.status === 'new' ? 'pending' : msg.status === 'reviewed' ? 'in_progress' : 'resolved')}`}>
                          {msg.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {msg.fullName} · {msg.email}
                        {msg.phone ? ` · ${msg.phone}` : ''} · {msg.category}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                      {fmtDateTime(msg.createdAt)} · IP {msg.ipHashShort}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3.5">
                    {msg.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {msg.status !== 'reviewed' && (
                      <button
                        type="button"
                        disabled={updatingId === msg.id}
                        onClick={() => handleMessageStatus(msg.id, 'reviewed')}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                      >
                        Mark reviewed
                      </button>
                    )}
                    {msg.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={updatingId === msg.id}
                        onClick={() => handleMessageStatus(msg.id, 'resolved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mark resolved
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
