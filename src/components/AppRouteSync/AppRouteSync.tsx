'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { PageKey } from '@/types';

const ROUTE_PAGE_KEYS: { prefix: string; key: PageKey }[] = [
  { prefix: '/dashboard', key: 'dashboard' },
  { prefix: '/months', key: 'config-month' },
  { prefix: '/departments', key: 'departments' },
  { prefix: '/shifts', key: 'shifts' },
  { prefix: '/leave-types', key: 'leave-types' },
  { prefix: '/special-groups', key: 'special-groups' },
  { prefix: '/employees', key: 'import-employees' },
  { prefix: '/alloc-rules', key: 'alloc-rules' },
  { prefix: '/exports/config', key: 'export-config' },
  { prefix: '/auto-alloc', key: 'auto-alloc' },
  { prefix: '/attendance', key: 'attendance-grid' },
  { prefix: '/exports/attendance', key: 'export-attendance' },
  { prefix: '/users', key: 'user-management' },
  { prefix: '/test', key: 'dashboard' },
];

function matchPageKey(pathname: string) {
  return ROUTE_PAGE_KEYS.find(route => pathname === route.prefix || pathname.startsWith(`${route.prefix}/`))?.key ?? 'dashboard';
}

export default function AppRouteSync() {
  const pathname = usePathname();
  const { setCurrentPage } = useApp();

  useEffect(() => {
    setCurrentPage(matchPageKey(pathname));
  }, [pathname, setCurrentPage]);

  return null;
}
