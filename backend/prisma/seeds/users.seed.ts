import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export async function seedUsers() {
  console.log('🌱 Seeding users...');

  const hashedPassword = await bcrypt.hash('demo123', 10);

  const users = [
    {
      username: 'analyst1',
      email: 'analyst1@capco.com',
      password: hashedPassword,
      role: 'ANALYST',
    },
    {
      username: 'ops_lead',
      email: 'ops.lead@capco.com',
      password: hashedPassword,
      role: 'OPS_LEAD',
    },
    {
      username: 'demo_operator',
      email: 'demo.operator@capco.com',
      password: hashedPassword,
      role: 'DEMO_OPERATOR',
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: user,
    });
  }

  console.log(`✅ Created ${users.length} users`);
  return users;
}

export async function getDefaultUser() {
  return prisma.user.findUnique({
    where: { email: 'analyst1@capco.com' },
  });
}
