// All user-facing strings live here (Indonesian). Add keys per feature.
export const id = {
  appName: "IT Career Compass",
  tagline: "Temukan arah karir TI-mu bersama konsultan AI dan dapatkan roadmap personal.",
  aiLabel: "Dihasilkan oleh AI. Gunakan sebagai rekomendasi, bukan keputusan final.",
  simulation: {
    badge: "Mode Simulasi",
    description:
      "Aplikasi berjalan dengan data simulasi lokal (NEXT_PUBLIC_USE_MOCKS=true), bukan API backend langsung.",
  },
  common: {
    loading: "Memuat data...",
    emptyTitle: "Belum ada data",
    emptyDescription: "Data yang kamu cari belum tersedia saat ini.",
    errorTitle: "Terjadi kesalahan",
    retry: "Coba lagi",
    cancel: "Batal",
    save: "Simpan",
    saving: "Menyimpan...",
    back: "Kembali",
    delete: "Hapus",
    confirm: "Konfirmasi",
    close: "Tutup",
  },
  errors: {
    network: "Tidak dapat terhubung ke server. Periksa koneksi internet kamu lalu coba lagi.",
    unauthorized: "Sesi kamu telah berakhir atau kredensial salah. Silakan masuk kembali.",
    forbidden: "Kamu tidak memiliki izin untuk mengakses halaman atau fitur ini.",
    notFound: "Data yang diminta tidak ditemukan.",
    conflict: "Data sudah terdaftar atau terjadi konflik.",
    validation: "Periksa kembali isian formulir yang ditandai.",
    rateLimited: "Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi.",
    server: "Terjadi gangguan pada server. Silakan coba lagi nanti.",
    unknown: "Terjadi kesalahan yang tidak terduga.",
  },
} as const;
