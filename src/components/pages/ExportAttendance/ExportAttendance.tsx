'use client';
import { FileSpreadsheet } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import styles from '@/components/pages/PlaceholderPage/PlaceholderPage.module.css';

export default function ExportAttendance() {
  const { activeMonthId } = useApp();
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.icon}><FileSpreadsheet size={42} /></div>
        <h1 className={styles.title}>Xuất Báo Cáo</h1>
        <p className={styles.desc}>Xuất bảng chấm công và toàn bộ bước phân bổ từ Convex.</p>
        <a className={styles.wip} href={`/api/distribution/export?month=${activeMonthId}`}>
          <FileSpreadsheet size={16} /> Tải bảng chấm công
        </a>
        <a className={styles.wip} href={`/api/distribution/export/all-steps?month=${activeMonthId}`} style={{ marginTop: 8 }}>
          <FileSpreadsheet size={16} /> Tải toàn bộ bước
        </a>
      </div>
    </div>
  );
}
