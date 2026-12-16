import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { ManagementLayout } from '../../layouts/ManagementLayout';
import { AdminDashboardPage } from '../../management/admin/pages/AdminDashboardPage';
import { AdminOperationsPage } from '../../management/admin/pages/AdminOperationsPage';
import { AdminTeachingPackagesView } from '../../management/admin/pages/operations/AdminTeachingPackagesView';
import {
  TeacherDashboardPage,
  TeacherClassDetailPage,
  TeacherAssignmentsPage,
} from '../../management/teacher';
import { TeacherPackagesPage } from '../../management/teacher/pages/TeacherPackagesPage';
import { TeacherVietQrRevenuePage } from '../../management/teacher/pages/TeacherVietQrRevenuePage';
import { TeacherCalendarPage } from '../../management/teacher/pages/TeacherCalendarPage';
import { TeacherStudentsPage } from '../../management/teacher/pages/TeacherStudentsPage';
import { TeacherStudentDetailPage } from '../../management/teacher/pages/TeacherStudentDetailPage';
import { TeacherLessonsPage } from '../../management/teacher/pages/TeacherLessonsPage';
import { TeacherCurriculaPage } from '../../management/teacher/pages/TeacherCurriculaPage';
import { TeacherGradingPage } from '../../management/teacher/pages/TeacherGradingPage';
import { TeacherAIAnalyticsPage } from '../../management/teacher/pages/TeacherAIAnalyticsPage';
import { TeacherSupportPage } from '../../management/teacher/pages/TeacherSupportPage';
import { TeacherSettingsPage } from '../../management/teacher/pages/TeacherSettingsPage';

import {
  AdminUsersPage,
  AdminUserDetailPage,
  AdminUserEditPage,
} from '../../management/admin/users';
import { AdminWalletPage } from '../../management/admin/users/pages/AdminWalletPage';
import { AdminVietQrPaymentsPage } from '../../management/admin/pages/AdminVietQrPaymentsPage';
import { AdminTeachersPage } from '../../management/admin/teachers/pages/AdminTeachersPage';
import { AdminRolesPage } from '../../management/admin/roles/pages/AdminRolesPage';
import { AdminHskRepositoryPage } from '../../management/admin/content/pages/AdminHskRepositoryPage';
import { AdminCurriculumPage } from '../../management/admin/content/pages/AdminCurriculumPage';
import { AdminLessonEditorPage } from '../../management/admin/content/pages/AdminLessonEditorPage';
import { AdminGrammarManagementPage } from '../../management/admin/content/pages/AdminGrammarManagementPage';
import { AdminExerciseBankPage } from '../../management/admin/content/pages/AdminExerciseBankPage';
import { AdminExamRepositoryPage } from '../../management/admin/content/pages/AdminExamRepositoryPage';
import { ContentManagerDashboardPage } from '../../management/content-manager/pages/ContentManagerDashboardPage';
import { ContentModerationPage } from '../../management/content-manager/pages/ContentModerationPage';
import { ContentIssuesPage } from '../../management/content-manager/pages/ContentIssuesPage';
import { ContentQualityMetricsPage } from '../../management/content-manager/pages/ContentQualityMetricsPage';
import { VideoManagementPage } from '../../management/content-manager/pages/VideoManagementPage';
import {
  ManagementRouteGuard,
  AdminLegacyContentRedirect,
  AdminLegacyLessonEditorRedirect,
} from '../../management/shared/components';

