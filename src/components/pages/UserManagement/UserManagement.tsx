'use client';
import { UserRound } from 'lucide-react';
import styles from '@/components/pages/PlaceholderPage/PlaceholderPage.module.css';

export default function UserManagement() {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.icon}><UserRound size={42} /></div>
        <h1 className={styles.title}>Quản Lý Tài Khoản</h1>
        <p className={styles.desc}>Tài khoản quản trị cục bộ tương thích với luồng auth upstream.</p>
        <div className={styles.wip}><UserRound size={16} /> admin · role admin</div>
      </div>
    </div>
  );
}
