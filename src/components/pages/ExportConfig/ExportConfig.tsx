'use client';
import { Download } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import styles from '@/components/pages/PlaceholderPage/PlaceholderPage.module.css';

export default function ExportConfig() {
  const { activeMonthId } = useApp();
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.icon}><Download size={42} /></div>
        <h1 className={styles.title}>Xuất Cấu Hình</h1>
        <p className={styles.desc}>Xuất cấu hình tháng hiện tại từ Convex ra Excel.</p>
        <a className={styles.wip} href={`/api/config/export?month=${activeMonthId}`}>
          <Download size={16} /> Tải Excel cấu hình
        </a>
      </div>
    </div>
  );
}
