'use client';
import styles from './PlaceholderPage.module.css';
import { Construction, type LucideIcon } from 'lucide-react';

interface Props {
  title: string;
  icon: LucideIcon;
  description: string;
}

export default function PlaceholderPage({ title, icon: Icon, description }: Props) {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.icon}><Icon size={42} /></div>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.desc}>{description}</p>
        <div className={styles.wip}><Construction size={16} /> Tính năng đang phát triển</div>
      </div>
    </div>
  );
}
