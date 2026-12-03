import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedAllowlist() {
  console.log('🌱 Seeding allowlist targets...');

  const targets = [
    {
      targetType: 'SYNTHETIC',
      identifier: 'synthetic-scammer-001',
      description: 'Synthetic test target for HSBC impersonation case',
      isActive: true,
    },
    {
      targetType: 'SYNTHETIC',
      identifier: 'synthetic-scammer-002',
      description: 'Synthetic test target for Standard Chartered case',
      isActive: true,
    },
    {
      targetType: 'SYNTHETIC',
      identifier: 'synthetic-scammer-003',
      description: 'Synthetic test target for Bank of China case',
      isActive: true,
    },
    {
      targetType: 'PHONE',
      identifier: '+852-9999-0001',
      description: 'Allowlisted test phone number (not real)',
      isActive: true,
    },
    {
      targetType: 'PHONE',
      identifier: '+852-9999-0002',
      description: 'Allowlisted test phone number (not real)',
      isActive: true,
    },
    {
      targetType: 'EMAIL',
      identifier: 'scam-test-001@example.com',
      description: 'Allowlisted test email (controlled)',
      isActive: true,
    },
    {
      targetType: 'EMAIL',
      identifier: 'scam-test-002@example.com',
      description: 'Allowlisted test email (controlled)',
      isActive: true,
    },
    {
      targetType: 'TELEGRAM_HANDLE',
      identifier: '@test_scammer_01',
      description: 'Allowlisted test Telegram handle',
      isActive: true,
    },
    {
      targetType: 'WHATSAPP',
      identifier: '+852-9999-0003',
      description: 'Allowlisted test WhatsApp number',
      isActive: true,
    },
    {
      targetType: 'SYNTHETIC',
      identifier: 'synthetic-scammer-004',
      description: 'Synthetic test target for Hang Seng Bank case',
      isActive: true,
    },
  ];

  for (const target of targets) {
    await prisma.allowlistTarget.upsert({
      where: {
        targetType_identifier: {
          targetType: target.targetType as any,
          identifier: target.identifier,
        },
      },
      update: {},
      create: target,
    });
  }

  console.log(`✅ Created ${targets.length} allowlist targets`);
  return targets;
}
