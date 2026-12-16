/**
 * Comprehensive Indonesian/Bilingual Flight Manual, Metric Explanations,
 * and Real-World Rocketry Reference for ORBITAL FOUNDRY.
 */

export interface MetricHelpItem {
  id: string;
  label: string;
  title: string;
  summary: string;
  tip: string;
}

export const METRIC_HELP: Record<string, MetricHelpItem> = {
  mass: {
    id: "mass",
    label: "MASS",
    title: "Total Massa Roket (Wet Mass)",
    summary:
      "Gabungan massa struktur kosong (Dry Mass) ditambah seluruh bahan bakar cair (Propellant) di semua tangki.",
    tip: "Semakin ringan massa kering stage atas, semakin besar Delta-v (Δv) yang dihasilkan oleh bahan bakar yang sama."
  },
  twr: {
    id: "twr",
    label: "TWR",
    title: "Thrust-to-Weight Ratio (Rasio Dorong / Berat)",
    summary:
      "Perbandingan antara gaya dorong mesin (kN) dan berat roket di gravitasi lokal (Massa × g). Dihitung dengan tekanan atmosfer permukaan nyata!",
    tip: "TWR harus > 1.0 agar roket bisa terangkat dari landasan. Ideal untuk lepas landas di Bumi: 1.3 – 2.5. Jika terlalu tinggi (> 3.5), roket cepat kena hambatan udara & panas Max-Q."
  },
  dv: {
    id: "dv",
    label: "EST Δv",
    title: "Delta-v (Persamaan Roket Tsiolkovsky)",
    summary:
      "Total perubahan kecepatan (m/s) yang sanggup dicapai roket sebelum bahan bakar habis: Δv = Isp × g₀ × ln(m_basah / m_kering).",
    tip: "Referensi misi: Orbit Bumi Rendah (LEO) ~2,300 m/s · Orbit Bulan ~3,600 m/s · Mendarat & Pulang dari Bulan ~4,800 m/s · Mars ~5,400 m/s."
  },
  aero: {
    id: "aero",
    label: "AERO",
    title: "Stabilitas Aerodinamis (CoM vs CoP)",
    summary:
      "Membandingkan Pusat Massa (CoM, titik kuning) terhadap Pusat Tekanan Udara (CoP, titik biru). Roket stabil bila CoP berada di belakang/bawah CoM (seperti anak panah).",
    tip: "Jika muncul UNSTABLE, tambahkan Nose Cone di pucuk atau pindahkan beban berat ke atas agar roket tidak terbalik (flip) saat menembus Max-Q."
  },
  alt: {
    id: "alt",
    label: "ALT",
    title: "Radar Altitude (Ketinggian di Atas Permukaan)",
    summary:
      "Jarak vertikal dari bagian terbawah roket/kaki pendarat ke permukaan tanah di bawahmu. Batas ruang angkasa Bumi (Garis Kármán) = 30 km.",
    tip: "Saat mendarat di Bulan atau Mars, pantau ALT bersama V/S (Vertical Speed) dan jaga kecepatan sentuh di bawah 15 m/s (atau < 24 m/s dengan Landing Leg)."
  },
  vel: {
    id: "vel",
    label: "VEL",
    title: "Kecepatan (SURF vs ORBIT)",
    summary:
      "Di dalam atmosfer menampilkan kecepatan relatif terhadap permukaan & udara (SURF). Di luar angkasa otomatis beralih ke kecepatan orbital inersia (ORBIT) termasuk bonus rotasi planet.",
    tip: "Untuk orbit melingkar stabil di Low Earth Orbit (40 km), kamu butuh kecepatan ORBIT sekitar ~1,600 m/s secara horizontal."
  },
  vs: {
    id: "vs",
    label: "V/S",
    title: "Vertical Speed (Kecepatan Naik / Turun)",
    summary:
      "Laju perubahan ketinggian dalam meter per detik. Positif (+) berarti naik menjauhi planet, negatif (-) berarti jatuh mendekati permukaan.",
    tip: "Saat sirkularisasi orbit di Apoapsis, V/S mendekati 0. Saat mendarat, rem hingga V/S berada di kisaran -3 hingga -8 m/s."
  },
  ap: {
    id: "ap",
    label: "AP",
    title: "Apoapsis (Titik Tertinggi Lintasan Orbit)",
    summary:
      "Ketinggian puncak tertinggi yang akan dicapai roket pada lintasan balistik saat ini jika mesin dimatikan (tanpa memperhitungkan hambatan udara).",
    tip: "Saat meluncur ke orbit Bumi, matikan mesin (X) begitu Ap mencapai 40–60 km, lalu meluncur hingga mendekati puncak Ap sebelum menyalakan mesin Prograde."
  },
  pe: {
    id: "pe",
    label: "PE",
    title: "Periapsis (Titik Terendah Lintasan Orbit)",
    summary:
      "Ketinggian terendah pada orbitmu. Jika Pe masih di bawah batas atmosfer (SUBORB), roket akan jatuh kembali ke permukaan.",
    tip: "Kamu resmi mencapai STABLE ORBIT begitu Pe > 30 km di Bumi (atau Pe > 2 km di Bulan yang tanpa atmosfer)!"
  },
  mach: {
    id: "mach",
    label: "MACH",
    title: "Bilangan Mach (Kecepatan Terhadap Suara)",
    summary:
      "Rasio kecepatan roket di udara terhadap kecepatan suara lokal (~340 m/s di permukaan Bumi). Zona Mach 0.85–1.35 adalah zona Transonik dengan lonjakan Wave Drag.",
    tip: "Jaga sudut serang (AoA) tetap kecil saat melewati Mach 1 agar roket tidak kehilangan kestabilan dan tetap hemat bahan bakar."
  },
  dynq: {
    id: "dynq",
    label: "Q (Max-Q)",
    title: "Tekanan Dinamis Aerodinamis (q = ½ρv²)",
    summary:
      "Tekanan hantaman udara terhadap bodi roket dalam kiloPascal (kPa). Titik puncaknya selama pendakian disebut Max-Q (momen beban struktur terbesar).",
    tip: "Jika Q melewati 25 kPa, turunkan throttle sedikit ke 70–80% agar mengurangi drag & mencegah roket terbalik saat berbelok."
  },
  gforce: {
    id: "gforce",
    label: "G",
    title: "Beban Akselerasi (G-Force)",
    summary:
      "Gaya akselerasi yang dirasakan struktur & awak akibat kombinasi dorongan mesin dan pengereman atmosfer (1 G = 9.8 m/s²).",
    tip: "Semakin kosong tangki bahan bakar, akselerasi G akan naik otomatis karena roket makin ringan — kamu bisa kurangi throttle untuk kontrol halus."
  },
  fuel: {
    id: "fuel",
    label: "STG FUEL",
    title: "Bahan Bakar Stage Aktif",
    summary:
      "Menunjukkan sisa propelan khusus untuk mesin yang sedang aktif (terisolasi dari tangki stage atas oleh Separator).",
    tip: "Saat STG FUEL mencapai 0%, mesin stage ini akan padam — segera tekan SPACE untuk melepaskan booster kosong dan menyalakan stage berikutnya!"
  }
};

