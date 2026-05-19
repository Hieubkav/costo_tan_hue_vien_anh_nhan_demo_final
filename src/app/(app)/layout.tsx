import { AppProvider } from '@/context/AppContext';
import MainLayout from '@/components/MainLayout/MainLayout';
import AppRouteSync from '@/components/AppRouteSync/AppRouteSync';

export default function AppRoutesLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <AppRouteSync />
      <MainLayout>{children}</MainLayout>
    </AppProvider>
  );
}
