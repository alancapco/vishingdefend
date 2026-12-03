#!/usr/bin/env tsx
/**
 * ThreatDefend Data Generator
 *
 * Generates configurable amounts of realistic test data for the application.
 *
 * Usage:
 *   npm run generate-data              # Default: 10 cases, 20 missions, 100 artefacts
 *   npm run generate-data -- --cases 50 --missions 100 --artefacts 500
 *   npm run generate-data -- --preset large
 */

import { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { addDays, subDays, addHours } from 'date-fns';

const prisma = new PrismaClient();

// ============================================================================
// Configuration
// ============================================================================

interface GeneratorConfig {
  cases: number;
  missions: number;
  artefacts: number;
  includeUsers?: boolean;
}

const PRESETS: Record<string, GeneratorConfig> = {
  small: { cases: 5, missions: 10, artefacts: 50 },
  default: { cases: 10, missions: 20, artefacts: 100 },
  medium: { cases: 25, missions: 50, artefacts: 250 },
  large: { cases: 50, missions: 100, artefacts: 500 },
  xlarge: { cases: 100, missions: 200, artefacts: 1000 },
};

// ============================================================================
// Data Templates
// ============================================================================

const BANKS = [
  'HSBC', 'Standard Chartered', 'Bank of China', 'Hang Seng Bank',
  'DBS Bank', 'Citibank', 'OCBC Bank', 'Bank of East Asia'
];

const SCAM_DOMAINS = [
  'secure-verify', 'account-login', 'banking-portal', 'customer-service',
  'verify-account', 'secure-access', 'online-banking', 'mobile-banking',
  'update-info', 'security-check', 'confirm-details', 'restore-access'
];

const SCAM_PHONE_PREFIXES = ['+852', '+86', '+65', '+60', '+886'];

const ACCOUNT_PATTERNS = [
  { type: 'HSBC', format: () => `${randomInt(100, 999)}-${randomInt(100000, 999999)}-${randomInt(100, 999)}` },
  { type: 'Standard Chartered', format: () => `${randomInt(10000000, 99999999)}` },
  { type: 'Bank of China', format: () => `${randomInt(1000, 9999)}-${randomInt(1000, 9999)}-${randomInt(1000, 9999)}` },
];

const CRYPTO_WALLETS = [
  () => `0x${randomBytes(20).toString('hex')}`, // Ethereum
  () => `bc1q${randomString(39, 'abcdefghijklmnopqrstuvwxyz0123456789')}`, // Bitcoin (SegWit)
  () => `1${randomString(33, '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz')}`, // Bitcoin (Legacy)
  () => `T${randomString(33, '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz')}`, // Tether TRC20
];

const SCAM_SCRIPTS = [
  "Your account has been temporarily suspended due to suspicious activity. Please verify your identity immediately.",
  "We've detected unusual login attempts from {location}. Click here to secure your account.",
  "Your online banking access will expire in 24 hours. Verify your details to continue using our services.",
  "Important: New security measures require you to update your account information.",
  "Congratulations! You've been selected for a cash reward. Provide your account details to claim.",
];

const PERSONA_NAMES = [
  'cautious-senior', 'tech-savvy-student', 'busy-professional',
  'elderly-retiree', 'small-business-owner', 'concerned-parent'
];

// ============================================================================
// Utility Functions
// ============================================================================

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function randomChoice<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function randomString(length: number, chars: string): string {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function generateHash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

function randomDate(start: Date, end: Date): Date {
  return new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
}

// ============================================================================
// Data Generators
// ============================================================================

function generateScamUrl(bank: string): string {
  const domain = randomChoice(SCAM_DOMAINS);
  const tld = randomChoice(['com', 'net', 'org', 'xyz', 'top']);
  const bankSlug = bank.toLowerCase().replace(/\s+/g, '-');
  return `https://${bankSlug}-${domain}.scam-${randomInt(1000, 9999)}.${tld}`;
}

function generateScamPhone(): string {
  const prefix = randomChoice(SCAM_PHONE_PREFIXES);
  const number = randomInt(10000000, 99999999);
  return `${prefix}${number}`;
}

function generateScamHandle(bank: string): string {
  const platform = randomChoice(['@', 'telegram:', 'whatsapp:']);
  const bankName = bank.replace(/\s+/g, '');
  const suffix = randomChoice(['Official', 'Support', 'Help', 'Service', 'HK', 'Asia']);
  return `${platform}${bankName}_${suffix}_${randomInt(100, 999)}`;
}

function generateAccount(): { type: string; value: string } {
  const pattern = randomChoice(ACCOUNT_PATTERNS);
  return {
    type: 'ACCOUNT',
    value: pattern.format(),
  };
}

function generateWallet(): { type: string; value: string } {
  const generator = randomChoice(CRYPTO_WALLETS);
  return {
    type: 'WALLET',
    value: generator(),
  };
}

function generateTranscript(turns: number): any {
  const messages = [];
  for (let i = 0; i < turns; i++) {
    messages.push({
      turn: i + 1,
      role: i % 2 === 0 ? 'scammer' : 'persona',
      content: i % 2 === 0
        ? `Scammer message turn ${i + 1}`
        : `Persona response turn ${i + 1}`,
      timestamp: new Date().toISOString(),
    });
  }
  return { messages, turnCount: turns };
}

// ============================================================================
// Main Generator Functions
// ============================================================================

async function ensureBaseData() {
  console.log('🔍 Checking base data...');

  // Ensure default user exists
  let user = await prisma.user.findFirst({ where: { username: 'analyst1' } });
  if (!user) {
    console.log('  Creating default users...');
    const bcrypt = await import('bcrypt');
    const hashedPassword = await bcrypt.hash('demo123', 10);

    user = await prisma.user.create({
      data: {
        username: 'analyst1',
        email: 'analyst1@threatdefend.demo',
        password: hashedPassword,
        role: 'ANALYST',
      },
    });
  }

  // Ensure personas exist
  let personas = await prisma.persona.findMany();
  if (personas.length === 0) {
    console.log('  Creating personas...');
    for (const name of PERSONA_NAMES) {
      await prisma.persona.create({
        data: {
          name,
          identity: `${name} persona`,
          backstory: `A ${name.replace(/-/g, ' ')} who may interact with scammers.`,
          permittedTopics: ['banking', 'general conversation'],
          prohibitedData: ['real credentials', 'real bank accounts'],
          language: 'en',
          owner: 'threatdefend',
          version: '1.0',
          isActive: true,
        },
      });
    }
    personas = await prisma.persona.findMany();
  }

  // Ensure allowlist targets exist
  let targets = await prisma.allowlistTarget.findMany();
  if (targets.length === 0) {
    console.log('  Creating allowlist targets...');
    for (let i = 0; i < 10; i++) {
      await prisma.allowlistTarget.create({
        data: {
          targetType: randomChoice(['PHONE', 'TELEGRAM_HANDLE', 'WHATSAPP', 'SYNTHETIC']),
          identifier: `target-${i + 1}`,
          description: `Test target ${i + 1}`,
          isActive: true,
        },
      });
    }
    targets = await prisma.allowlistTarget.findMany();
  }

  console.log('✅ Base data ready\n');
  return { user, personas, targets };
}

async function generateCases(count: number, userId: string): Promise<any[]> {
  console.log(`🌱 Generating ${count} cases...`);
  const cases = [];
  const startDate = subDays(new Date(), 30);
  const endDate = new Date();

  // Get existing case count to avoid duplicates
  const existingCaseCount = await prisma.case.count();
  const startNumber = existingCaseCount + 1;

  for (let i = 0; i < count; i++) {
    const bank = randomChoice(BANKS);
    const sourceType = randomChoice(['URL', 'SMS', 'CUSTOMER_SERVICE_HANDLE', 'SCREENSHOT']);
    let originalArtifact = '';
    let brandType = 'WEBSITE';

    switch (sourceType) {
      case 'URL':
        originalArtifact = generateScamUrl(bank);
        brandType = 'WEBSITE';
        break;
      case 'SMS':
        originalArtifact = `Your ${bank} account: ${randomChoice(SCAM_SCRIPTS)}`;
        brandType = 'SMS';
        break;
      case 'CUSTOMER_SERVICE_HANDLE':
        originalArtifact = generateScamHandle(bank);
        brandType = 'CUSTOMER_SERVICE';
        break;
      case 'SCREENSHOT':
        originalArtifact = `screenshot-${randomInt(1000, 9999)}.png`;
        brandType = randomChoice(['WEBSITE', 'APP']);
        break;
    }

    const detectedAt = randomDate(startDate, endDate);
    const caseNumber = `CASE-${new Date().getFullYear()}-${String(startNumber + i).padStart(6, '0')}`;

    const caseData = await prisma.case.create({
      data: {
        caseNumber,
        sourceType,
        sourceChannel: randomChoice(['customer-report', 'monitoring', 'partner-feed']),
        submitterRole: randomChoice(['analyst', 'ops', 'automated']),
        originalArtifact,
        originalHash: generateHash(originalArtifact),
        detectedAt,
        targetBank: bank,
        brandType,
        status: randomChoice(['OPEN', 'IN_PROGRESS', 'AWAITING_REVIEW', 'COMPLETED']),
        createdById: userId,
      },
    });

    cases.push(caseData);
  }

  console.log(`✅ Created ${cases.length} cases\n`);
  return cases;
}

async function generateMissions(
  cases: any[],
  personas: any[],
  targets: any[],
  userId: string,
  totalMissions: number
): Promise<any[]> {
  console.log(`🌱 Generating ${totalMissions} missions...`);
  const missions = [];

  // Get existing mission count to avoid duplicates
  const existingMissionCount = await prisma.mission.count();
  const startNumber = existingMissionCount + 1;

  for (let i = 0; i < totalMissions; i++) {
    const caseData = randomChoice(cases);
    const persona = randomChoice(personas);
    const target = randomChoice(targets);
    const missionNumber = `M-${String(startNumber + i).padStart(6, '0')}`;

    const state = randomChoice([
      'IDLE', 'ASSIGNED', 'ENGAGING', 'EXTRACTING',
      'AWAITING_ADJUDICATION', 'VERIFIED', 'COMPLETED'
    ]);

    const hasStarted = !['IDLE', 'ASSIGNED'].includes(state);
    const hasCompleted = ['VERIFIED', 'COMPLETED', 'EXPORTED'].includes(state);

    const startedAt = hasStarted ? addHours(caseData.detectedAt, randomInt(1, 24)) : null;
    const completedAt = hasCompleted && startedAt ? addHours(startedAt, randomInt(1, 6)) : null;

    const turnCount = hasStarted ? randomInt(3, 10) : 0;
    const transcript = hasStarted ? generateTranscript(turnCount) : null;

    const mission = await prisma.mission.create({
      data: {
        missionNumber,
        caseId: caseData.id,
        personaId: persona.id,
        targetId: target.id,
        extractionGoal: randomChoice(['MULE_ACCOUNT', 'WALLET', 'URL', 'HANDLE', 'ALL']),
        maxTurns: randomInt(8, 15),
        state,
        stateHistory: [
          { state: 'IDLE', timestamp: caseData.createdAt.toISOString() },
          ...(hasStarted ? [{ state, timestamp: startedAt!.toISOString() }] : []),
        ],
        transcript,
        startedAt,
        completedAt,
        createdById: userId,
      },
    });

    missions.push(mission);
  }

  console.log(`✅ Created ${missions.length} missions\n`);
  return missions;
}

async function generateArtefacts(
  cases: any[],
  missions: any[],
  totalArtefacts: number
): Promise<any[]> {
  console.log(`🌱 Generating ${totalArtefacts} artefacts...`);
  const artefacts = [];

  // Only use missions that have started
  const activeMissions = missions.filter(m => m.startedAt);

  for (let i = 0; i < totalArtefacts; i++) {
    const mission = activeMissions.length > 0 ? randomChoice(activeMissions) : null;
    const caseData = mission ? cases.find(c => c.id === mission.caseId) : randomChoice(cases);

    if (!caseData) continue;

    const artefactType = randomChoice(['ACCOUNT', 'WALLET', 'URL', 'PHONE', 'EMAIL', 'HANDLE']);
    let value = '';
    let normalizedValue = '';

    switch (artefactType) {
      case 'ACCOUNT':
        const acc = generateAccount();
        value = acc.value;
        normalizedValue = value.replace(/[-\s]/g, '');
        break;
      case 'WALLET':
        const wallet = generateWallet();
        value = wallet.value;
        normalizedValue = value.toLowerCase();
        break;
      case 'URL':
        value = generateScamUrl(caseData.targetBank);
        normalizedValue = value.toLowerCase();
        break;
      case 'PHONE':
        value = generateScamPhone();
        normalizedValue = value.replace(/[^0-9]/g, '');
        break;
      case 'EMAIL':
        value = `scammer${randomInt(100, 999)}@${randomChoice(['gmail', 'hotmail', 'yahoo'])}.com`;
        normalizedValue = value.toLowerCase();
        break;
      case 'HANDLE':
        value = generateScamHandle(caseData.targetBank);
        normalizedValue = value.replace(/[@:]/g, '').toLowerCase();
        break;
    }

    const turnNumber = mission ? randomInt(1, mission.transcript?.turnCount || 5) : 1;
    const sourceSpan = {
      messageId: `msg-${randomBytes(8).toString('hex')}`,
      turnNumber,
      startOffset: randomInt(0, 50),
      endOffset: randomInt(50, 100),
      rawText: value,
      context: `...extracted context containing ${value} from conversation...`,
    };

    const verificationState = randomChoice([
      'EXTRACTED', 'EXTRACTED', 'EXTRACTED', // Weight toward EXTRACTED
      'REVIEWED', 'VERIFIED', 'REJECTED'
    ]);

    const artefact = await prisma.artefact.create({
      data: {
        caseId: caseData.id,
        missionId: mission?.id || null,
        type: artefactType,
        value,
        normalizedValue,
        sourceSpan,
        verificationState,
        confidence: randomFloat(0.6, 0.99),
        extractedBy: 'ai-extractor-v1',
        extractedAt: mission?.startedAt || caseData.createdAt,
        firstSeen: mission?.startedAt || caseData.createdAt,
        lastSeen: mission?.completedAt || mission?.startedAt || caseData.createdAt,
        occurrenceCount: randomInt(1, 5),
      },
    });

    artefacts.push(artefact);
  }

  console.log(`✅ Created ${artefacts.length} artefacts\n`);
  return artefacts;
}

// ============================================================================
// CLI & Main
// ============================================================================

function parseArgs(): GeneratorConfig {
  const args = process.argv.slice(2);

  // Check for preset
  const presetIndex = args.indexOf('--preset');
  if (presetIndex !== -1 && args[presetIndex + 1]) {
    const presetName = args[presetIndex + 1];
    if (PRESETS[presetName]) {
      console.log(`📋 Using preset: ${presetName}`);
      return PRESETS[presetName];
    }
  }

  // Parse individual arguments
  const config: GeneratorConfig = { ...PRESETS.default };

  const casesIndex = args.indexOf('--cases');
  if (casesIndex !== -1) config.cases = parseInt(args[casesIndex + 1]) || config.cases;

  const missionsIndex = args.indexOf('--missions');
  if (missionsIndex !== -1) config.missions = parseInt(args[missionsIndex + 1]) || config.missions;

  const artefactsIndex = args.indexOf('--artefacts');
  if (artefactsIndex !== -1) config.artefacts = parseInt(args[artefactsIndex + 1]) || config.artefacts;

  return config;
}

async function main() {
  console.log('╔════════════════════════════════════════╗');
  console.log('║   ThreatDefend Data Generator          ║');
  console.log('╚════════════════════════════════════════╝\n');

  const config = parseArgs();

  console.log('📊 Configuration:');
  console.log(`   Cases: ${config.cases}`);
  console.log(`   Missions: ${config.missions}`);
  console.log(`   Artefacts: ${config.artefacts}\n`);

  try {
    // Ensure base data exists
    const { user, personas, targets } = await ensureBaseData();

    // Generate data
    const cases = await generateCases(config.cases, user.id);
    const missions = await generateMissions(cases, personas, targets, user.id, config.missions);
    const artefacts = await generateArtefacts(cases, missions, config.artefacts);

    // Update system config
    await prisma.systemConfig.upsert({
      where: { key: 'fixture_version' },
      update: {
        value: {
          version: '2.0.0-generated',
          seededAt: new Date().toISOString(),
          config,
        },
      },
      create: {
        key: 'fixture_version',
        value: {
          version: '2.0.0-generated',
          seededAt: new Date().toISOString(),
          config,
        },
      },
    });

    console.log('╔════════════════════════════════════════╗');
    console.log('║   ✅ Generation Complete!              ║');
    console.log('╚════════════════════════════════════════╝\n');
    console.log('📊 Summary:');
    console.log(`   Cases: ${cases.length}`);
    console.log(`   Missions: ${missions.length}`);
    console.log(`   Artefacts: ${artefacts.length}`);
    console.log(`\n🌐 Frontend: http://localhost:5173`);
    console.log(`🔧 API: http://localhost:3000\n`);

  } catch (error) {
    console.error('❌ Error generating data:', error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
