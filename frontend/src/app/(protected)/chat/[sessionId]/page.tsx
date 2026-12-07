import { ChatPage } from "@/features/chat/ChatPage";

export default async function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return <ChatPage sessionId={sessionId} />;
}
