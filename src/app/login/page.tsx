'use client';
import { useState } from 'react';
import styles from '@/components/pages/PlaceholderPage/PlaceholderPage.module.css';

export default function LoginPage() {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) window.location.href = '/';
    else setError('Đăng nhập thất bại');
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={submit}>
        <h1 className={styles.title}>Đăng nhập</h1>
        <p className={styles.desc}>Đăng nhập quản trị hệ thống chấm công.</p>
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Tên đăng nhập" style={{ width: '100%', padding: 10, marginBottom: 8 }} />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mật khẩu" type="password" style={{ width: '100%', padding: 10, marginBottom: 8 }} />
        {error && <p className={styles.desc} style={{ color: '#dc2626' }}>{error}</p>}
        <button className={styles.wip} type="submit">Đăng nhập</button>
      </form>
    </div>
  );
}
