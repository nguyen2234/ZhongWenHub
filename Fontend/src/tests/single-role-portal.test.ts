import { describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { ROLE_DEFAULT_PATHS } from '../types/roles';

describe('Single-Role Portal & Route Guard Contracts (P00-F03 / P00-06)', () => {
  it('maps each role to its dedicated portal dashboard', () => {
    expect(ROLE_DEFAULT_PATHS).toEqual({
      ADMIN: '/management/admin/dashboard',
      CONTENT_MANAGER: '/management/content-manager/dashboard',
      TEACHER: '/management/teacher/dashboard',
      STUDENT: '/dashboard',
    });
  });

  it('removes PortalSwitcher and cross-portal links from layouts, shells, and exports', () => {
    const srcRoot = path.resolve(import.meta.dir, '..');
    expect(fs.existsSync(path.join(srcRoot, 'management/shared/components/PortalSwitcher.tsx'))).toBe(false);

    const filesToCheck = [
      'management/shared/components/index.ts',
      'management/shared/components/ManagementHeader.tsx',
      'management/shared/components/ManagementSidebar.tsx',
      'management/admin/shell/AdminShell.tsx',
      'layouts/StudentLayout.tsx',
      'layouts/ManagementLayout.tsx',
      'layouts/student-shell.css',
    ];

    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(content).not.toContain('PortalSwitcher');
      expect(content).not.toContain('student-portal-switcher');
      expect(content).not.toContain('Cổng Học Viên');
      expect(content).not.toContain('Cổng học viên');
    }
  });

  it('enforces single-role guards on admin, teacher, and content-manager subtrees', () => {
    const routesPath = path.resolve(import.meta.dir, '../app/router/management.routes.tsx');
    const content = fs.readFileSync(routesPath, 'utf8');

    expect(content).not.toContain("requiredRole={['TEACHER', 'ADMIN']}");
    expect(content).not.toContain("requiredRole={['CONTENT_MANAGER', 'ADMIN']}");
    expect(content).toContain('<ManagementRouteGuard requiredRole="ADMIN">');
    expect(content).toContain('<ManagementRouteGuard requiredRole="TEACHER">');
    expect(content).toContain('<ManagementRouteGuard requiredRole="CONTENT_MANAGER" strictRole>');
  });
});
