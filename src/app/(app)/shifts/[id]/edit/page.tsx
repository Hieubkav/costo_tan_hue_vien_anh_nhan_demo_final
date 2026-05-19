import Shifts from '@/components/pages/Shifts/Shifts';

export default async function EditShiftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Shifts routeMode="edit" routeId={id} />;
}
