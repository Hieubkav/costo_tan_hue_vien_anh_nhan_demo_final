import LeaveTypes from '@/components/pages/LeaveTypes/LeaveTypes';

export default async function EditLeaveTypePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LeaveTypes routeMode="edit" routeId={id} />;
}
