import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");
  const passwordHash = await bcrypt.hash("Admin@123456", 12);

  const superTenant = await prisma.tenant.upsert({
    where: { slug: "intelliwave-admin" },
    update: {},
    create: { name: "IntelliWave Technologies", slug: "intelliwave-admin", email: "admin@intelliwave.app", tier: "UNLIMITED", status: "ACTIVE" },
  });

  const superOrg = await prisma.organization.create({
    data: { tenantId: superTenant.id, name: "IntelliWave Technologies", isDefault: true },
  });

  const headOffice = await prisma.branch.create({
    data: { organizationId: superOrg.id, name: "Head Office", isHeadquarters: true },
  });

  await prisma.user.upsert({
    where: { email: "admin@intelliwave.app" },
    update: {},
    create: { tenantId: superTenant.id, organizationId: superOrg.id, branchId: headOffice.id, email: "admin@intelliwave.app", passwordHash, firstName: "Super", lastName: "Admin", role: "SUPER_ADMIN", status: "ACTIVE" },
  });

  const demoTenant = await prisma.tenant.upsert({
    where: { slug: "acme-retail" },
    update: {},
    create: { name: "Acme Retail Ltd", slug: "acme-retail", email: "info@acmeretail.com", tier: "PROFESSIONAL", status: "TRIAL" },
  });

  const demoOrg = await prisma.organization.create({ data: { tenantId: demoTenant.id, name: "Acme Retail Ltd", isDefault: true } });
  const demoBranch = await prisma.branch.create({ data: { organizationId: demoOrg.id, name: "Main Branch", isHeadquarters: true } });
  const demoHash = await bcrypt.hash("Demo@123456", 12);

  await prisma.user.create({
    data: { tenantId: demoTenant.id, organizationId: demoOrg.id, branchId: demoBranch.id, email: "admin@acme-retail.com", passwordHash: demoHash, firstName: "Demo", lastName: "Admin", role: "TENANT_ADMIN", status: "ACTIVE" },
  });

  await prisma.subscription.create({ data: { tenantId: demoTenant.id, plan: "Professional", status: "ACTIVE", amount: 2999 } });

  for (const catName of ["Beverages", "Snacks", "Dairy", "Bakery", "Personal Care"]) {
    await prisma.category.create({ data: { tenantId: demoTenant.id, name: catName, slug: catName.toLowerCase().replace(/\s+/g, "-") } });
  }

  const warehouse = await prisma.warehouse.create({ data: { tenantId: demoTenant.id, branchId: demoBranch.id, name: "Main Warehouse" } });

  const products = [
    { name: "Mineral Water 500ml", sku: "BEV-001", costPrice: 25, sellingPrice: 50 },
    { name: "Soda 350ml", sku: "BEV-002", costPrice: 30, sellingPrice: 60 },
    { name: "Potato Chips 50g", sku: "SNK-001", costPrice: 40, sellingPrice: 80 },
    { name: "Fresh Milk 1L", sku: "DRY-001", costPrice: 55, sellingPrice: 110 },
    { name: "White Bread", sku: "BAK-001", costPrice: 35, sellingPrice: 70 },
  ];

  for (const prod of products) {
    const product = await prisma.product.create({ data: { tenantId: demoTenant.id, ...prod } });
    await prisma.stockItem.create({ data: { productId: product.id, warehouseId: warehouse.id, quantity: Math.floor(Math.random() * 100) + 20 } });
  }

  console.log("Database seeded successfully!");
  console.log("Login: admin@intelliwave.app / Admin@123456");
  console.log("Demo:  admin@acme-retail.com / Demo@123456");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
