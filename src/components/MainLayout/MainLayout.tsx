'use client';
import styles from './MainLayout.module.css';
import Sidebar from '@/components/Sidebar/Sidebar';
import Topbar from '@/components/Topbar/Topbar';
import { useApp } from '@/context/AppContext';

import Dashboard from '@/components/pages/Dashboard/Dashboard';

export default function MainLayout({ children }: { children?: React.ReactNode }) {
  const { sidebarCollapsed } = useApp();

  return (
    <div className={styles.layout}>
      <Sidebar />
      <div className={`${styles.content} ${sidebarCollapsed ? styles.contentExpanded : ''}`}>
        <Topbar />
        <main className={styles.main}>
          {children ?? <Dashboard />}
        </main>
      </div>
    </div>
  );
}
