import type { components, operations, paths } from "./schema";

export type { components, operations, paths };

export type Schemas = components["schemas"];

export type Problem = Schemas["Problem"];
export type Health = Schemas["Health"];
export type LlmHealth = Schemas["LlmHealth"];

export type RegisterRequest = Schemas["RegisterRequest"];
export type LoginRequest = Schemas["LoginRequest"];
export type TokenPair = Schemas["TokenPair"];
export type User = Schemas["User"];

export type ProfileInput = Schemas["ProfileInput"];
export type Profile = Schemas["Profile"];
export type Course = Schemas["Course"];
export type Grade = Schemas["Grade"];
export type TranscriptEntryInput = Schemas["TranscriptEntryInput"];
export type TranscriptEntry = Schemas["TranscriptEntry"];
export type TranscriptImportResult = Schemas["TranscriptImportResult"];

export type Session = Schemas["Session"];
export type Message = Schemas["Message"];
export type SessionDetail = Schemas["SessionDetail"];
export type SessionPage = Schemas["SessionPage"];

export type Roadmap = Schemas["Roadmap"];
export type RoadmapStage = Roadmap["stages"][number];
export type RoadmapNode = Roadmap["nodes"][number];
export type RoadmapEdge = Roadmap["edges"][number];
export type RoadmapSummary = Schemas["RoadmapSummary"];
export type RoadmapDetail = Schemas["RoadmapDetail"];
export type RoadmapPage = Schemas["RoadmapPage"];

export type CostType = Schemas["CostType"];
export type Level = Schemas["Level"];
export type CareerPath = Schemas["CareerPath"];
export type Certification = Schemas["Certification"];
export type CertificationPage = Schemas["CertificationPage"];
export type Material = Schemas["Material"];
export type MaterialPage = Schemas["MaterialPage"];

export type EventInput = Schemas["EventInput"];
export type FeedbackInput = Schemas["FeedbackInput"];
export type LinkReport = Schemas["LinkReport"];

export type CatalogItemInput = Schemas["CatalogItemInput"];
export type CatalogItem = Schemas["CatalogItem"];
export type CatalogItemPage = Schemas["CatalogItemPage"];
export type TrendReport = Schemas["TrendReport"];
export type OpsReport = Schemas["OpsReport"];

export type SseEvent =
  | { event: "token"; data: { text: string } }
  | { event: "tool_status"; data: { tool: string; state: "started" | "finished" } }
  | { event: "slots"; data: { slots: Record<string, unknown>; missing: string[] } }
  | { event: "roadmap_ready"; data: { roadmap_id: string } }
  | { event: "error"; data: Problem }
  | { event: "done"; data: Record<string, never> };
