import type {
  CareerPath,
  Certification,
  Course,
  Health,
  LlmHealth,
  Material,
  Profile,
  RoadmapDetail,
  SessionDetail,
  TranscriptEntry,
  User,
} from "@/lib/api/types";

export const MOCK_STUDENT_USER: User = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "mahasiswa@example.com",
  role: "student",
  has_profile: true,
};

export const MOCK_ADMIN_USER: User = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "admin@example.com",
  role: "admin",
  has_profile: true,
};

export const MOCK_HEALTH: Health = {
  status: "ok",
  database: "ok",
  version: "0.1.0-simulasi",
};

export const MOCK_LLM_HEALTH: LlmHealth = {
  active_provider: "vertex",
  providers: {
    vertex: { state: "ok", circuit: "closed", latency_ms: 680 },
    aistudio: { state: "ok", circuit: "closed", latency_ms: 420 },
  },
};

export const MOCK_PROFILE: Profile = {
  display_name: "Raka Pratama",
  semester: 5,
  interests: ["Cloud & DevOps", "Backend Engineering"],
  current_skills: ["Python", "Linux Dasar", "Git"],
  hours_per_week: 12,
  internship_target: "Semester 6",
  budget_pref: "free",
  consent: true,
  work_style: "Kolaboratif dan berbasis proyek",
  consent_at: "2026-12-01T08:00:00Z",
};

export const MOCK_COURSES: Course[] = [
  {
    id: "c0000001-0000-4000-8000-000000000001",
    code: "MK-SO",
    name: "Sistem Operasi",
    semester: 4,
    description: "Manajemen proses, memori, sistem berkas, dan konsep kontainer.",
    is_mappable: true,
  },
  {
    id: "c0000001-0000-4000-8000-000000000002",
    code: "MK-JARKOM",
    name: "Jaringan Komputer",
    semester: 4,
    description: "Protokol TCP/IP, DNS, HTTP, routing, dan keamanan jaringan dasar.",
    is_mappable: true,
  },
  {
    id: "c0000001-0000-4000-8000-000000000003",
    code: "MK-CLOUD",
    name: "Komputasi Awan",
    semester: 6,
    description: "Arsitektur cloud-native, layanan serverless, dan orkestrasi kontainer.",
    is_mappable: true,
  },
  {
    id: "c0000001-0000-4000-8000-000000000004",
    code: "MK-KWN",
    name: "Kewirausahaan Digital",
    semester: 5,
    description: "Mata kuliah umum non-pemetaan.",
    is_mappable: false,
  },
];

export const MOCK_TRANSCRIPT: TranscriptEntry[] = [
  {
    id: "t0000001-0000-4000-8000-000000000001",
    course_id: MOCK_COURSES[0]!.id,
    course_name: MOCK_COURSES[0]!.name,
    grade_letter: "A",
    semester_taken: 4,
    source: "manual",
  },
  {
    id: "t0000001-0000-4000-8000-000000000002",
    course_id: MOCK_COURSES[1]!.id,
    course_name: MOCK_COURSES[1]!.name,
    grade_letter: "AB",
    semester_taken: 4,
    source: "manual",
  },
];

export const MOCK_CAREER_PATHS: CareerPath[] = [
  {
    id: "cp000001-0000-4000-8000-000000000001",
    code: "CP-01",
    name: "Backend Engineer",
    description: "Merancang API, layanan data, dan sistem terdistribusi yang andal.",
  },
  {
    id: "cp000001-0000-4000-8000-000000000005",
    code: "CP-05",
    name: "Cloud & DevOps Engineer",
    description: "Membangun infrastruktur cloud, CI/CD, dan otomasi operasional.",
  },
];

export const MOCK_CERTIFICATIONS: Certification[] = [
  {
    id: "cert0001-0000-4000-8000-000000000001",
    code: "CERT-001",
    name: "Google Cloud Digital Leader",
    provider: "Google Cloud",
    level: "beginner",
    cost_type: "paid",
    url: "https://cloud.google.com/learn/certification/cloud-digital-leader",
    language: "en",
    description: "Fondasi konsep cloud, produk inti GCP, keamanan, dan operasi.",
    last_verified_at: "2026-11-20",
  },
];

export const MOCK_MATERIALS: Material[] = [
  {
    id: "mat00001-0000-4000-8000-000000000001",
    code: "MAT-001",
    title: "Docker & Container Fundamentals",
    provider: "Docker Docs",
    format: "lab",
    level: "beginner",
    cost_type: "free",
    language: "en",
    duration_minutes: 180,
    url: "https://docs.docker.com/get-started/",
    last_verified_at: "2026-11-20",
  },
];

