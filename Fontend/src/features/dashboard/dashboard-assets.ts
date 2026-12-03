export interface DashboardDecorationUrls {
  hero: string;
  sidebar: string;
}

export function getDashboardDecorationUrls(basePath: string): DashboardDecorationUrls {
  const normalizedBasePath = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return {
    hero: `url("${normalizedBasePath}images/dashboard/hero-landscape.webp")`,
    sidebar: `url("${normalizedBasePath}images/dashboard/sidebar-landscape.webp")`,
  };
}
