import React, { useState } from 'react';
import { CheckCircle2, FileText, Paperclip, Plus, Upload } from 'lucide-react';
import {
  Cadence,
  DepartmentReport,
  ReportFieldItem,
  UserProfile,
} from '../types';
import {
  DEPARTMENT_HEADS,
  formatPeriodLabel,
  formatShortDate,
  getUserByEmail,
  isSafeProofUrl,
  REPORT_TEMPLATES,
} from '../lib/constants';
import { uploadProofFile, upsertReport } from '../lib/store';
import { Avatar, EmptyState, Modal, PeriodSelector, Pill } from './ui';

interface ReportsViewProps {
  currentUser: UserProfile;
  cadence: Cadence;
  periodKey: string;
  onCadenceChange: (c: Cadence) => void;
  onPeriodKeyChange: (k: string) => void;
  onJumpCurrent: () => void;
  reports: DepartmentReport[];
  onRefresh: () => Promise<void>;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  currentUser,
  cadence,
  periodKey,
  onCadenceChange,
  onPeriodKeyChange,
  onJumpCurrent,
  reports,
  onRefresh,
}) => {
  const isDirector = currentUser.role === 'director';
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentReport | null>(null);
  const [ownerEmail, setOwnerEmail] = useState(
    isDirector ? DEPARTMENT_HEADS[0].email : currentUser.email
  );
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<ReportFieldItem[]>([]);
  const [summary, setSummary] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [reviewerComment, setReviewerComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');

  const openSubmitNew = (forEmail?: string) => {
    const email = isDirector
      ? forEmail || DEPARTMENT_HEADS[0].email
      : currentUser.email;
    const owner = getUserByEmail(email);
    setEditing(null);
    setFormError('');
    setOwnerEmail(email);
    setTitle(`${cadence === 'weekly' ? 'Weekly' : 'Monthly'} ${owner?.department || ''} Report`);
    setItems(
      (REPORT_TEMPLATES[email] || ['General Summary']).map((label) => ({
        label,
        value: '',
        status: 'On Track',
        note: '',
      }))
    );
    setSummary('');
    setProofUrl('');
    setProofName('');
    setReviewerComment('');
    setModalOpen(true);
  };

  const openEdit = (rep: DepartmentReport) => {
    setEditing(rep);
    setOwnerEmail(rep.owner_email);
    setTitle(rep.title);
    setItems(rep.items);
    setSummary(rep.summary);
    setProofUrl(rep.proof_url || '');
    setProofName(rep.proof_name || '');
    setReviewerComment(rep.reviewer_comment || '');
    setModalOpen(true);
  };

  const isLockedReviewed = Boolean(editing && editing.status === 'Reviewed' && !isDirector);
  const canEdit = editing
    ? isDirector || (editing.owner_email.toLowerCase() === currentUser.email.toLowerCase() && !isLockedReviewed)
    : true;

  const updateItem = (idx: number, patch: Partial<ReportFieldItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const res = await uploadProofFile(file, currentUser);
      setProofUrl(res.url);
      setProofName(res.name);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to upload file');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent, markReviewed = false) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setFormError('');
    try {
      const safeOwnerEmail = isDirector
        ? ownerEmail
        : editing
        ? editing.owner_email
        : currentUser.email;
      const owner = getUserByEmail(safeOwnerEmail);
      await upsertReport(
        {
          id: editing?.id,
          owner_email: safeOwnerEmail,
          department: owner?.department || currentUser.department,
          cadence,
          period_key: periodKey,
          title: title.trim(),
          items,
          summary: summary.trim(),
          proof_url: proofUrl || null,
          proof_name: proofName || null,
          status:
            isDirector && markReviewed
              ? 'Reviewed'
              : editing?.status === 'Reviewed'
              ? 'Reviewed'
              : 'Submitted',
          reviewer_comment: isDirector
            ? reviewerComment.trim()
            : editing?.reviewer_comment || '',
        },
        currentUser
      );
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save report');
    } finally {
      setSaving(false);
    }
  };

  const periodReports = reports.filter((r) => r.cadence === cadence && r.period_key === periodKey);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#24120F] tracking-tight">Department Reports</h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Structured checklists tailored to Jibin, Farhan &amp; Ajmal&apos;s responsibilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PeriodSelector
            cadence={cadence}
            periodKey={periodKey}
            onCadenceChange={onCadenceChange}
            onPeriodKeyChange={onPeriodKeyChange}
            onJumpCurrent={onJumpCurrent}
          />
          {!isDirector && (
            <button
              onClick={() => openSubmitNew(currentUser.email)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold cursor-pointer shadow-xs no-print"
            >
              <Plus className="w-4 h-4" /> Submit My Report
            </button>
          )}
        </div>
      </div>

      {/* Status strip for all 3 heads */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {DEPARTMENT_HEADS.map((head) => {
          const rep = periodReports.find(
            (r) => r.owner_email.toLowerCase() === head.email.toLowerCase()
          );
          const isMe = head.email === currentUser.email;
          return (
            <div
              key={head.email}
              className="bg-white rounded-2xl border border-[#EAE2D8] p-4 flex items-center justify-between gap-3 shadow-2xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar user={head} />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-stone-900 truncate">{head.name}</p>
                  <p className="text-[11px] text-stone-500 truncate">{head.department}</p>
                </div>
              </div>
              {rep ? (
                <Pill
                  className={
                    rep.status === 'Reviewed'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-sky-50 text-sky-800 border-sky-200'
                  }
                >
                  {rep.status}
                </Pill>
              ) : isMe || isDirector ? (
                <button
                  onClick={() => openSubmitNew(head.email)}
                  className="text-xs font-semibold text-[#3D0603] hover:underline cursor-pointer"
                >
                  + Submit
                </button>
              ) : (
                <Pill className="bg-stone-100 text-stone-500 border-stone-200">Pending</Pill>
              )}
            </div>
          );
        })}
      </div>

      {/* Submitted Reports */}
      {periodReports.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title={`No reports submitted for ${formatPeriodLabel(cadence, periodKey)}`}
          description="Department heads can submit their structured checklist with figures and supporting files."
          action={
            <button
              onClick={() => openSubmitNew()}
              className="px-3.5 py-2 rounded-xl bg-[#3D0603] text-white text-xs font-semibold cursor-pointer"
            >
              Submit Report
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {periodReports.map((rep) => {
            const owner = getUserByEmail(rep.owner_email);
            return (
              <div
                key={rep.id}
                className="bg-white rounded-2xl border border-[#EAE2D8] shadow-2xs overflow-hidden print-card"
              >
                <div className="px-5 py-4 bg-[#FCF9F4] border-b border-[#EFE8DE] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar user={owner} />
                    <div>
                      <h3 className="text-sm font-bold text-stone-900">{rep.title}</h3>
                      <p className="text-xs text-stone-500">
                        {owner?.name} • Submitted {formatShortDate(rep.submitted_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 no-print">
                    <Pill
                      className={
                        rep.status === 'Reviewed'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-sky-50 text-sky-800 border-sky-200'
                      }
                    >
                      {rep.status}
                    </Pill>
                    <button
                      onClick={() => openEdit(rep)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#DFD5C8] text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                    >
                      {isDirector ? 'Review' : owner?.email === currentUser.email ? 'Edit' : 'View'}
                    </button>
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {rep.items.map((it) => (
                      <div
                        key={it.label}
                        className="p-3 rounded-xl bg-[#FCF9F4] border border-[#EFE8DC]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-semibold text-stone-600">{it.label}</p>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              it.status === 'Issue'
                                ? 'bg-rose-100 text-rose-700'
                                : it.status === 'Watch'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {it.status}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-stone-900 mt-1">{it.value || '—'}</p>
                        {it.note && <p className="text-[11px] text-stone-500 mt-0.5">{it.note}</p>}
                      </div>
                    ))}
                  </div>

                  {rep.summary && (
                    <p className="text-xs text-stone-700 leading-relaxed">
                      <span className="font-semibold text-stone-900">Summary:</span> {rep.summary}
                    </p>
                  )}

                  {rep.proof_name && (
                    <div className="text-xs">
                      {rep.proof_url && isSafeProofUrl(rep.proof_url) ? (
                        <a
                          href={rep.proof_url}
                          download={rep.proof_name}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 text-[#3D0603] font-semibold underline"
                        >
                          <Paperclip className="w-3.5 h-3.5" /> {rep.proof_name}
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-stone-600">
                          <Paperclip className="w-3.5 h-3.5" /> {rep.proof_name}
                        </span>
                      )}
                    </div>
                  )}

                  {rep.reviewer_comment && (
                    <div className="p-3 rounded-xl bg-[#FCF7F1] border border-[#F2DFC2] text-xs text-stone-800">
                      <span className="font-bold text-[#3D0603]">Director Note:</span>{' '}
                      {rep.reviewer_comment}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Report Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? title : `Submit ${cadence === 'weekly' ? 'Weekly' : 'Monthly'} Report`}
        subtitle={formatPeriodLabel(cadence, periodKey)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={(e) => handleSave(e, false)} className="space-y-4">
          {isLockedReviewed && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              This report has been reviewed by the Director and is locked from further edits.
            </div>
          )}
          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {items.map((it, idx) => (
              <div
                key={it.label}
                className="p-3 rounded-xl bg-[#FCF9F4] border border-[#EFE8DC] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <div className="sm:col-span-4">
                  <p className="text-xs font-semibold text-stone-800">{it.label}</p>
                </div>
                <div className="sm:col-span-3">
                  <input
                    disabled={!canEdit}
                    value={it.value}
                    onChange={(e) => updateItem(idx, { value: e.target.value })}
                    placeholder="Metric / figure"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DFD5C8] bg-white text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <select
                    disabled={!canEdit}
                    value={it.status}
                    onChange={(e) =>
                      updateItem(idx, {
                        status: e.target.value as ReportFieldItem['status'],
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-lg border border-[#DFD5C8] bg-white text-xs"
                  >
                    <option value="On Track">On Track</option>
                    <option value="Watch">Watch</option>
                    <option value="Issue">Issue</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    disabled={!canEdit}
                    value={it.note}
                    onChange={(e) => updateItem(idx, { note: e.target.value })}
                    placeholder="Short note"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DFD5C8] bg-white text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Executive Summary
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Highlights, risks, and support needed..."
              className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-[#FCF9F4] border border-[#EAE2D8]">
            {canEdit && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#DFD5C8] text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Attach Report File'}
                <input type="file" className="hidden" onChange={handleUpload} />
              </label>
            )}
            <span className="text-xs text-stone-600">{proofName || 'No file attached'}</span>
          </div>

          {isDirector && (
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Director Review Comment
              </label>
              <textarea
                rows={2}
                value={reviewerComment}
                onChange={(e) => setReviewerComment(e.target.value)}
                placeholder="Feedback on submitted report..."
                className="w-full px-3 py-2 rounded-xl border border-[#DFD5C8] text-sm"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#EFE8DE]">
            {formError && (
              <p className="text-xs text-rose-600 mr-auto self-center">{formError}</p>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
            >
              Close
            </button>
            {isDirector && editing && (
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleSave(e, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Mark Reviewed
              </button>
            )}
            {canEdit && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#3D0603] hover:bg-[#2A0402] text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Report'}
              </button>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
};
