import { describe, expect, it } from 'bun:test';
import { getDashboardDecorationUrls } from '../features/dashboard/dashboard-assets';

describe('Dashboard decoration asset paths', () => {
  it('uses root-relative public asset paths when deployed at /', () => {
    expect(getDashboardDecorationUrls('/')).toEqual({
      hero: 'url("/images/dashboard/hero-landscape.webp")',
      sidebar: 'url("/images/dashboard/sidebar-landscape.webp")',
    });
  });

  it('preserves the configured subpath and normalizes its trailing slash', () => {
    expect(getDashboardDecorationUrls('/ZhongWenHub')).toEqual({
      hero: 'url("/ZhongWenHub/images/dashboard/hero-landscape.webp")',
      sidebar: 'url("/ZhongWenHub/images/dashboard/sidebar-landscape.webp")',
    });
  });
});
