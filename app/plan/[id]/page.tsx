import { PlanDashboard } from './PlanDashboard'

interface Props {
  params: Promise<{ id: string }>
}

export default async function PlanPage({ params }: Props) {
  const { id } = await params
  return <PlanDashboard planId={id} />
}
