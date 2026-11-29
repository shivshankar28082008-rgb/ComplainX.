import React, { useState, useMemo } from 'react';
import {
  HardHat,
  CheckCircle2,
  Clock,
  Wrench,
  ClipboardCheck,
  MapPin,
  Phone,
  Mail,
  Calendar,
  Search,
  RefreshCcw,
  ShieldCheck,
  AlertTriangle,
  Camera,
  Upload,
  FileText,
  X,
  Check,
  XCircle,
  Play,
  Send,
  Lock,
  Loader2,
  Image as ImageIcon,
  History,
  User,
} from 'lucide-react';
import {
  Complaint,
  FieldWorkerUser,
  WorkerAssignmentStatus,
} from '../types';
import { CategoryBadge, StatusBadge, PriorityBadge } from './ComplaintBadges';
import {
  updateComplaintWorkerProgress,
  uploadWorkPhotoToFirebase,
} from '../lib/firebase';

interface FieldWorkerDashboardViewProps {
  workerUser: FieldWorkerUser | null;
  complaints: Complaint[];
  onRefreshFromFirebase: () => void;
  onOpenWorkerLogin: () => void;
  onNotify?: (msg: string) => void;
}

type WorkerFilterTab =
  | 'All'
  | 'Pending'
  | 'Accepted'
  | 'In Progress'
  | 'Completed'
  | 'Rejected';

