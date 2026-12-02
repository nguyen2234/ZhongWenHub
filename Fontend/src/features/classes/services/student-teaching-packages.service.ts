import { httpClient } from '../../../core/api/client/http-client';
import type {
  TeachingPackageDto,
  TeachingPackageEnrollmentDto,
} from '../../../management/teacher/services/teaching-package.service';

export interface StudentPackageEnrollmentPayload {
  note?: string;
}

export const studentTeachingPackagesService = {
  listPublished(): Promise<TeachingPackageDto[]> {
    return httpClient.get<TeachingPackageDto[]>('/teaching-packages');
  },

  getPublished(packageId: string): Promise<TeachingPackageDto> {
    return httpClient.get<TeachingPackageDto>(`/teaching-packages/${encodeURIComponent(packageId)}`);
  },

  listMyEnrollments(): Promise<TeachingPackageEnrollmentDto[]> {
    return httpClient.get<TeachingPackageEnrollmentDto[]>('/teaching-packages/my-enrollments');
  },

  enroll(packageId: string, payload: StudentPackageEnrollmentPayload = {}): Promise<TeachingPackageEnrollmentDto> {
    return httpClient.post<TeachingPackageEnrollmentDto>(
      `/teaching-packages/${encodeURIComponent(packageId)}/enroll`,
      { note: payload.note?.trim() || null },
    );
  },
};

export const isEnrollmentPendingOrApproved = (enrollment?: TeachingPackageEnrollmentDto | null) =>
  enrollment?.status === 'PENDING' || enrollment?.status === 'APPROVED';

export const findActivePackageEnrollment = (
  enrollments: TeachingPackageEnrollmentDto[],
  packageId: string,
) => enrollments.find((item) => item.packageId === packageId && isEnrollmentPendingOrApproved(item)) ?? null;
