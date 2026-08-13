import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await argon2.hash('Password123!');

  const org = await prisma.organization.upsert({
    where: { id: 'seed-org-1' },
    update: {},
    create: {
      id: 'seed-org-1',
      name: 'Demo Organization',
    },
  });

  const user = await prisma.user.upsert({
    where: { email: 'demo@pixflow.dev' },
    update: {},
    create: {
      email: 'demo@pixflow.dev',
      passwordHash,
      name: 'Demo User',
    },
  });

  await prisma.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: org.id, userId: user.id } },
    update: {},
    create: {
      organizationId: org.id,
      userId: user.id,
      role: 'OWNER',
    },
  });

  console.log('Seed complete. Demo user: demo@pixflow.dev / Password123!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
