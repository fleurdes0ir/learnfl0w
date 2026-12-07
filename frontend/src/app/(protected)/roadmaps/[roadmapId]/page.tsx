import { RoadmapPage } from "@/features/roadmap/RoadmapPages";

export default async function Page({ params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  return <RoadmapPage roadmapId={roadmapId} />;
}
