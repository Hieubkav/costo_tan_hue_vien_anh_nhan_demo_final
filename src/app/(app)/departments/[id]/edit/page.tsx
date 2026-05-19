import Departments from '@/components/pages/Departments/Departments';

export default async function EditDepartmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Departments routeMode="edit" routeId={id} />;
}
