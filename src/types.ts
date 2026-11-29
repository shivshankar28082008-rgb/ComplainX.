export type ComplaintCategory =
  | 'Water'
  | 'Sanitation'
  | 'Electricity'
  | 'Road'
  | 'Street Light'
  | 'Other';

export type ComplaintPriority = 'Low' | 'Medium' | 'High';

export type ComplaintStatus = 'Pending' | 'In Progress' | 'Resolved';

export type WorkerAssignmentStatus =
  | 'Assigned'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Submitted for Review'
  | 'Approved'
  | 'Changes Requested';

export interface WorkerUpdateLog {
  id: string;
  action: string;
  status: string;
  remarks?: string;
  updatedBy: string;
  updatedByRole: 'worker' | 'official';
  timestamp: string;
}

export interface Complaint {
  complaintId: string;
  name: string;
  email: string;
  phone: string;
  category: ComplaintCategory;
  title: string;
  description: string;
  location: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  date: string;
  lastUpdated?: string;
  adminNotes?: string;
  assignedOfficer?: string;
  resolutionRemark?: string;

  // Field Worker Assignment & Progress Fields
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  assignedWorkerPhone?: string;
  assignedWorkerDepartment?: string;
  assignedByOfficialId?: string;
  assignedByOfficialName?: string;
  assignedAt?: string;
  officialInstructions?: string;
  workerStatus?: WorkerAssignmentStatus;
  workerAcceptedAt?: string;
  workerRejectedAt?: string;
  workerRejectionReason?: string;
  workerStartedAt?: string;
  workerCompletedAt?: string;
  workerRemarks?: string;
  workerWorkPerformed?: string;
  workerProgressPercent?: number;
  beforeWorkPhotoUrl?: string;
  afterWorkPhotoUrl?: string;
  workerReportSubmittedAt?: string;
  officialReviewStatus?: 'Pending Review' | 'Approved' | 'Rejected';
  officialReviewNotes?: string;
  officialReviewedAt?: string;
  officialReviewedBy?: string;
  workerUpdateLogs?: WorkerUpdateLog[];
}

export interface ComplaintFormData {
  name: string;
  email: string;
  phone: string;
  category: ComplaintCategory | '';
  title: string;
  description: string;
  location: string;
  priority: ComplaintPriority;
}

export interface FormErrors {
  name?: string;
  email?: string;
  phone?: string;
  category?: string;
  title?: string;
  description?: string;
  location?: string;
  priority?: string;
}

export type ActiveTab =
  | 'home'
  | 'submit'
  | 'track'
  | 'complaints'
  | 'about'
  | 'official_dashboard'
  | 'worker_dashboard';

export type UserRole = 'consumer' | 'official' | 'worker';

export interface ConsumerUser {
  role: 'consumer';
  consumerId: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  wardNo?: string;
}

export interface OfficialUser {
  role: 'official';
  officialId: string;
  name: string;
  govtEmail?: string;
  designation: string;
  department: string;
  badgeNumber: string;
  jurisdiction: string;
}

export interface FieldWorkerUser {
  role: 'worker';
  workerId: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  assignedArea: string;
  status: 'Active' | 'Inactive';
  uid?: string;
}

export interface FieldWorkerAccount {
  id: string;
  workerId: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  assignedArea: string;
  status: 'Active' | 'Inactive';
  uid?: string;
  passwordHash?: string;
  createdAt: string;
  createdBy?: string;
}

export interface OfficialAccount {
  id: string;
  officialId: string;
  govtEmail: string;
  name: string;
  designation: string;
  department: string;
  badgeNumber: string;
  jurisdiction: string;
  pin: string;
  createdAt: string;
  createdBy?: string;
  isActive: boolean;
}

export interface DeveloperSession {
  isDeveloper: boolean;
  email: string;
  authenticatedAt: string;
}

export type AuthUser = ConsumerUser | OfficialUser | FieldWorkerUser;
