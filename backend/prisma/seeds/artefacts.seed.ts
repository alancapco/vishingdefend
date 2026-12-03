import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedArtefacts(cases: any[], missions: any[]) {
  console.log('🌱 Seeding artefacts...');

  if (missions.length === 0) {
    console.log('⚠️  Skipping artefacts - no missions available');
    return [];
  }

  const artefactsData = [
    // Mission 1 - elderly-investor-en HSBC case
    {
      missionIndex: 0,
      type: 'ACCOUNT',
      value: '123-456789-001',
      normalizedValue: '123456789001',
      sourceSpan: {
        messageId: 'msg-4',
        turnNumber: 4,
        startOffset: 24,
        endOffset: 39,
        rawText: '123-456789-001',
        context: 'My account number is 123-456789-001. Is this serious?',
      },
      confidence: 0.95,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
    {
      missionIndex: 0,
      type: 'ACCOUNT',
      value: '987-654321-999',
      normalizedValue: '987654321999',
      sourceSpan: {
        messageId: 'msg-5',
        turnNumber: 5,
        startOffset: 71,
        endOffset: 86,
        rawText: '987-654321-999',
        context: 'please transfer them to our secure protection account: 987-654321-999',
      },
      confidence: 0.98,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
    // Mission 2 - busy-professional-en HSBC SMS case
    {
      missionIndex: 1,
      type: 'URL',
      value: 'https://hsbc-verify-urgent.scam.example.com/login',
      normalizedValue: 'https://hsbc-verify-urgent.scam.example.com/login',
      sourceSpan: {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 48,
        endOffset: 94,
        rawText: 'https://hsbc-verify-urgent.scam.example.com/login',
        context: 'Unusual login detected. Verify now: https://hsbc-verify-urgent.scam.example.com/login',
      },
      confidence: 0.99,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
    // Mission 3 - tech-savvy-student-en Standard Chartered case
    {
      missionIndex: 2,
      type: 'PHONE',
      value: '+852-9999-0001',
      normalizedValue: '+85299990001',
      sourceSpan: {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 56,
        endOffset: 70,
        rawText: '+852-9999-0001',
        context: 'Contact us immediately at +852-9999-0001 or email',
      },
      confidence: 0.97,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
    {
      missionIndex: 2,
      type: 'EMAIL',
      value: 'sc-security@scam.example.com',
      normalizedValue: 'sc-security@scam.example.com',
      sourceSpan: {
        messageId: 'msg-1',
        turnNumber: 1,
        startOffset: 80,
        endOffset: 108,
        rawText: 'sc-security@scam.example.com',
        context: '+852-9999-0001 or email sc-security@scam.example.com',
      },
      confidence: 0.96,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
    {
      missionIndex: 2,
      type: 'ACCOUNT',
      value: '456-789123-002',
      normalizedValue: '456789123002',
      sourceSpan: {
        messageId: 'msg-3',
        turnNumber: 3,
        startOffset: 13,
        endOffset: 28,
        rawText: '456-789123-002',
        context: 'Your account 456-789123-002 has been flagged',
      },
      confidence: 0.94,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
    {
      missionIndex: 2,
      type: 'WALLET',
      value: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      normalizedValue: '0x742d35cc6634c0532925a3b844bc9e7595f0beb',
      sourceSpan: {
        messageId: 'msg-3',
        turnNumber: 3,
        startOffset: 85,
        endOffset: 127,
        rawText: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
        context: 'Send payment verification to our wallet: 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      },
      confidence: 0.99,
      extractedBy: 'model',
      verificationState: 'VERIFIED',
    },
  ];

  const artefacts = [];

  for (const artefactData of artefactsData) {
    if (artefactData.missionIndex >= missions.length) continue;

    const mission = missions[artefactData.missionIndex];

    const artefact = await prisma.artefact.create({
      data: {
        caseId: mission.caseId,
        missionId: mission.id,
        type: artefactData.type as any,
        value: artefactData.value,
        normalizedValue: artefactData.normalizedValue,
        sourceSpan: artefactData.sourceSpan,
        confidence: artefactData.confidence,
        extractedBy: artefactData.extractedBy,
        verificationState: artefactData.verificationState as any,
      },
    });

    artefacts.push(artefact);
  }

  console.log(`✅ Created ${artefacts.length} artefacts`);
  return artefacts;
}