export interface GuideSection {
  id: "vab" | "orbit" | "planets" | "physics" | "controls";
  title: string;
  shortTitle: string;
  intro: string;
  steps: Array<{
    heading: string;
    detail: string;
    highlight?: string;
  }>;
}

export const FLIGHT_MANUAL_SECTIONS: GuideSection[] = [
  {
    id: "vab",
    title: "1. Merakit Roket di VAB (Infinite Build Area)",
    shortTitle: "Merakit (VAB)",
    intro:
      "Vehicle Assembly Building (VAB) adalah bengkel perakitan roketmu. Infinite Build Area sudah aktif otomatis sehingga kamu bebas merakit roket raksasa tanpa batas ukuran.",
    steps: [
      {
        heading: "Pilih & Pasang Part",
        detail:
          "Klik salah satu part di panel kiri lalu klik di grid untuk menempelkannya. Klik tombol ikon (i) di tiap part atau klik part yang sudah terpasang untuk melihat deskripsi fungsi, spesifikasi, dan cara pakainya.",
        highlight: "Wajib ada minimal 1 modul Command (Capsule Mk1 atau Avionics Probe)."
      },
      {
        heading: "Struktur Roket Multi-Stage yang Benar",
        detail:
          "Susun dari atas ke bawah: Parachute → Capsule Mk1 → Heat Shield → Separator → Tangki + Mesin Vakum (Stage 2) → Separator → Tangki Besar + Mesin Sea-Level Hawk/Titan (Stage 1).",
        highlight: "Mesin hanya menyedot bahan bakar di stage-nya sendiri — Separator menyekat tangki stage atas agar tetap 100% penuh."
      },
      {
        heading: "Cek TWR, Δv, serta CoM vs CoP Sebelum Luncur",
        detail:
          "Pastikan TWR Stage 1 di atas 1.2 (ideal 1.4–2.5). Pastikan indikator AERO berwarna hijau (STABLE), artinya titik CoP (biru) berada di belakang titik CoM (kuning) sehingga roket tidak mudah terbalik saat menembus udara.",
        highlight: "Gunakan tombol Blueprints jika ingin langsung mencoba 3 roket siap terbang."
      },
      {
        heading: "Atur Urutan Stage (Tombol Stages)",
        detail:
          "Stage 1 adalah yang pertama menyala saat tekan Space di launchpad. Untuk stage berikutnya, gabungkan Separator + Mesin tahap atas di nomor Stage yang sama agar pemisahan & penyalaan terjadi mulus dalam 1 klik!"
      }
    ]
  },
  {
    id: "orbit",
    title: "2. Cara Mencapai Orbit Bumi (Gravity Turn)",
    shortTitle: "Cara ke Orbit",
    intro:
      "Mencapai orbit bukan sekadar terbang lurus ke atas, melainkan melesat sangat cepat ke SAMPING (horizontal ~1,650 m/s) di atas batas atmosfer 30 km sehingga kamu terus jatuh mengelilingi kelengkungan Bumi.",
    steps: [
      {
        heading: "Fase 1 — Lepas Landas (ALT 0 – 1 km)",
        detail:
          "Di launchpad, tekan SPACE (atau tombol STAGE 1). Mesin Hawk akan menyala pada 100% throttle. Biarkan roket naik lurus (HDG 0°) dulu agar melewati menara dan udara paling pekat.",
        highlight: "Tips: Jangan langsung miring tajam di permukaan laut!"
      },
      {
        heading: "Fase 2 — Gravity Turn ke Timur/Kanan (ALT 1 – 20 km)",
        detail:
          "Mulai ketinggian 1 km, tekan D pelan-pelan untuk memiringkan roket ke kanan secara bertahap: 15° di 3 km → 45° di 10 km → 70° di 20 km. Miring ke kanan memanfaatkan bonus rotasi Bumi (+66 m/s)!",
        highlight: "Jaga moncong roket dekat ikon lingkaran hijau (Prograde) di Navball agar hambatan udara kecil."
      },
      {
        heading: "Fase 3 — Buang Stage 1 & Coast ke Apoapsis",
        detail:
          "Begitu STG FUEL 0%, tekan SPACE untuk melepas booster kosong dan menyalakan mesin Stage 2 (Valiant). Pantau angka AP (Apoapsis): begitu AP mencapai 45–60 km, tekan X (CUT) untuk mematikan mesin dan hemat bahan bakar."
      },
      {
        heading: "Fase 4 — Sirkularisasi Orbit di Puncak Ap",
        detail:
          "Buka Map View (M) dan percepat waktu (.) sampai roket mendekati titik Ap. Aktifkan SAS PRO (Prograde), lalu nyalakan mesin 100% (Z). Tunggu hingga PE (Periapsis) naik melebihi 30 km — selamat, kamu masuk Low Earth Orbit!",
        highlight: "Begitu Stable Orbit tercapai, garis lintasan di Map berubah biru solid tanpa tanda IMPACT."
      }
    ]
  },
  {
    id: "planets",
    title: "3. Menuju Bulan, Mars, Re-entry & Mendarat",
    shortTitle: "Bulan & Re-entry",
    intro:
      "Setelah berada di orbit stabil, kamu bisa melakukan Hohmann Transfer menuju Bulan, Mars, Venus, Mercury, atau pulang mendarat ke Bumi.",
    steps: [
      {
        heading: "Transfer ke Bulan (Trans-Lunar Injection)",
        detail:
          "Buka Map View (M), klik Bulan agar terkunci sebagai Target (CA = Closest Approach). Di orbit Bumi, tunggu hingga posisi roket berada sekitar ~110° di belakang Bulan, aktifkan SAS PRO, lalu burn hingga Ap menyentuh lingkaran orbit Bulan dan muncul badge ENCOUNTER!",
        highlight: "Gunakan Time Warp (.) di ruang hampa hingga masuk Sphere of Influence (SOI) Bulan."
      },
      {
        heading: "Masuk Orbit & Mendarat di Bulan (Tanpa Atmosfer)",
        detail:
          "Begitu masuk SOI Bulan, aktifkan SAS RET (Retrograde) di dekat titik Pe lalu nyalakan mesin untuk mengerem hingga terbentuk orbit melingkar. Untuk mendarat: rem lagi hingga lintasan menyentuh permukaan, buka kaki pendarat (G), dan tahan dorongan halus agar V/S < 15 m/s saat menyentuh tanah.",
        highlight: "Ingat: Bulan tidak punya atmosfer, jadi Parasut tidak berfungsi di sana!"
      },
      {
        heading: "Pulang ke Bumi (Re-entry & Heat Shield)",
        detail:
          "Dari orbit Bumi, aktifkan SAS RET dan nyalakan mesin singkat sampai Pe turun ke ~10–15 km. Lepaskan tahap mesin tersisa hingga tinggal Capsule + Heat Shield. WAJIB pertahankan SAS RET agar Heat Shield menghadap aliran plasma selama melambat di atmosfer!",
        highlight: "Setelah kecepatan turun di bawah 280 m/s dan ALT < 3,500 m, tekan P / tombol CHUTE untuk membuka parasut hingga mendarat mulus."
      }
    ]
  },
  {
    id: "physics",
    title: "4. Mekanika Fisika Dunia Nyata di Game Ini",
    shortTitle: "Fisika Nyata",
    intro:
      "ORBITAL FOUNDRY mensimulasikan fisika roket & mekanika orbital sesungguhnya agar setiap keputusan desain di VAB benar-benar terasa efeknya saat terbang.",
    steps: [
      {
        heading: "Efek Tekanan Atmosfer pada Mesin (Nozzle Physics)",
        detail:
          "Mesin vakum (Valiant, Kolibri, Ion) kehilangan daya dorong & efisiensi drastis di udara pekat (Bumi 1 atm / Venus 3.67 atm). Sebaliknya mesin sea-level (Hawk, Titan) kuat di permukaan namun lebih boros di ruang hampa."
      },
      {
        heading: "Rotasi Planet & Kecepatan Relatif Udara",
        detail:
          "Bumi dan Mars berputar pada porosnya; atmosfer ikut berputar bersama permukaan. Meluncur ke timur (kanan) memberi bonus kecepatan orbital alami, persis seperti peluncuran nyata di Cape Canaveral."
      },
      {
        heading: "Aerodinamika: CoM vs CoP, Mach Wave Drag & Max-Q",
        detail:
          "Bila CoP (titik tekanan udara) berada di depan CoM (titik berat), roket menjadi tidak stabil dan mudah berbalik saat sudut serang (AoA) besar. Di sekitar Mach 0.85–1.35 terjadi lonjakan Wave Drag transonik disertai efek kondensasi Mach Vapor Cone."
      },
      {
        heading: "Torsi Asimetris, Heat Ablation & Batas Aman Parasut",
        detail:
          "Roket yang mesinnya tidak simetris terhadap CoM akan menerima torsi putar nyata. Heat Shield memiliki lapisan ablator yang terkikis saat menahan plasma > 900 K. Parasut memiliki batas kecepatan aman (< 280 m/s): jika ditekan terlalu cepat, statusnya ARMED dan menunggu kecepatan turun agar tidak sobek."
      }
    ]
  },
  {
    id: "controls",
    title: "5. Daftar Kontrol Keyboard & Sentuh",
    shortTitle: "Kontrol",
    intro:
      "Semua kontrol bisa dimainkan penuh lewat keyboard di desktop maupun tombol sentuh di layar HP/tablet.",
    steps: [
      {
        heading: "Propulsi & Staging",
        detail:
          "SPACE = Aktifkan Stage berikutnya · W / ↑ = Tambah Throttle · S / ↓ = Kurangi Throttle · Z = Throttle 100% (MAX) · X = Matikan Mesin (CUT)."
      },
      {
        heading: "Kemudi, SAS & Utilitas",
        detail:
          "A / ← = Putar Kiri (CCW) · D / → = Putar Kanan (CW) · T = Ganti Mode SAS (OFF / STAB / PRO / RET) · R = Toggle RCS · G = Landing Leg · P = Parachute."
      },
      {
        heading: "Navigasi, Peta & Waktu",
        detail:
          "M = Pindah Flight View ↔ Solar System Map · Titik (.) = Percepat Time Warp · Koma (,) = Perlambat Time Warp · + / - atau Scroll = Zoom · Drag di Map = Geser kamera · Klik Planet di Map = Lock Target."
      },
      {
        heading: "Shortcut Bengkel VAB",
        detail:
          "Klik part di katalog = Pasang · R = Putar part 90° · Delete / Backspace = Hapus part terpilih · Ctrl+Z = Undo · Drag latar belakang = Geser Infinite Grid · Klik ikon (i) = Lihat detail spesifikasi part."
      }
    ]
  }
];
