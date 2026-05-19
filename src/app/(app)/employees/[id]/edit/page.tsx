import ImportEmployees from '@/components/pages/ImportEmployees/ImportEmployees';

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ImportEmployees routeMode="edit" routeId={id} />;
}
