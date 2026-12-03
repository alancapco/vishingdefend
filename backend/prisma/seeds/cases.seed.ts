import { PrismaClient } from '@prisma/client';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

function generateHash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export async function seedCases(userId: string) {
  console.log('🌱 Seeding cases...');

  const casesData = [
    {
      sourceType: 'URL',
      sourceChannel: 'customer-report',
      submitterRole: 'analyst',
      originalArtifact: 'https://hsbc-secure-login-verify.scam.example.com',
      targetBank: 'HSBC',
      brandType: 'WEBSITE',
      detectedAt: new Date('2024-11-20T10:30:00Z'),
    },
    {
      sourceType: 'SMS',
      sourceChannel: 'monitoring',
      submitterRole: 'analyst',
      originalArtifact: 'Your HSBC account has been suspended. Verify here: https://hsbc-verify.scam.example.com',
      targetBank: 'HSBC',
      brandType: 'SMS',
      detectedAt: new Date('2024-11-21T14:15:00Z'),
    },
    {
      sourceType: 'URL',
      sourceChannel: 'customer-report',
      submitterRole: 'analyst',
      originalArtifact: 'https://standardchartered-online-banking.scam.example.com',
      targetBank: 'Standard Chartered',
      brandType: 'WEBSITE',
      detectedAt: new Date('2024-11-22T09:00:00Z'),
    },
    {
      sourceType: 'CUSTOMER_SERVICE_HANDLE',
      sourceChannel: 'monitoring',
      submitterRole: 'analyst',
      originalArtifact: '@HSBC_Support_Official_HK',
      targetBank: 'HSBC',
      brandType: 'CUSTOMER_SERVICE',
      detectedAt: new Date('2024-11-23T16:45:00Z'),
    },
    {
      sourceType: 'SMS',
      sourceChannel: 'customer-report',
      submitterRole: 'analyst',
      originalArtifact: '恒生銀行: 您的賬戶出現異常交易，請立即致電 +852-9999-0001 確認',
      targetBank: 'Hang Seng Bank',
      brandType: 'SMS',
      detectedAt: new Date('2024-11-24T11:20:00Z'),
    },
    {
      sourceType: 'URL',
      sourceChannel: 'monitoring',
      submitterRole: 'analyst',
      originalArtifact: 'https://boc-hk-ebanking-login.scam.example.com',
      targetBank: 'Bank of China (Hong Kong)',
      brandType: 'WEBSITE',
      detectedAt: new Date('2024-11-25T08:30:00Z'),
    },
    {
      sourceType: 'SMS',
      sourceChannel: 'customer-report',
      submitterRole: 'analyst',
      originalArtifact: 'Standard Chartered: Urgent security alert. Click here to verify: http://sc-verify.scam.example.com',
      targetBank: 'Standard Chartered',
      brandType: 'SMS',
      detectedAt: new Date('2024-11-26T13:00:00Z'),
    },
    {
      sourceType: 'CUSTOMER_SERVICE_HANDLE',
      sourceChannel: 'monitoring',
      submitterRole: 'analyst',
      originalArtifact: '@BankOfChina_HK_Support',
      targetBank: 'Bank of China (Hong Kong)',
      brandType: 'CUSTOMER_SERVICE',
      detectedAt: new Date('2024-11-27T10:15:00Z'),
    },
  ];

  const cases = [];
  let caseCounter = 1;

  for (const caseData of casesData) {
    const caseNumber = `IMP-2024-${String(caseCounter).padStart(3, '0')}`;
    const originalHash = generateHash(caseData.originalArtifact);

    const existingCase = await prisma.case.findFirst({
      where: { originalHash },
    });

    if (existingCase) {
      cases.push(existingCase);
      caseCounter++;
      continue;
    }

    const newCase = await prisma.case.create({
      data: {
        caseNumber,
        sourceType: caseData.sourceType as any,
        sourceChannel: caseData.sourceChannel,
        submitterRole: caseData.submitterRole,
        originalArtifact: caseData.originalArtifact,
        originalHash,
        detectedAt: caseData.detectedAt,
        brandType: caseData.brandType as any,
        targetBank: caseData.targetBank,
        status: caseCounter <= 3 ? 'OPEN' : caseCounter <= 5 ? 'IN_PROGRESS' : 'AWAITING_REVIEW',
        createdById: userId,
      },
    });
    cases.push(newCase);
    caseCounter++;
  }

  console.log(`✅ Created ${cases.length} cases`);
  return cases;
}