export const managementRoutes: RouteObject[] = [
  {
    path: '/management',
    element: (
      <ManagementRouteGuard requiredRole={['ADMIN', 'CONTENT_MANAGER', 'TEACHER']}>
        <ManagementLayout />
      </ManagementRouteGuard>
    ),
    children: [
      {
        index: true,
        element: <Navigate to="/management/admin/dashboard" replace />,
      },
      {
        path: 'videos',
        element: <Navigate to="/management/content-manager/videos" replace />,
      },
      {
        path: 'admin',
        children: [
          {
            index: true,
            element: <Navigate to="/management/admin/dashboard" replace />,
          },
          {
            path: 'dashboard',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminDashboardPage />
              </ManagementRouteGuard>
            ),
          },
          // 1. Quản lý người dùng & tổ chức
          {
            path: 'users',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminUsersPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'wallet',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminWalletPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'payments',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminVietQrPaymentsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'users/:id',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminUserDetailPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'users/:id/edit',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminUserEditPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'teachers',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminTeachersPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'roles',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminRolesPage />
              </ManagementRouteGuard>
            ),
          },

          // 2. Trí tuệ nhân tạo (AI)
          {
            path: 'ai-management',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminOperationsPage kind="ai-management" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'ai',
            element: <Navigate to="/management/admin/ai-management" replace />,
          },

          // 3. Vận hành & Hệ thống
          {
            path: 'support-requests',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminOperationsPage kind="support-requests" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'settings',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminOperationsPage kind="settings" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'vip-plans',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminOperationsPage kind="vip-plans" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'teaching-packages',
            element: <Navigate to="/management/content-manager/courses" replace />,
          },
          {
            path: 'system',
            element: <Navigate to="/management/admin/settings" replace />,
          },

          // 4. Safe Redirects for Legacy Content Routes (FE-12 Strict Separation)
          // Validates session permission and redirects safely to /management/content-manager/...
          // Blocks unauthorized escalation attempts (e.g. Student/Support)
          {
            path: 'hsk-repository',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/hsk-repository" />,
          },
          {
            path: 'curriculum',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/curriculum" />,
          },
          {
            path: 'curriculum/lessons/:lessonId/edit',
            element: <AdminLegacyLessonEditorRedirect />,
          },
          {
            path: 'grammar',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/grammar" />,
          },
          {
            path: 'exercises',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/question-bank" />,
          },
          {
            path: 'exams',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/exams" />,
          },
          {
            path: 'videos',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/videos" />,
          },
          {
            path: 'moderation',
            element: <AdminLegacyContentRedirect targetPath="/management/content-manager/moderation" />,
          },

          // Fallback
          {
            path: '*',
            element: <Navigate to="/management/admin/dashboard" replace />,
          },
        ],
      },
      {
        path: 'teacher',
        children: [
          {
            index: true,
            element: <Navigate to="/management/teacher/dashboard" replace />,
          },
          {
            path: 'dashboard',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherDashboardPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'calendar',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherCalendarPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'classes',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherPackagesPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'classes/:classId',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherClassDetailPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'students',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherStudentsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'students/:studentId',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherStudentDetailPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'curricula',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherCurriculaPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'lessons',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherLessonsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'assignments',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherAssignmentsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'grading',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherGradingPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'packages',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <Navigate to="/management/teacher/classes" replace />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'payments',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherVietQrRevenuePage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'ai-analytics',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherAIAnalyticsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'ai-workspace',
            element: <Navigate to="/management/teacher/ai-analytics" replace />,
          },
          {
            path: 'support',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherSupportPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'settings',
            element: (
              <ManagementRouteGuard requiredRole="TEACHER">
                <TeacherSettingsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: '*',
            element: <Navigate to="/management/teacher/dashboard" replace />,
          },
        ],
      },
      {
        path: 'content-manager',
        children: [
          {
            index: true,
            element: <Navigate to="/management/content-manager/dashboard" replace />,
          },
          {
            path: 'dashboard',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <ContentManagerDashboardPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'courses',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminTeachingPackagesView />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'hsk-repository',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminHskRepositoryPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'curriculum',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminCurriculumPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'curriculum/lessons/:lessonId/edit',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminLessonEditorPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'lesson-editor',
            element: <Navigate to="/management/content-manager/curriculum" replace />,
          },
          {
            path: 'grammar',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminGrammarManagementPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'question-bank',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminExerciseBankPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'exams',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <AdminExamRepositoryPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'exercises',
            element: <Navigate to="/management/content-manager/question-bank" replace />,
          },
          {
            path: 'videos',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <VideoManagementPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'moderation',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <ContentModerationPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'issues',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <ContentIssuesPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'quality-metrics',
            element: (
              <ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>
                <ContentQualityMetricsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: '*',
            element: <Navigate to="/management/content-manager/dashboard" replace />,
          },
        ],
      },
    ],
  },
];
