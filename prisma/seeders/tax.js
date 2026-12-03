export async function seedTax(prisma) {
  let tax = await prisma.tax.findFirst({
    where: {
      type: "GST",
      rate: 18,
      deletedAt: null,
    },
  });

  if (!tax) {
    tax = await prisma.tax.create({
      data: {
        type: "GST",
        rate: 18,
      },
    });
  }

  return tax;
}