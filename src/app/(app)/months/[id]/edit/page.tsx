import ConfigMonth from '@/components/pages/ConfigMonth/ConfigMonth';

export default async function EditMonthPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConfigMonth routeMode="edit" routeId={id} />;
}
