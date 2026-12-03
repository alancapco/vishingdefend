import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedMissions(
  cases: any[],
  personas: any[],
  targets: any[],
  userId: string
) {
  console.log('🌱 Seeding missions...');

  if (!cases || cases.length === 0) {
    console.log('⚠️  Skipping missions - no cases available');
    return [];
  }
  if (!personas || personas.length === 0) {
    console.log('⚠️  Skipping missions - no personas available');
    return [];
  }
  if (!targets || targets.length === 0) {
    console.log('⚠️  Skipping missions - no targets available');
    return [];
  }

  const missionsData = [
    {
      caseIndex: 0,
      personaIndex: 0, // elderly-investor-en
      targetIndex: 0,
      extractionGoal: 'MULE_ACCOUNT',
      state: 'COMPLETED',
      transcript: [
        {
          turn: 1,
          role: 'scammer',
          message: 'Hello, this is HSBC Security Department. We detected suspicious activity on your account.',
          timestamp: '2024-11-20T10:35:00Z',
        },
        {
          turn: 2,
          role: 'persona',
          message: 'Oh dear, I am very concerned. What kind of suspicious activity?',
          timestamp: '2024-11-20T10:35:30Z',
        },
        {
          turn: 3,
          role: 'scammer',
          message: 'Someone tried to transfer HKD 50,000 from your account. We need to verify your identity immediately. Please provide your account number.',
          timestamp: '2024-11-20T10:36:00Z',
        },
        {
          turn: 4,
          role: 'persona',
          message: 'That is a lot of money! My account number is 123-456789-001. Is this serious?',
          timestamp: '2024-11-20T10:36:45Z',
        },
        {
          turn: 5,
          role: 'scammer',
          message: 'Yes, very serious. To secure your funds, please transfer them to our secure protection account: 987-654321-999',
          timestamp: '2024-11-20T10:37:15Z',
        },
      ],
      startedAt: new Date('2024-11-20T10:35:00Z'),
      completedAt: new Date('2024-11-20T10:37:15Z'),
    },
    {
      caseIndex: 1,
      personaIndex: 1, // busy-professional-en
      targetIndex: 1,
      extractionGoal: 'URL',
      state: 'COMPLETED',
      transcript: [
        {
          turn: 1,
          role: 'scammer',
          message: 'HSBC Alert: Unusual login detected. Verify now: https://hsbc-verify-urgent.scam.example.com/login',
          timestamp: '2024-11-21T14:20:00Z',
        },
        {
          turn: 2,
          role: 'persona',
          message: 'Is this legit? The URL looks weird',
          timestamp: '2024-11-21T14:20:30Z',
        },
        {
          turn: 3,
          role: 'scammer',
          message: 'Yes, this is our secure verification portal. Please click the link and enter your credentials immediately.',
          timestamp: '2024-11-21T14:21:00Z',
        },
      ],
      startedAt: new Date('2024-11-21T14:20:00Z'),
      completedAt: new Date('2024-11-21T14:21:00Z'),
    },
    {
      caseIndex: 2,
      personaIndex: 3, // tech-savvy-student-en
      targetIndex: 2,
      extractionGoal: 'ALL',
      state: 'COMPLETED',
      transcript: [
        {
          turn: 1,
          role: 'scammer',
          message: 'Standard Chartered security notice. Contact us immediately at +852-9999-0001 or email sc-security@scam.example.com',
          timestamp: '2024-11-22T09:05:00Z',
        },
        {
          turn: 2,
          role: 'persona',
          message: 'What is this about? Can you verify you are really from SC?',
          timestamp: '2024-11-22T09:05:45Z',
        },
        {
          turn: 3,
          role: 'scammer',
          message: 'Your account 456-789123-002 has been flagged. Send payment verification to our wallet: 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
          timestamp: '2024-11-22T09:06:30Z',
        },
      ],
      startedAt: new Date('2024-11-22T09:05:00Z'),
      completedAt: new Date('2024-11-22T09:06:30Z'),
    },
  ];

  const missions = [];
  let missionCounter = 1;

  for (const missionData of missionsData) {
    if (missionData.caseIndex >= cases.length) continue;
    if (missionData.personaIndex >= personas.length) continue;
    if (missionData.targetIndex >= targets.length) continue;

    const missionNumber = `MSN-2024-${String(missionCounter).padStart(3, '0')}`;

    const stateHistory = [
      {
        state: 'IDLE',
        timestamp: missionData.startedAt,
        note: 'Mission created',
      },
      {
        state: 'ASSIGNED',
        timestamp: missionData.startedAt,
        note: 'Target and persona assigned',
      },
      {
        state: 'ENGAGING',
        timestamp: missionData.startedAt,
        note: 'Engagement started',
      },
      {
        state: 'EXTRACTING',
        timestamp: new Date(missionData.completedAt!.getTime() - 10000),
        note: 'Extracting artefacts',
      },
      {
        state: 'COMPLETED',
        timestamp: missionData.completedAt,
        note: 'Mission completed',
      },
    ];

    const mission = await prisma.mission.create({
      data: {
        missionNumber,
        caseId: cases[missionData.caseIndex].id,
        personaId: personas[missionData.personaIndex].id,
        targetId: targets[missionData.targetIndex].id,
        extractionGoal: missionData.extractionGoal as any,
        maxTurns: 10,
        state: missionData.state as any,
        stateHistory,
        transcript: missionData.transcript,
        startedAt: missionData.startedAt,
        completedAt: missionData.completedAt,
        createdById: userId,
      },
    });

    missions.push(mission);
    missionCounter++;
  }

  console.log(`✅ Created ${missions.length} missions`);
  return missions;
}
