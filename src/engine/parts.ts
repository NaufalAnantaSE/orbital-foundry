import type { PartCategory, PartDefinition } from "./types";

export const PART_CATEGORIES: Array<{
  id: PartCategory;
  label: string;
  summary: string;
}> = [
  {
    id: "command",
    label: "Command",
    summary: "Otak roket (kapsul/probe) & kontrol sikap RCS. Wajib ada minimal 1 modul Command."
  },
  {
    id: "tanks",
    label: "Tanks & Aero",
    summary: "Tangki bahan bakar cair (LOX/RP-1) & hidung aerodinamis untuk mengurangi hambatan udara."
  },
  {
    id: "engines",
    label: "Engines",
    summary: "Mesin roket sea-level (dorong besar di atmosfer) hingga vakum & ion untuk luar angkasa."
  },
  {
    id: "staging",
    label: "Staging",
    summary: "Pemisah tahap (Separator) untuk membuang tangki kosong agar roket makin ringan."
  },
  {
    id: "aero",
    label: "Landing & Utility",
    summary: "Pelindung panas re-entry, parasut pendaratan atmosfer, kaki pendarat, dan panel surya."
  }
];

export const PARTS: PartDefinition[] = [
  // ── COMMAND & CONTROL ──────────────────────────────────────────
  {
    id: "capsule_mk1",
    name: "Capsule Mk1",
    shortName: "Capsule",
    category: "command",
    shape: "capsule",
    width: 2,
    height: 2,
    dryMass: 3.5,
    torque: 28,
    dragCoeff: 0.34,
    aeroArea: 1.4,
    maxTemp: 1550,
    isCommand: true,
    accent: "#CBD5E1",
    description: "Modul komando berawak dengan reaction wheel internal.",
    roleLabel: "Modul Komando Utama",
    usageTip:
      "Taruh di puncak roket. Pasang Parachute di atasnya dan Heat Shield 2w tepat di bawahnya agar awak selamat saat masuk kembali ke atmosfer Bumi.",
    physicsNote:
      "Bentuk kerucutnya menghasilkan hambatan udara rendah saat meluncur naik dan membantu stabilitas saat re-entry jika menghadap Retrograde. Reaction wheel memberi torsi 28 kN·m tanpa bahan bakar."
  },
  {
    id: "probe_core",
    name: "Avionics Probe",
    shortName: "Probe",
    category: "command",
    shape: "probe",
    width: 2,
    height: 1,
    dryMass: 0.8,
    torque: 16,
    dragCoeff: 0.65,
    aeroArea: 1.1,
    maxTemp: 1200,
    isCommand: true,
    accent: "#38BDF8",
    description: "Komputer navigasi tanpa awak ringan untuk satelit & lander.",
    roleLabel: "Komputer Otonom (Tanpa Awak)",
    usageTip:
      "Gunakan untuk satelit ringan, wahana menuju Mars/Venus, atau lander tanpa perlu pulang ke Bumi. Pasang Nose Cone di atasnya karena bentuknya kotak (drag tinggi).",
    physicsNote:
      "Massa kering hanya 0.8 ton (4× lebih ringan dari Capsule), sangat drastis meningkatkan total Δv misi antarplanet."
  },
  {
    id: "rcs_block",
    name: "RCS Thruster",
    shortName: "RCS",
    category: "command",
    shape: "rcs",
    width: 1,
    height: 1,
    dryMass: 0.25,
    torque: 24,
    dragCoeff: 0.2,
    aeroArea: 0.4,
    maxTemp: 1300,
    isRcs: true,
    accent: "#94A3B8",
    description: "Pendorong gas dingin mikro untuk manuver rotasi presisi di ruang hampa.",
    roleLabel: "Kontrol Sikap (Reaction Control)",
    usageTip:
      "Pasang berpasangan kiri-kanan (aktifkan Mirror X) pada tahap atas / lander. Nyalakan saat terbang lewat tombol RCS atau tombol R di keyboard.",
    physicsNote:
      "Di ruang hampa tidak ada udara untuk sirip/sayap, dan saat mesin mati tidak ada gimbal. RCS memberi torsi cepat (+24 kN·m per unit) untuk memutar roket berat sebelum burn."
  },

  // ── TANKS & AERO ───────────────────────────────────────────────
  {
    id: "tank_2x2",
    name: "Fuel Tank 2×2",
    shortName: "Tank 2×2",
    category: "tanks",
    shape: "tank",
    width: 2,
    height: 2,
    dryMass: 0.6,
    fuelCapacity: 5.4,
    dragCoeff: 0.55,
    aeroArea: 1.8,
    maxTemp: 1200,
    accent: "#E2E8F0",
    description: "Tangki kompak 5.4t bahan bakar untuk lander Bulan atau tahap akhir.",
    roleLabel: "Tangki Tahap Atas / Lander",
    usageTip:
      "Ideal dipasangkan dengan mesin Kolibri atau Ion untuk pendaratan Bulan atau manuver orbit akhir. Pastikan terhubung langsung tanpa terpotong Separator.",
    physicsNote:
      "Rasio massa basah/kering 10:1 (90% massa adalah propelan). Saat bahan bakar terbakar habis, pusat massa (CoM) bergeser secara dinamis."
  },
  {
    id: "tank_2x4",
    name: "Fuel Tank 2×4",
    shortName: "Tank 2×4",
    category: "tanks",
    shape: "tank",
    width: 2,
    height: 4,
    dryMass: 1.2,
    fuelCapacity: 10.8,
    dragCoeff: 0.55,
    aeroArea: 3.4,
    maxTemp: 1200,
    accent: "#E2E8F0",
    description: "Tangki standar 10.8t untuk tahap orbital maupun booster menengah.",
    roleLabel: "Tangki Orbital Standar",
    usageTip:
      "Kombinasi favorit dengan mesin Valiant untuk sirkularisasi Low Earth Orbit (LEO) dan transfer ke Bulan.",
    physicsNote:
      "Di sistem fisika ini, bahan bakar hanya disedot oleh mesin pada stage yang sama (terisolasi oleh Separator), sehingga tangki tahap atas tetap 100% penuh hingga stage bawah dilepas."
  },
  {
    id: "tank_2x6",
    name: "Fuel Tank 2×6",
    shortName: "Tank 2×6",
    category: "tanks",
    shape: "tank",
    width: 2,
    height: 6,
    dryMass: 1.8,
    fuelCapacity: 16.2,
    dragCoeff: 0.55,
    aeroArea: 5.0,
    maxTemp: 1200,
    accent: "#F8FAFC",
    description: "Tangki inti panjang 16.2t untuk booster tahap pertama.",
    roleLabel: "Tangki Booster Utama",
    usageTip:
      "Tumpuk di atas mesin Hawk untuk roket 2-tahap. Cocok juga dijadikan side booster kiri-kanan menggunakan Side Separator.",
    physicsNote:
      "Bodi panjang memperbesar momen inersia roket sehingga rotasi lebih stabil saat menembus zona transonik (Mach 0.85–1.35)."
  },
  {
    id: "tank_4x4",
    name: "Heavy Tank 4×4",
    shortName: "Tank 4×4",
    category: "tanks",
    shape: "tank",
    width: 4,
    height: 4,
    dryMass: 2.4,
    fuelCapacity: 22.6,
    dragCoeff: 0.65,
    aeroArea: 6.4,
    maxTemp: 1250,
    accent: "#F59E0B",
    description: "Tangki lebar kelas berat 4 meter berkapasitas 22.6t propelan.",
    roleLabel: "Tangki Heavy-Lift (4m)",
    usageTip:
      "Gunakan bersama Stage Separator 4w dan mesin Hawk atau Titan. Cocok untuk tahap kedua roket super-berat antarplanet.",
    physicsNote:
      "Lebar 4m menghasilkan luas penampang drag 2× lebih besar dari tangki 2m — wajib dipasangi fairing/nose atau tahap yang lebih ramping di atasnya."
  },
  {
    id: "tank_4x8",
    name: "Super Heavy 4×8",
    shortName: "Tank 4×8",
    category: "tanks",
    shape: "tank",
    width: 4,
    height: 8,
    dryMass: 4.8,
    fuelCapacity: 46.0,
    dragCoeff: 0.68,
    aeroArea: 12.5,
    maxTemp: 1250,
    accent: "#F59E0B",
    description: "Tangki kriogenik raksasa kelas Saturn/Starship (46t bahan bakar).",
    roleLabel: "Tangki Super-Heavy Booster",
    usageTip:
      "Dirancang khusus untuk mesin Titan Cluster (3,800 kN). Manfaatkan Infinite Build Area untuk menumpuk 3–5 core paralel menuju Mars & Venus!",
    physicsNote:
      "Massa basah 50.8 ton per tangki. Selalu pastikan TWR tahap 1 minimal 1.3 agar tidak kehilangan terlalu banyak Δv akibat gravity loss saat mendaki."
  },
  {
    id: "nose_cone_2",
    name: "Aerodynamic Cone",
    shortName: "Nose 2×2",
    category: "tanks",
    shape: "nosecone",
    width: 2,
    height: 2,
    dryMass: 0.45,
    fuelCapacity: 1.5,
    dragCoeff: 0.12,
    aeroArea: 0.55,
    maxTemp: 1700,
    accent: "#E2E8F0",
    description: "Kerucut hidung rendah-drag dengan sedikit tangki bahan bakar tambahan.",
    roleLabel: "Fairing Aerodinamis Depan",
    usageTip:
      "Pasang di puncak booster atau di atas Avionics Probe untuk membelah udara saat kecepatan supersonik.",
    physicsNote:
      "Koefisien drag hanya 0.12 (hampir 5× lebih licin dari ujung tangki tumpul) dan membantu menjaga Center of Pressure (CoP) tetap stabil di belakang CoM."
  },
  {
    id: "side_cone",
    name: "Booster Nose Cone",
    shortName: "Side Cone",
    category: "tanks",
    shape: "sidecone",
    width: 2,
    height: 2,
    dryMass: 0.35,
    dragCoeff: 0.14,
    aeroArea: 0.6,
    maxTemp: 1650,
    accent: "#E2E8F0",
    description: "Hidung miring khusus untuk booster samping (strap-on booster).",
    roleLabel: "Hidung Booster Samping",
    usageTip:
      "Pasang di puncak booster kiri & kanan dengan Mirror X aktif agar arah miringnya simetris menghadap inti roket.",
    physicsNote:
      "Mengurangi hambatan gelombang kejut (wave drag) secara signifikan pada kecepatan Mach 1 di zona Max-Q."
  },

  // ── ENGINES ────────────────────────────────────────────────────
  {
    id: "engine_kolibri",
    name: "Kolibri Lander",
    shortName: "Kolibri",
    category: "engines",
    shape: "engine",
    width: 2,
    height: 1,
    dryMass: 0.6,
    thrust: 140,
    ispVac: 345,
    ispAtm: 235,
    plumeStyle: "vacuum",
    gimbalDeg: 4,
    torque: 10,
    dragCoeff: 0.45,
    aeroArea: 1.2,
    maxTemp: 1600,
    stageable: true,
    accent: "#38BDF8",
    description: "Mesin vakum mini super efisien untuk pendarat Bulan & satelit.",
    roleLabel: "Mesin Vakum / Pendarat",
    usageTip:
      "Cocok untuk tahap 3 / Lunar Lander. Jangan dipakai untuk lepas landas dari permukaan Bumi karena dorongannya kecil dan efisiensi anjlok di udara tebal.",
    physicsNote:
      "Isp 345 s di ruang hampa (thrust 140 kN), namun turun ke ~95 kN di permukaan Bumi (1 atm) akibat tekanan udara melawan ekspansi nosel vakum."
  },
  {
    id: "engine_valiant",
    name: "Valiant Upper",
    shortName: "Valiant",
    category: "engines",
    shape: "engine",
    width: 2,
    height: 2,
    dryMass: 1.8,
    thrust: 420,
    ispVac: 330,
    ispAtm: 230,
    plumeStyle: "methalox",
    gimbalDeg: 5,
    torque: 20,
    dragCoeff: 0.5,
    aeroArea: 2.2,
    maxTemp: 1700,
    stageable: true,
    accent: "#60A5FA",
    description: "Mesin methalox tahap kedua untuk penyisipan orbit & transfer Bulan.",
    roleLabel: "Mesin Tahap Kedua (Orbital)",
    usageTip:
      "Nyalakan setelah Stage 1 dilepas di ketinggian > 15 km. Ideal untuk sirkularisasi orbit (menaikkan Pe > 30 km) dan burn menuju Bulan.",
    physicsNote:
      "Nosel ekspansi tinggi: optimal di vakum (420 kN, Isp 330 s). Di permukaan Bumi hanya menghasilkan ~293 kN karena back-pressure atmosfer."
  },
  {
    id: "engine_hawk",
    name: "Hawk Main Engine",
    shortName: "Hawk",
    category: "engines",
    shape: "engine",
    width: 2,
    height: 2,
    dryMass: 3.4,
    thrust: 1250,
    ispVac: 285,
    ispAtm: 262,
    plumeStyle: "kerolox",
    gimbalDeg: 6,
    torque: 38,
    dragCoeff: 0.55,
    aeroArea: 2.8,
    maxTemp: 1800,
    stageable: true,
    accent: "#F59E0B",
    description: "Mesin utama kerolox bertenaga besar (1,250 kN) untuk lepas landas atmosfer.",
    roleLabel: "Mesin Utama Lepas Landas (Sea-Level)",
    usageTip:
      "Pilihan terbaik untuk Stage 1 roket standar & booster samping. Masukkan ke Stage 1 agar langsung menyala saat tekan Space di landasan.",
    physicsNote:
      "Nosel sea-level mempertahankan 92% daya dorong di permukaan Bumi (~1,150 kN di 1 atm → 1,250 kN di vakum) dengan gimbal kuat 38 kN·m untuk kontrol Gravity Turn."
  },
  {
    id: "engine_titan",
    name: "Titan Cluster",
    shortName: "Titan 4w",
    category: "engines",
    shape: "engine",
    width: 4,
    height: 3,
    dryMass: 8.5,
    thrust: 3800,
    ispVac: 280,
    ispAtm: 256,
    plumeStyle: "kerolox",
    gimbalDeg: 6,
    torque: 95,
    dragCoeff: 0.7,
    aeroArea: 6.2,
    maxTemp: 1900,
    stageable: true,
    accent: "#EA580C",
    description: "Klaster mesin raksasa 3,800 kN untuk booster Super Heavy 4 meter.",
    roleLabel: "Mesin Super-Heavy Lifter",
    usageTip:
      "Pasang di bawah Super Heavy Tank 4×8. Mampu mengangkat muatan ratusan ton ke orbit Mars/Venus dengan mudah.",
    physicsNote:
      "Membakar ~1.4 ton propelan per detik pada throttle 100%. Gimbal 95 kN·m mampu menstabilkan roket sangat besar saat menembus Max-Q."
  },
  {
    id: "engine_ion",
    name: "Ion Thruster",
    shortName: "Ion",
    category: "engines",
    shape: "engine",
    width: 2,
    height: 1,
    dryMass: 0.45,
    thrust: 32,
    ispVac: 1250,
    ispAtm: 25,
    plumeStyle: "ion",
    gimbalDeg: 2,
    torque: 6,
    dragCoeff: 0.4,
    aeroArea: 1.0,
    maxTemp: 1400,
    stageable: true,
    accent: "#22D3EE",
    description: "Pendorong ion xenon berefisiensi ekstrem (Isp 1,250 s) khusus ruang hampa.",
    roleLabel: "Mesin Deep-Space Ultra Efisien",
    usageTip:
      "Hanya nyalakan setelah keluar dari atmosfer (ketinggian > 30 km). Meski dorongannya halus (32 kN), 1 tangki kecil bisa menghasilkan ribuan m/s Δv!",
    physicsNote:
      "Sesuai fisika nyata, thruster ion nyaris tidak menghasilkan gaya dorong di udara bertekanan (atmo loss > 95%), namun 4× lebih irit bahan bakar dibanding mesin kimia di vakum."
  },

  // ── STAGING & STRUCTURAL ───────────────────────────────────────
  {
    id: "sep_2",
    name: "Stage Separator 2w",
    shortName: "Sep 2w",
    category: "staging",
    shape: "separator",
    width: 2,
    height: 1,
    dryMass: 0.4,
    dragCoeff: 0.5,
    aeroArea: 1.0,
    maxTemp: 1400,
    stageable: true,
    isSeparator: true,
    accent: "#F59E0B",
    description: "Pemisah inline 2m yang melepaskan stage bawah kosong secara fisik.",
    roleLabel: "Pemisah Tahap Inline (2m)",
    usageTip:
      "Pasang di antara mesin tahap atas dan tangki tahap bawah. Masukkan ke nomor Stage yang SAMA dengan mesin tahap atas agar saat ditekan Space, booster lepas dan mesin atas langsung menyala.",
    physicsNote:
      "Juga berfungsi sebagai penyekat aliran bahan bakar antar stage dan memberi dorongan ejeksi fisik saat memisahkan booster bekas menjadi debris."
  },
  {
    id: "sep_4",
    name: "Stage Separator 4w",
    shortName: "Sep 4w",
    category: "staging",
    shape: "separator",
    width: 4,
    height: 1,
    dryMass: 0.9,
    dragCoeff: 0.6,
    aeroArea: 1.8,
    maxTemp: 1400,
    stageable: true,
    isSeparator: true,
    accent: "#F59E0B",
    description: "Pemisah inline kelas berat 4m untuk roket Super Heavy.",
    roleLabel: "Pemisah Tahap Berat (4m)",
    usageTip:
      "Gunakan untuk memisahkan core booster 4×8 atau Heavy Tank 4×4 setelah propelan stage 1 habis.",
    physicsNote:
      "Menyekat crossfeed propelan antar tahap dan melepaskan seluruh komponen yang tidak terhubung ke modul Command."
  },
  {
    id: "side_sep",
    name: "Side Separator",
    shortName: "Side Sep",
    category: "staging",
    shape: "sidesep",
    width: 1,
    height: 2,
    dryMass: 0.3,
    dragCoeff: 0.35,
    aeroArea: 0.8,
    maxTemp: 1350,
    stageable: true,
    isSeparator: true,
    isSideSeparator: true,
    accent: "#F59E0B",
    description: "Decoupler radial untuk melepaskan booster samping ke arah kiri/kanan.",
    roleLabel: "Pemisah Booster Samping",
    usageTip:
      "Aktifkan Mirror X, pasang di sisi kiri & kanan core utama, lalu tempel tangki booster samping di sebelahnya. Atur Stage-nya sebelum core utama dilepas.",
    physicsNote:
      "Saat diaktifkan, pegas piroteknik mendorong booster kosong menjauh secara lateral agar tidak menabrak core utama."
  },
  {
    id: "truss_2x2",
    name: "Structural Truss",
    shortName: "Truss",
    category: "staging",
    shape: "truss",
    width: 2,
    height: 2,
    dryMass: 0.25,
    dragCoeff: 0.4,
    aeroArea: 1.2,
    maxTemp: 1500,
    accent: "#64748B",
    description: "Rangka baja ringan untuk stasiun luar angkasa & lander berbadan lebar.",
    roleLabel: "Rangka Struktural Ringan",
    usageTip:
      "Gunakan untuk memperlebar dudukan Landing Leg agar lander lebih stabil saat mendarat, atau menyambung modul satelit/stasiun.",
    physicsNote:
      "Sangat ringan (0.25t) dan tidak memutus aliran bahan bakar (bukan separator), namun menambah sedikit drag di atmosfer."
  },

  // ── LANDING, RE-ENTRY & UTILITY ────────────────────────────────
  {
    id: "heat_shield_2",
    name: "Heat Shield 2w",
    shortName: "Shield 2w",
    category: "aero",
    shape: "heatshield",
    width: 2,
    height: 1,
    dryMass: 0.5,
    dragCoeff: 1.05,
    aeroArea: 2.2,
    maxTemp: 4200,
    isHeatShield: true,
    accent: "#D97706",
    description: "Perisai termal ablatif 4,200 K untuk menahan panas ekstrem re-entry.",
    roleLabel: "Pelindung Panas Re-Entry (2m)",
    usageTip:
      "Pasang tepat di bawah Capsule Mk1. Saat jatuh kembali ke atmosfer Bumi/Mars/Venus, aktifkan SAS RET (Retrograde) agar perisai selalu menghadap aliran plasma!",
    physicsNote:
      "Lapisan ablatif menyerap hingga 88% fluks panas aerodinamis bila menghadap aliran udara (AoA Retrograde). Jika kapsul miring menyamping, panas tetap bisa melelehkan bagian lain!"
  },
  {
    id: "heat_shield_4",
    name: "Heat Shield 4w",
    shortName: "Shield 4w",
    category: "aero",
    shape: "heatshield",
    width: 4,
    height: 1,
    dryMass: 1.2,
    dragCoeff: 1.35,
    aeroArea: 4.5,
    maxTemp: 4400,
    isHeatShield: true,
    accent: "#D97706",
    description: "Perisai panas ekstra lebar 4m untuk aerobraking & lander berat.",
    roleLabel: "Pelindung Panas Berat (4m)",
    usageTip:
      "Gunakan untuk misi pendaratan berat di Mars atau Venus dengan atmosfer pekat. Pastikan tetap mengarah Retrograde selama fase plasma.",
    physicsNote:
      "Luas permukaan besar memberikan efek aerobraking (pengereman atmosfer) kuat tanpa menghabiskan bahan bakar roket."
  },
  {
    id: "parachute",
    name: "Parachute",
    shortName: "Chute",
    category: "aero",
    shape: "parachute",
    width: 2,
    height: 1,
    dryMass: 0.35,
    dragCoeff: 0.28,
    aeroArea: 0.9,
    maxTemp: 1100,
    stageable: true,
    isParachute: true,
    accent: "#EF4444",
    description: "Parasut pemulihan atmosfer; aktifkan di bawah 3,500 m & < 280 m/s.",
    roleLabel: "Parasut Pendaratan Atmosfer",
    usageTip:
      "Pasang di puncak Capsule dan atur sebagai Stage terakhir (atau tekan P / tombol CHUTE saat turun). Bisa di-arm lebih awal — kanopi otomatis mengembang begitu kecepatan turun aman < 280 m/s & ketinggian < 3,500 m!",
    physicsNote:
      "Hanya bekerja di planet beratmosfer (Bumi, Mars, Venus) — tidak berfungsi di Bulan yang hampa udara! Di dunia nyata, parasut menunggu kecepatan aman agar kanopi tidak sobek."
  },
  {
    id: "landing_leg",
    name: "Landing Leg",
    shortName: "Leg",
    category: "aero",
    shape: "leg",
    width: 1,
    height: 2,
    dryMass: 0.3,
    dragCoeff: 0.25,
    aeroArea: 1.4,
    maxTemp: 1400,
    stageable: true,
    isLandingLeg: true,
    accent: "#10B981",
    description: "Kaki pendarat lipat peredam kejut untuk pendaratan Bulan & Mars.",
    roleLabel: "Kaki Pendarat (Shock Absorber)",
    usageTip:
      "Pasang berpasangan kiri-kanan (Mirror X) di sisi bawah lander. Buka sebelum menyentuh tanah lewat tombol LEGS atau tombol G.",
    physicsNote:
      "Meningkatkan batas kecepatan aman pendaratan dari 15 m/s menjadi 24 m/s serta melebarkan tumpuan bawah wahana."
  },
  {
    id: "solar_panel",
    name: "Solar Array",
    shortName: "Solar",
    category: "aero",
    shape: "solar",
    width: 1,
    height: 2,
    dryMass: 0.2,
    dragCoeff: 0.25,
    aeroArea: 1.8,
    maxTemp: 1200,
    stageable: true,
    isSolar: true,
    accent: "#38BDF8",
    description: "Sayap panel surya lipat untuk satelit & stasiun orbital.",
    roleLabel: "Panel Surya Orbital",
    usageTip:
      "Lipat selama mendaki atmosfer agar tidak menambah hambatan udara. Buka setelah mencapai ruang angkasa (> 30 km) via tombol SOLAR.",
    physicsNote:
      "Saat terbentang penuh di atmosfer, sayap panel menambah luas penampang drag secara drastis — selalu buka hanya di vakum."
  }
];

export const PARTS_BY_ID: Record<string, PartDefinition> = Object.fromEntries(
  PARTS.map((p) => [p.id, p])
);

export function getPartDef(id: string): PartDefinition {
  return PARTS_BY_ID[id] ?? PARTS[0];
}

export function getEffectiveDims(
  def: PartDefinition,
  rotation: number
): { w: number; h: number } {
  const norm = ((rotation % 360) + 360) % 360;
  if (norm === 90 || norm === 270) {
    return { w: def.height, h: def.width };
  }
  return { w: def.width, h: def.height };
}