export const MOCK_ROADMAP_ID = "rm000001-0000-4000-8000-000000000001";
export const MOCK_SESSION_ID = "ss000001-0000-4000-8000-000000000001";

export const MOCK_ROADMAP: RoadmapDetail = {
  id: MOCK_ROADMAP_ID,
  version: 1,
  source: "ai",
  completed_node_ids: ["N1"],
  created_at: "2026-12-06T10:00:00Z",
  content: {
    schema_version: "1.0",
    career_path_code: "CP-05",
    summary:
      "Jalur bertahap menuju Cloud & DevOps Engineer sebelum magang Semester 6 dengan fokus pada materi gratis.",
    assumptions: {
      hours_per_week: 12,
      internship_target: "Semester 6",
      budget: "free",
    },
    stages: [
      { id: "S1", title: "Fondasi Sistem & Jaringan", order: 1, estimated_weeks: 4 },
      { id: "S2", title: "Kontainer & Praktik Cloud", order: 2, estimated_weeks: 6 },
      { id: "S3", title: "Validasi & Sertifikasi", order: 3, estimated_weeks: 4 },
    ],
    nodes: [
      {
        id: "N1",
        type: "course",
        stage_id: "S1",
        ref_id: "MK-SO",
        label: "Sistem Operasi",
        reason: "Sudah lulus dengan nilai A; menjadi dasar manajemen proses dan kontainer Linux.",
        status: "completed",
        grade: "A",
      },
      {
        id: "N2",
        type: "course",
        stage_id: "S1",
        ref_id: "MK-JARKOM",
        label: "Jaringan Komputer",
        reason: "Nilai AB memberi pemahaman kuat soal DNS, HTTP, dan firewall cloud.",
        status: "completed",
        grade: "AB",
      },
      {
        id: "N3",
        type: "material",
        stage_id: "S2",
        ref_id: "MAT-001",
        label: "Docker & Container Fundamentals",
        reason: "Lab gratis untuk mempraktikkan image, container, dan compose sebelum proyek cloud.",
        cost_type: "free",
      },
      {
        id: "N4",
        type: "course",
        stage_id: "S2",
        ref_id: "MK-CLOUD",
        label: "Komputasi Awan",
        reason: "Mata kuliah inti untuk memahami arsitektur serverless dan deployment Cloud Run.",
        status: "not_taken",
        grade: null,
      },
      {
        id: "N5",
        type: "certification",
        stage_id: "S3",
        ref_id: "CERT-001",
        label: "Google Cloud Digital Leader",
        reason: "Sertifikasi pengantar yang memvalidasi pemahaman layanan GCP untuk persiapan magang.",
        cost_type: "paid",
      },
    ],
    edges: [
      { from: "N1", to: "N3", relation: "prerequisite" },
      { from: "N2", to: "N3", relation: "recommended_next" },
      { from: "N3", to: "N4", relation: "recommended_next" },
      { from: "N4", to: "N5", relation: "recommended_next" },
    ],
    general_tips: [
      "Dokumentasikan setiap lab Docker di repositori GitHub sebagai portofolio magang.",
    ],
  },
};

export const MOCK_SESSION: SessionDetail = {
  id: MOCK_SESSION_ID,
  status: "completed",
  slots: {
    interests: ["Cloud & DevOps"],
    current_skills: ["Python", "Linux Dasar"],
    work_style: "Kolaboratif",
    hours_per_week: 12,
    internship_target: "Semester 6",
    budget_pref: "free",
  },
  started_at: "2026-12-06T09:50:00Z",
  ended_at: "2026-12-06T10:00:00Z",
  roadmap_id: MOCK_ROADMAP_ID,
  messages: [
    {
      id: "msg00001-0000-4000-8000-000000000001",
      role: "assistant",
      content:
        "Halo! Saya melihat kamu tertarik pada Cloud & DevOps dan menargetkan magang Semester 6. Apakah kamu lebih nyaman belajar lewat praktik proyek atau teori terstruktur?",
      created_at: "2026-12-06T09:50:10Z",
    },
    {
      id: "msg00001-0000-4000-8000-000000000002",
      role: "user",
      content: "Saya lebih suka praktik proyek langsung dan kolaboratif.",
      created_at: "2026-12-06T09:51:00Z",
    },
  ],
};
