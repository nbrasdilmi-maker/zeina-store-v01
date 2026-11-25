/**
 * زينة ستور — بذور المحافظات اليمنية (بيانات أساس لرسوم التوصيل)
 * عملية آمنة ومتكررة (idempotent) — لا تلمس المحافظات المضافة يدوياً.
 */
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();

const GOVERNORATES = [
  { name: "Sanaa", nameAr: "صنعاء", deliveryFee: 1500 },
  { name: "Aden", nameAr: "عدن", deliveryFee: 2500 },
  { name: "Taiz", nameAr: "تعز", deliveryFee: 2000 },
  { name: "Hodeidah", nameAr: "الحديدة", deliveryFee: 2000 },
  { name: "Ibb", nameAr: "إب", deliveryFee: 1800 },
  { name: "Hadramout", nameAr: "حضرموت", deliveryFee: 3500 },
  { name: "Marib", nameAr: "مأرب", deliveryFee: 3000 },
  { name: "Dhamar", nameAr: "ذمار", deliveryFee: 2000 },
  { name: "Saada", nameAr: "صعدة", deliveryFee: 2200 },
  { name: "Amran", nameAr: "عمران", deliveryFee: 1800 },
  { name: "Shabwah", nameAr: "شبوة", deliveryFee: 3200 },
  { name: "Dakhil", nameAr: "المكلا", deliveryFee: 1800 },
  { name: "Lahj", nameAr: "لحج", deliveryFee: 2200 },
  { name: "Abyan", nameAr: "أبين", deliveryFee: 2800 },
  { name: "Raymah", nameAr: "الريمه", deliveryFee: 2200 },
  { name: "Al Jawf", nameAr: "الجوف", deliveryFee: 2800 },
  { name: "Al Mahrah", nameAr: "المهرة", deliveryFee: 3800 },
  { name: "Al Bayda", nameAr: "البيضاء", deliveryFee: 2800 },
  { name: "Hajjah", nameAr: "حجة", deliveryFee: 2200 },
  { name: "Socotra", nameAr: "سقطرى", deliveryFee: 4500 },
  { name: "Mahra", nameAr: "المحرة", deliveryFee: 3800 },
];

(async () => {
  let created = 0;
  let updated = 0;

  for (const gov of GOVERNORATES) {
    const existing = await db.governorate.findFirst({
      where: { name: gov.name },
      select: { id: true, deliveryFee: true },
    });

    if (!existing) {
      await db.governorate.create({ data: gov });
      created += 1;
    } else if (existing.deliveryFee === 0 && gov.deliveryFee > 0) {
      // لا نلمس السعر الذي عدّله الأدمن إلا إذا كان صفراً
      await db.governorate.update({
        where: { id: existing.id },
        data: { deliveryFee: gov.deliveryFee, nameAr: gov.nameAr },
      });
      updated += 1;
    }
  }

  const total = await db.governorate.count();
  console.log(
    `GOVERNORATES_DONE created=${created} updated=${updated} total=${total}`,
  );
})()
  .catch((error) => {
    console.error("GOVERNORATES_ERROR", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
