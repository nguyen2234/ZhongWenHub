import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { ManagementLayout } from '../../layouts/ManagementLayout';
import { AdminDashboardPage } from '../../management/admin/pages/AdminDashboardPage';
import { AdminOperationsPage } from '../../management/admin/pages/AdminOperationsPage';
import {
  TeacherDashboardPage,
  TeacherClassesPage,
  TeacherClassDetailPage,
  TeacherAssignmentsPage,
} from '../../management/teacher';
import { TeacherPackagesPage } from '../../management/teacher/pages/TeacherPackagesPage';
import { TeacherCalendarPage } from '../../management/teacher/pages/TeacherCalendarPage';
import { TeacherStudentsPage } from '../../management/teacher/pages/TeacherStudentsPage';
import { TeacherStudentDetailPage } from '../../management/teacher/pages/TeacherStudentDetailPage';
import { TeacherLessonsPage } from '../../management/teacher/pages/TeacherLessonsPage';
import { TeacherGradingPage } from '../../management/teacher/pages/TeacherGradingPage';
import { TeacherAIAnalyticsPage } from '../../management/teacher/pages/TeacherAIAnalyticsPage';
import { TeacherSupportPage } from '../../management/teacher/pages/TeacherSupportPage';
import { TeacherSettingsPage } from '../../management/teacher/pages/TeacherSettingsPage';
import { SupportDashboardPage } from '../../management/support/pages/SupportDashboardPage';
import { SupportInboxPage } from '../../management/support/pages/SupportInboxPage';
import { SupportUserLookupPage } from '../../management/support/pages/SupportUserLookupPage';
import { SupportKnowledgeBasePage } from '../../management/support/pages/SupportKnowledgeBasePage';
import { SupportTemplatesPage } from '../../management/support/pages/SupportTemplatesPage';
import { SupportAnalyticsPage } from '../../management/support/pages/SupportAnalyticsPage';
import { SupportPersonalPage } from '../../management/support/pages/SupportPersonalPage';

import {
  AdminUsersPage,
  AdminUserDetailPage,
  AdminUserEditPage,
} from '../../management/admin/users';
import { AdminTeachersPage } from '../../management/admin/teachers/pages/AdminTeachersPage';
import { AdminSupportStaffPage } from '../../management/admin/support-staff/pages/AdminSupportStaffPage';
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
import { ContentAuditHistoryPage } from '../../management/content-manager/pages/ContentAuditHistoryPage';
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
      <ManagementRouteGuard requiredRole={['ADMIN', 'CONTENT_MANAGER', 'TEACHER', 'SUPPORT']}>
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
            path: 'support-staff',
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminSupportStaffPage />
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
            element: (
              <ManagementRouteGuard requiredRole="ADMIN">
                <AdminOperationsPage kind="teaching-packages" />
              </ManagementRouteGuard>
            ),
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
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherDashboardPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'calendar',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherCalendarPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'classes',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherClassesPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'classes/:classId',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherClassDetailPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'students',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherStudentsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'students/:studentId',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherStudentDetailPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'lessons',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherLessonsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'assignments',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherAssignmentsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'grading',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherGradingPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'packages',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherPackagesPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'ai-analytics',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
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
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
                <TeacherSupportPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'settings',
            element: (
              <ManagementRouteGuard requiredRole={['TEACHER', 'ADMIN']}>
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
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <ContentManagerDashboardPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'hsk-repository',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <AdminHskRepositoryPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'curriculum',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <AdminCurriculumPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'curriculum/lessons/:lessonId/edit',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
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
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <AdminGrammarManagementPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'question-bank',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <AdminExerciseBankPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'exams',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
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
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <VideoManagementPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'moderation',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <ContentModerationPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'issues',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <ContentIssuesPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'audit-history',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
                <ContentAuditHistoryPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'quality-metrics',
            element: (
              <ManagementRouteGuard requiredRole={['CONTENT_MANAGER', 'ADMIN']}>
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
      {
        path: 'support',
        children: [
          {
            index: true,
            element: <Navigate to="/management/support/dashboard" replace />,
          },
          {
            path: 'dashboard',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportDashboardPage mode="dashboard" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'tickets',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportDashboardPage mode="all" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'my-tickets',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportDashboardPage mode="mine" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'inbox',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportInboxPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'escalations',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportDashboardPage mode="escalations" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'users',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportUserLookupPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'knowledge-base',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportKnowledgeBasePage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'templates',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportTemplatesPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'analytics',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportAnalyticsPage />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'notifications',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportPersonalPage section="notifications" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: 'settings',
            element: (
              <ManagementRouteGuard requiredRole={['SUPPORT', 'ADMIN']}>
                <SupportPersonalPage section="settings" />
              </ManagementRouteGuard>
            ),
          },
          {
            path: '*',
            element: <Navigate to="/management/support/dashboard" replace />,
          },
        ],
      },
    ],
  },
];
