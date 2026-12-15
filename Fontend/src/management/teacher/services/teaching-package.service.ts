import { httpClient } from '../../../core/api/client/http-client';

export interface TeachingPackageAssignmentTemplate {
  title: string;
  description: string;
  durationMinutes: number;
  passScore: number;
  questionIds: string[];
}

export interface TeachingPackageDto {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  description: string;
  hskLevelId: string;
  courseId?: string | null;
  courseTitle?: string | null;
  linkedClassId?: string | null;
  linkedClassName?: string | null;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'REJECTED' | 'PUBLISHED' | 'ARCHIVED';
  version: number;
  feeVnd: number;
  totalSessions: number;
  scheduleSummary: string;
  capacity: number;
  startDate?: string | null;
  endDate?: string | null;
  assignmentTemplates: TeachingPackageAssignmentTemplate[];
  createdAt: string;
  updatedAt?: string | null;
  submittedForApprovalAt?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
}

export interface CreateTeachingPackagePayload {
  title: string;
  description?: string;
  hskLevelId: string;
  courseId?: string | null;
  feeVnd?: number;
  totalSessions?: number;
  scheduleSummary?: string;
  capacity?: number;
  startDate?: string | null;
  endDate?: string | null;
  assignmentTemplates?: TeachingPackageAssignmentTemplate[];
}

export interface TeachingPackageEnrollmentDto {
  id: string;
  packageId: string;
  packageTitle: string;
  feeVnd: number;
  totalSessions: number;
  scheduleSummary: string;
  teacherId: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  targetClassId?: string | null;
  targetClassName?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  studentNote?: string | null;
  teacherNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export const teachingPackageService = {
  getMyPackages(): Promise<TeachingPackageDto[]> {
    return httpClient.get<TeachingPackageDto[]>('/teacher/packages');
  },

  createPackage(payload: CreateTeachingPackagePayload): Promise<TeachingPackageDto> {
    return httpClient.post<TeachingPackageDto>('/teacher/packages', payload);
  },

  updatePackage(packageId: string, payload: CreateTeachingPackagePayload): Promise<TeachingPackageDto> {
    return httpClient.put<TeachingPackageDto>(`/teacher/packages/${encodeURIComponent(packageId)}`, payload);
  },

  submitForApproval(packageId: string): Promise<TeachingPackageDto> {
    return httpClient.post<TeachingPackageDto>(`/teacher/packages/${encodeURIComponent(packageId)}/submit-approval`, {});
  },

  archivePackage(packageId: string): Promise<TeachingPackageDto> {
    return httpClient.post<TeachingPackageDto>(`/teacher/packages/${encodeURIComponent(packageId)}/archive`, {});
  },

  // Student endpoints
  getPublishedPackages(): Promise<TeachingPackageDto[]> {
    return httpClient.get<TeachingPackageDto[]>('/teaching-packages');
  },

  enrollInPackage(packageId: string, note?: string): Promise<TeachingPackageEnrollmentDto> {
    return httpClient.post<TeachingPackageEnrollmentDto>(
      `/teaching-packages/${encodeURIComponent(packageId)}/enroll`,
      { note: note || null }
    );
  },

  getMyEnrollments(): Promise<TeachingPackageEnrollmentDto[]> {
    return httpClient.get<TeachingPackageEnrollmentDto[]>('/teaching-packages/my-enrollments');
  },
};
