import { ApiError, apiClient } from "@/lib/api/client";
import type { Profile } from "@/lib/api/types";

export async function loadProfile() {
  try {
    return await apiClient.getProfile();
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function isProfileComplete(profile: Profile | null | undefined) {
  return Boolean(profile?.consent && profile.consent_at && profile.internship_target.trim());
}
