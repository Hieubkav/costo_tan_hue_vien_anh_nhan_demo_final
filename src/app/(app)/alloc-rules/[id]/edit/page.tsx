import AllocRules from '@/components/pages/AllocRules/AllocRules';

export default async function EditAllocRulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AllocRules routeMode="edit" routeId={id} />;
}