export const FieldWorkerDashboardView: React.FC<FieldWorkerDashboardViewProps> = ({
  workerUser,
  complaints,
  onRefreshFromFirebase,
  onOpenWorkerLogin,
  onNotify,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTab, setFilterTab] = useState<WorkerFilterTab>('All');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Reject Modal State (reason required)
  const [rejectTarget, setRejectTarget] = useState<Complaint | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  // Work Progress & Completion Report Modal State
  const [workTarget, setWorkTarget] = useState<Complaint | null>(null);
  const [workPerformed, setWorkPerformed] = useState('');
  const [workRemarks, setWorkRemarks] = useState('');
  const [progressPercent, setProgressPercent] = useState<number>(50);
  const [beforePhotoUrl, setBeforePhotoUrl] = useState<string>('');
  const [afterPhotoUrl, setAfterPhotoUrl] = useState<string>('');
  const [isUploadingBefore, setIsUploadingBefore] = useState(false);
  const [isUploadingAfter, setIsUploadingAfter] = useState(false);
  const [workModalError, setWorkModalError] = useState('');
  const [isSavingWork, setIsSavingWork] = useState(false);

  // Enlarged Photo Preview Modal
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; label: string } | null>(null);

  // Security Guard: Only complaints explicitly assigned to this logged-in worker
  const assignedComplaints = useMemo(() => {
    if (!workerUser) return [];
    return (complaints || []).filter(
      (c) =>
        c &&
        c.assignedWorkerId &&
        c.assignedWorkerId.toUpperCase() === workerUser.workerId.toUpperCase()
    );
  }, [complaints, workerUser]);

  // Dashboard Statistics
  const stats = useMemo(() => {
    const total = assignedComplaints.length;
    const pending = assignedComplaints.filter(
      (c) => !c.workerStatus || c.workerStatus === 'Assigned'
    ).length;
    const accepted = assignedComplaints.filter(
      (c) => c.workerStatus === 'Accepted'
    ).length;
    const inProgress = assignedComplaints.filter(
      (c) =>
        c.workerStatus === 'In Progress' ||
        c.workerStatus === 'Changes Requested'
    ).length;
    const completed = assignedComplaints.filter(
      (c) =>
        c.workerStatus === 'Submitted for Review' ||
        c.workerStatus === 'Approved'
    ).length;

    return { total, pending, accepted, inProgress, completed };
  }, [assignedComplaints]);

  // Filtered Assigned Complaints
  const filteredComplaints = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return assignedComplaints.filter((c) => {
      const ws = c.workerStatus || 'Assigned';
      const matchesTab =
        filterTab === 'All' ||
        (filterTab === 'Pending' && ws === 'Assigned') ||
        (filterTab === 'Accepted' && ws === 'Accepted') ||
        (filterTab === 'In Progress' &&
          (ws === 'In Progress' || ws === 'Changes Requested')) ||
        (filterTab === 'Completed' &&
          (ws === 'Submitted for Review' || ws === 'Approved')) ||
        (filterTab === 'Rejected' && ws === 'Rejected');

      const matchesSearch =
        !q ||
        c.complaintId.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q);

      return matchesTab && matchesSearch;
    });
  }, [assignedComplaints, filterTab, searchTerm]);

  // If not logged in as Field Worker, show secure login gate
  if (!workerUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center mx-auto">
            <HardHat className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Field Workers Dashboard
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Authorized municipal field staff access only. Sign in with your Worker ID or registered email to view assigned civic complaints and submit field work reports.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenWorkerLogin}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-md transition-all cursor-pointer"
          >
            <HardHat className="w-4 h-4" />
            <span>Sign In as Field Worker</span>
          </button>
        </div>
      </div>
    );
  }

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  // Worker Status Badge Helper
  const renderWorkerStatusBadge = (status?: WorkerAssignmentStatus) => {
    const ws = status || 'Assigned';
    const styles: Record<string, string> = {
      Assigned: 'bg-amber-50 text-amber-800 border-amber-200',
      Accepted: 'bg-cyan-50 text-cyan-800 border-cyan-200',
      Rejected: 'bg-rose-50 text-rose-800 border-rose-200',
      'In Progress': 'bg-blue-50 text-blue-800 border-blue-200',
      'Submitted for Review': 'bg-indigo-50 text-indigo-800 border-indigo-200',
      Approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      'Changes Requested': 'bg-orange-50 text-orange-800 border-orange-200',
    };
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
          styles[ws] || 'bg-slate-100 text-slate-700 border-slate-200'
        }`}
      >
        <span>Worker: {ws}</span>
      </span>
    );
  };

  // Action: Accept Complaint
  const handleAcceptComplaint = async (c: Complaint) => {
    setActionLoadingId(c.complaintId);
    try {
      const now = new Date().toISOString();
      await updateComplaintWorkerProgress({
        complaintId: c.complaintId,
        workerId: workerUser.workerId,
        workerName: workerUser.name,
        updates: {
          workerStatus: 'Accepted',
          workerAcceptedAt: now,
          workerProgressPercent: c.workerProgressPercent || 10,
        },
        logAction: 'Field Worker accepted assignment',
        logStatus: 'Accepted',
        logRemarks: `Accepted by ${workerUser.name} (${workerUser.workerId})`,
      });
      notify(`Complaint #${c.complaintId} accepted.`);
    } catch (err: any) {
      notify(err?.message || 'Could not accept complaint.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Action: Reject Complaint (Reason Required)
  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setRejectError('Please provide a valid reason for rejecting this assignment.');
      return;
    }
    setActionLoadingId(rejectTarget.complaintId);
    try {
      const now = new Date().toISOString();
      await updateComplaintWorkerProgress({
        complaintId: rejectTarget.complaintId,
        workerId: workerUser.workerId,
        workerName: workerUser.name,
        updates: {
          workerStatus: 'Rejected',
          workerRejectedAt: now,
          workerRejectionReason: rejectReason.trim(),
        },
        logAction: 'Field Worker rejected assignment',
        logStatus: 'Rejected',
        logRemarks: rejectReason.trim(),
      });
      notify(`Assignment #${rejectTarget.complaintId} rejected with reason recorded.`);
      setRejectTarget(null);
      setRejectReason('');
      setRejectError('');
    } catch (err: any) {
      setRejectError(err?.message || 'Failed to reject assignment.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Action: Start Work
  const handleStartWork = async (c: Complaint) => {
    setActionLoadingId(c.complaintId);
    try {
      const now = new Date().toISOString();
      await updateComplaintWorkerProgress({
        complaintId: c.complaintId,
        workerId: workerUser.workerId,
        workerName: workerUser.name,
        updates: {
          workerStatus: 'In Progress',
          workerStartedAt: c.workerStartedAt || now,
          workerProgressPercent: Math.max(c.workerProgressPercent || 0, 25),
          // Advance Pending -> In Progress, never Resolved
          ...(c.status === 'Pending' ? { status: 'In Progress' } : {}),
        },
        logAction: 'Field Worker started site work',
        logStatus: 'In Progress',
        logRemarks: `On-site repair initiated by ${workerUser.name}.`,
      });
      notify(`Work started on Complaint #${c.complaintId}.`);
    } catch (err: any) {
      notify(err?.message || 'Failed to start work.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Open Work Progress / Report Modal
  const openWorkModal = (c: Complaint) => {
    setWorkTarget(c);
    setWorkPerformed(c.workerWorkPerformed || '');
    setWorkRemarks(c.workerRemarks || '');
    setProgressPercent(c.workerProgressPercent || 50);
    setBeforePhotoUrl(c.beforeWorkPhotoUrl || '');
    setAfterPhotoUrl(c.afterWorkPhotoUrl || '');
    setWorkModalError('');
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'before' | 'after'
  ) => {
    const file = e.target.files?.[0];
    if (!file || !workTarget) return;

    setWorkModalError('');
    if (type === 'before') setIsUploadingBefore(true);
    else setIsUploadingAfter(true);

    try {
      const url = await uploadWorkPhotoToFirebase(workTarget.complaintId, type, file);
      if (type === 'before') setBeforePhotoUrl(url);
      else setAfterPhotoUrl(url);
    } catch (err: any) {
      setWorkModalError(err?.message || `Failed to upload ${type} photo.`);
    } finally {
      if (type === 'before') setIsUploadingBefore(false);
      else setIsUploadingAfter(false);
    }
  };

  const handleSaveWorkUpdate = async (submitForReview: boolean) => {
    if (!workTarget) return;
    setWorkModalError('');

    if (!workPerformed.trim()) {
      setWorkModalError('Please describe the work performed.');
      return;
    }
    if (submitForReview && !workRemarks.trim()) {
      setWorkModalError('Please add final work remarks before submitting your work report.');
      return;
    }

    setIsSavingWork(true);
    try {
      const now = new Date().toISOString();
      const nextWorkerStatus: WorkerAssignmentStatus = submitForReview
        ? 'Submitted for Review'
        : 'In Progress';

      await updateComplaintWorkerProgress({
        complaintId: workTarget.complaintId,
        workerId: workerUser.workerId,
        workerName: workerUser.name,
        updates: {
          workerStatus: nextWorkerStatus,
          workerStartedAt: workTarget.workerStartedAt || now,
          workerWorkPerformed: workPerformed.trim(),
          workerRemarks: workRemarks.trim(),
          workerProgressPercent: submitForReview ? 100 : progressPercent,
          beforeWorkPhotoUrl: beforePhotoUrl || undefined,
          afterWorkPhotoUrl: afterPhotoUrl || undefined,
          ...(workTarget.status === 'Pending' ? { status: 'In Progress' } : {}),
          ...(submitForReview
            ? {
                workerCompletedAt: now,
                workerReportSubmittedAt: now,
                officialReviewStatus: 'Pending Review',
              }
            : {}),
        },
        logAction: submitForReview
          ? 'Submitted completed work report for Official approval'
          : `Updated field work progress (${progressPercent}%)`,
        logStatus: nextWorkerStatus,
        logRemarks: `${workPerformed.trim()}${workRemarks.trim() ? ` — ${workRemarks.trim()}` : ''}`,
      });

      notify(
        submitForReview
          ? `Work report for #${workTarget.complaintId} submitted to Official for review.`
          : `Progress updated for #${workTarget.complaintId}.`
      );
      setWorkTarget(null);
    } catch (err: any) {
      setWorkModalError(err?.message || 'Failed to save work update.');
    } finally {
      setIsSavingWork(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Field Worker Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-teal-900/50 relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-400/20 text-teal-200 text-xs font-bold border border-teal-400/30 uppercase tracking-wider">
                <HardHat className="w-3.5 h-3.5 text-teal-300" />
                <span>Municipal Field Operations</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-500/30">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>Account: {workerUser.status}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800/80 text-slate-300 text-xs font-medium border border-slate-700">
                <span>Firestore Live Sync</span>
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight">
                {workerUser.department}
              </h1>
              <p className="text-sm sm:text-base text-teal-100 mt-1 font-medium">
                Field Worker: <strong className="text-white">{workerUser.name}</strong> • Worker ID:{' '}
                <code className="bg-teal-900/80 px-2 py-0.5 rounded text-amber-300 font-mono text-xs">
                  {workerUser.workerId}
                </code>
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-teal-200/90 mt-1.5">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>Assigned Area: {workerUser.assignedArea}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-teal-300" />
                  <span>{workerUser.phone}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-teal-300" />
                  <span>{workerUser.email}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRefreshFromFirebase}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-800/70 hover:bg-teal-700 text-white text-xs font-semibold border border-teal-600/50 shadow-xs transition-all cursor-pointer"
            >
              <RefreshCcw className="w-3.5 h-3.5 text-teal-200" />
              <span>Sync Assignments</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dashboard Statistics (5 KPI Cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Total Assigned
            </span>
            <ClipboardCheck className="w-4 h-4 text-slate-400" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {stats.total}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">Dispatched tasks</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-amber-200 shadow-xs flex flex-col justify-between bg-amber-50/20">
          <div className="flex items-center justify-between text-amber-600 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">
              Pending
            </span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-amber-600 font-mono">
              {stats.pending}
            </div>
            <p className="text-[11px] text-amber-700 mt-0.5 font-medium">Awaiting response</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-cyan-200 shadow-xs flex flex-col justify-between bg-cyan-50/20">
          <div className="flex items-center justify-between text-cyan-700 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">
              Accepted
            </span>
            <CheckCircle2 className="w-4 h-4 text-cyan-600" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-cyan-700 font-mono">
              {stats.accepted}
            </div>
            <p className="text-[11px] text-cyan-700 mt-0.5 font-medium">Ready to start</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-blue-200 shadow-xs flex flex-col justify-between bg-blue-50/20">
          <div className="flex items-center justify-between text-blue-600 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">
              Work In Progress
            </span>
            <Wrench className="w-4 h-4 text-blue-500" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-blue-700 font-mono">
              {stats.inProgress}
            </div>
            <p className="text-[11px] text-blue-700 mt-0.5 font-medium">Active on-site</p>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-emerald-200 shadow-xs flex flex-col justify-between bg-emerald-50/20 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-emerald-600 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">
              Completed Work
            </span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-600 font-mono">
              {stats.completed}
            </div>
            <p className="text-[11px] text-emerald-700 mt-0.5 font-medium">Submitted / Approved</p>
          </div>
        </div>
      </div>

      {/* Main Assigned Complaints Workspace */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50/70 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                My Assigned Complaints ({assignedComplaints.length})
              </h2>
              <p className="text-xs text-slate-500">
                Complaints dispatched to {workerUser.name} ({workerUser.workerId}). Note: Only Municipal Officials can mark a complaint as officially Resolved.
              </p>
            </div>

            <div className="relative w-full md:w-80">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search ID, location, citizen..."
                className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['All', 'Pending', 'Accepted', 'In Progress', 'Completed', 'Rejected'] as WorkerFilterTab[]).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterTab(tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all cursor-pointer ${
                    filterTab === tab
                      ? 'bg-teal-800 text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab}
                </button>
              )
            )}
          </div>
        </div>

        {/* Complaint Cards List */}
        <div className="p-4 sm:p-6">
          {filteredComplaints.length === 0 ? (
            <div className="text-center py-14 px-4 bg-slate-50/70 rounded-2xl border border-dashed border-slate-300">
              <HardHat className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-800">
                No Assigned Complaints Found
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {assignedComplaints.length === 0
                  ? 'You currently have no complaints assigned to your Worker ID. When a Municipal Official assigns a complaint to you, it will appear here automatically in real time.'
                  : 'No assigned complaints match your current search or filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredComplaints.map((c) => {
                const ws: WorkerAssignmentStatus = c.workerStatus || 'Assigned';
                const isContactAuthorized =
                  ws === 'Accepted' ||
                  ws === 'In Progress' ||
                  ws === 'Submitted for Review' ||
                  ws === 'Approved' ||
                  ws === 'Changes Requested';
                const isBusy = actionLoadingId === c.complaintId;

                return (
                  <div
                    key={c.complaintId}
                    className="bg-white rounded-2xl border border-slate-200 hover:border-teal-300 hover:shadow-md transition-all p-5 sm:p-6 space-y-4"
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs sm:text-sm font-bold text-teal-900 bg-teal-50 px-3 py-1 rounded-md border border-teal-200">
                          #{c.complaintId}
                        </span>
                        <CategoryBadge category={c.category} size="sm" />
                        <PriorityBadge priority={c.priority} size="sm" />
                        <StatusBadge status={c.status} size="sm" />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {renderWorkerStatusBadge(c.workerStatus)}
                        {c.assignedAt && (
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>Assigned: {new Date(c.assignedAt).toLocaleString()}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Body Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                      {/* Left Column: Citizen & Location Info */}
                      <div className="bg-slate-50/80 rounded-xl p-4 border border-slate-200/80 space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-800 font-bold text-xs flex items-center justify-center">
                              <User className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-900">
                                {c.name}
                              </div>
                              <div className="text-[10px] text-slate-500 font-semibold uppercase">
                                Citizen Complainant
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Authorized Citizen Contact Details */}
                        <div className="space-y-2 text-xs">
                          {isContactAuthorized ? (
                            <>
                              <div className="flex items-center justify-between text-slate-700">
                                <span className="text-slate-500 flex items-center gap-1">
                                  <Phone className="w-3 h-3" />
                                  <span>Phone:</span>
                                </span>
                                <a
                                  href={`tel:${c.phone}`}
                                  className="font-mono font-bold text-blue-700 hover:underline"
                                >
                                  {c.phone}
                                </a>
                              </div>
                              {c.email && (
                                <div className="flex items-center justify-between text-slate-700 gap-2">
                                  <span className="text-slate-500 flex items-center gap-1 shrink-0">
                                    <Mail className="w-3 h-3" />
                                    <span>Email:</span>
                                  </span>
                                  <a
                                    href={`mailto:${c.email}`}
                                    className="font-mono text-[11px] text-blue-700 hover:underline truncate"
                                  >
                                    {c.email}
                                  </a>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
                              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                              <span>
                                Citizen contact details are protected. <strong>Accept</strong> this complaint to unlock authorized field contact details.
                              </span>
                            </div>
                          )}

                          <div className="flex items-start gap-1.5 pt-1.5 border-t border-slate-200/60 text-slate-700">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                            <div className="text-[11px] leading-snug">
                              <span className="font-semibold text-slate-800">Location: </span>
                              <span>{c.location}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right Columns: Complaint Details, Official Instructions & Progress */}
                      <div className="lg:col-span-2 space-y-3">
                        <div>
                          <h3 className="text-base font-bold text-slate-900 mb-1">
                            {c.title}
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed bg-slate-50/60 p-3 rounded-xl border border-slate-100">
                            {c.description}
                          </p>
                        </div>

                        {/* Official Instructions */}
                        <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-indigo-900 font-bold">
                            <span className="flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Official Instructions</span>
                            </span>
                            {c.assignedByOfficialName && (
                              <span className="text-[11px] font-medium text-indigo-700">
                                Dispatched by {c.assignedByOfficialName} ({c.assignedByOfficialId})
                              </span>
                            )}
                          </div>
                          <p className="text-indigo-900/90">
                            {c.officialInstructions || 'Inspect site location, document condition with Before/After photos, and submit work completion report.'}
                          </p>
                        </div>

                        {/* Rejection Reason Banner */}
                        {ws === 'Rejected' && c.workerRejectionReason && (
                          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                            <strong className="block">Rejection Reason Recorded:</strong>
                            <span>{c.workerRejectionReason}</span>
                          </div>
                        )}

                        {/* Official Review Feedback Banner */}
                        {c.officialReviewStatus && (
                          <div
                            className={`p-3 rounded-xl border text-xs ${
                              c.officialReviewStatus === 'Approved'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-orange-50 border-orange-200 text-orange-900'
                            }`}
                          >
                            <div className="font-bold flex items-center justify-between">
                              <span>Official Review: {c.officialReviewStatus}</span>
                              {c.officialReviewedAt && (
                                <span className="text-[10px] opacity-80">
                                  {new Date(c.officialReviewedAt).toLocaleString()}
                                </span>
                              )}
                            </div>
                            {c.officialReviewNotes && (
                              <p className="mt-1">{c.officialReviewNotes}</p>
                            )}
                          </div>
                        )}

                        {/* Worker Progress & Photos Summary */}
                        {(c.workerWorkPerformed ||
                          c.workerRemarks ||
                          c.beforeWorkPhotoUrl ||
                          c.afterWorkPhotoUrl ||
                          typeof c.workerProgressPercent === 'number') && (
                          <div className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-200 space-y-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-teal-900">
                                Field Work Progress Report
                              </span>
                              <span className="font-mono font-bold text-teal-800">
                                {c.workerProgressPercent ?? 0}%
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-teal-100 overflow-hidden">
                              <div
                                className="h-full bg-teal-600 transition-all duration-300"
                                style={{ width: `${c.workerProgressPercent ?? 0}%` }}
                              />
                            </div>
                            {c.workerWorkPerformed && (
                              <div>
                                <span className="font-semibold text-slate-700">Work Performed: </span>
                                <span className="text-slate-700">{c.workerWorkPerformed}</span>
                              </div>
                            )}
                            {c.workerRemarks && (
                              <div>
                                <span className="font-semibold text-slate-700">Remarks: </span>
                                <span className="text-slate-600 italic">"{c.workerRemarks}"</span>
                              </div>
                            )}

                            {(c.beforeWorkPhotoUrl || c.afterWorkPhotoUrl) && (
                              <div className="grid grid-cols-2 gap-3 pt-1">
                                {c.beforeWorkPhotoUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewPhoto({
                                        url: c.beforeWorkPhotoUrl!,
                                        label: `Before Work — #${c.complaintId}`,
                                      })
                                    }
                                    className="text-left group cursor-pointer"
                                  >
                                    <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      Before Work Photo
                                    </span>
                                    <img
                                      src={c.beforeWorkPhotoUrl}
                                      alt="Before work"
                                      className="w-full h-24 object-cover rounded-lg border border-slate-200 group-hover:opacity-90"
                                    />
                                  </button>
                                )}
                                {c.afterWorkPhotoUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewPhoto({
                                        url: c.afterWorkPhotoUrl!,
                                        label: `After Work — #${c.complaintId}`,
                                      })
                                    }
                                    className="text-left group cursor-pointer"
                                  >
                                    <span className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      After Work Photo
                                    </span>
                                    <img
                                      src={c.afterWorkPhotoUrl}
                                      alt="After work"
                                      className="w-full h-24 object-cover rounded-lg border border-slate-200 group-hover:opacity-90"
                                    />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Update Logs */}
                        {Array.isArray(c.workerUpdateLogs) && c.workerUpdateLogs.length > 0 && (
                          <div className="pt-1">
                            <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mb-1.5">
                              <History className="w-3 h-3" />
                              <span>Recent Activity Log</span>
                            </div>
                            <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                              {c.workerUpdateLogs.slice(0, 4).map((log) => (
                                <div
                                  key={log.id}
                                  className="text-[11px] text-slate-600 flex items-start justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100"
                                >
                                  <span>
                                    <strong className="text-slate-800">{log.action}</strong>
                                    {log.remarks ? ` — ${log.remarks}` : ''}
                                  </span>
                                  <span className="text-[10px] text-slate-400 shrink-0">
                                    {new Date(log.timestamp).toLocaleString()}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Worker Action Toolbar */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {ws === 'Assigned' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAcceptComplaint(c)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Accept Complaint</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRejectTarget(c);
                                setRejectReason('');
                                setRejectError('');
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject Complaint</span>
                            </button>
                          </>
                        )}

                        {(ws === 'Accepted' || ws === 'Changes Requested') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleStartWork(c)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Start Work</span>
                          </button>
                        )}

                        {(ws === 'Accepted' ||
                          ws === 'In Progress' ||
                          ws === 'Changes Requested' ||
                          ws === 'Submitted for Review') && (
                          <button
                            type="button"
                            disabled={isBusy || c.status === 'Resolved'}
                            onClick={() => openWorkModal(c)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>
                              {ws === 'Submitted for Review'
                                ? 'Edit Report / Photos'
                                : 'Update Progress & Work Report'}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-400 font-medium">
                        {c.status === 'Resolved'
                          ? 'Officially Resolved by Municipal Official'
                          : 'Final closure requires Official verification'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* REJECT ASSIGNMENT MODAL (REASON REQUIRED) */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Reject Assignment #{rejectTarget.complaintId}
                  </h3>
                  <p className="text-xs text-slate-500">
                    A mandatory reason will be sent to the Municipal Official.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {rejectError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {rejectError}
              </div>
            )}

            <form onSubmit={handleRejectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rejection Reason *
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Outside my assigned zone / Specialized electrical equipment required..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoadingId === rejectTarget.complaintId}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WORK PROGRESS & COMPLETION REPORT MODAL */}
      {workTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-xl w-full p-6 space-y-5 my-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-teal-50 text-teal-700">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Field Work Progress & Report
                  </h3>
                  <p className="text-xs text-slate-500">
                    #{workTarget.complaintId} • {workTarget.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWorkTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {workModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{workModalError}</span>
              </div>
            )}

            <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
              {/* Progress Percentage */}
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
                  <span>Work Completion Progress</span>
                  <span className="font-mono text-teal-700">{progressPercent}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={progressPercent}
                  onChange={(e) => setProgressPercent(Number(e.target.value))}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>10% Inspected</span>
                  <span>50% Halfway</span>
                  <span>100% Completed</span>
                </div>
              </div>

              {/* Work Performed */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Work Performed *
                </label>
                <input
                  type="text"
                  value={workPerformed}
                  onChange={(e) => setWorkPerformed(e.target.value)}
                  placeholder="e.g. Excavated damaged joint, replaced 4-inch PVC coupling, pressure tested line."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Work Remarks */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Field Worker Remarks
                </label>
                <textarea
                  rows={3}
                  value={workRemarks}
                  onChange={(e) => setWorkRemarks(e.target.value)}
                  placeholder="Add observations, materials used, or notes for the Municipal Official..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {/* Before & After Photos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Before Work Photo
                  </label>
                  {beforePhotoUrl && (
                    <img
                      src={beforePhotoUrl}
                      alt="Before work preview"
                      className="w-full h-28 object-cover rounded-lg border border-slate-200"
                    />
                  )}
                  <label className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer">
                    {isUploadingBefore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-teal-600" />
                        <span>{beforePhotoUrl ? 'Replace Before Photo' : 'Upload Before Photo'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoUpload(e, 'before')}
                      className="hidden"
                      disabled={isUploadingBefore}
                    />
                  </label>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    After Work Photo
                  </label>
                  {afterPhotoUrl && (
                    <img
                      src={afterPhotoUrl}
                      alt="After work preview"
                      className="w-full h-28 object-cover rounded-lg border border-slate-200"
                    />
                  )}
                  <label className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer">
                    {isUploadingAfter ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{afterPhotoUrl ? 'Replace After Photo' : 'Upload After Photo'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoUpload(e, 'after')}
                      className="hidden"
                      disabled={isUploadingAfter}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setWorkTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isSavingWork || isUploadingBefore || isUploadingAfter}
                  onClick={() => handleSaveWorkUpdate(false)}
                  className="px-4 py-2 text-xs font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Save Progress Update</span>
                </button>

                <button
                  type="button"
                  disabled={isSavingWork || isUploadingBefore || isUploadingAfter}
                  onClick={() => handleSaveWorkUpdate(true)}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSavingWork ? 'Submitting...' : 'Submit Work Report'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULL PHOTO PREVIEW MODAL */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">{previewPhoto.label}</span>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.label}
              className="w-full max-h-[75vh] object-contain rounded-xl bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};
