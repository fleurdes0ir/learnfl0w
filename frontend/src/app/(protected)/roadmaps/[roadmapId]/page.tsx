import { RoadmapHandoff } from "@/features/dashboard/RoadmapHandoff";

export default async function Page({ params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  return <RoadmapHandoff roadmapId={roadmapId} />;
}
