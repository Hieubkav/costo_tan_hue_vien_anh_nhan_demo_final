import SpecialGroups from '@/components/pages/SpecialGroups/SpecialGroups';

export default async function EditSpecialGroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SpecialGroups routeMode="edit" routeId={id} />;
}
