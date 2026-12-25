import { adminId } from "@/features/admin/i18n.id";
import { authId } from "@/features/auth/i18n.id";
import { catalogId } from "@/features/catalog/i18n.id";
import { chatId } from "@/features/chat/i18n.id";
import { dashboardId } from "@/features/dashboard/i18n.id";
import { feedbackId } from "@/features/feedback/i18n.id";
import { profileId } from "@/features/profile/i18n.id";
import { roadmapId } from "@/features/roadmap/i18n.id";
import { commonId } from "@/lib/i18n/common.id";

// All user-facing strings (Indonesian). Add keys in each feature's i18n.id.ts.
export const id = {
  ...commonId,
  admin: adminId,
  auth: authId,
  catalog: catalogId,
  chat: chatId,
  dashboard: dashboardId,
  feedback: feedbackId,
  profile: profileId,
  roadmap: roadmapId,
} as const;
