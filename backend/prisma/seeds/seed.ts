import { PrismaClient } from '@prisma/client';
import { seedUsers, getDefaultUser } from './users.seed.js';
import { seedPersonas } from './personas.seed.js';
import { seedAllowlist } from './allowlist.seed.js';
import { seedCases } from './cases.seed.js';
import { seedMissions } from './missions.seed.js';
import { seedArtefacts } from './artefacts.seed.js';
import { seedVictimPersonas } from './victim-personas.seed.js';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...\n');

  try {
    // 1. Seed users
    await seedUsers();
    const defaultUser = await getDefaultUser();
    if (!defaultUser) {
      throw new Error('Failed to create default user');
    }

    // 2. Seed personas
    const personas = await seedPersonas();

    // 3. Seed allowlist targets
    const targets = await seedAllowlist();

    // 4. Seed cases
    const cases = await seedCases(defaultUser.id);

    // 5. Seed missions
    const missions = await seedMissions(cases, personas, targets, defaultUser.id);

    // 6. Seed artefacts
    const artefacts = await seedArtefacts(cases, missions);

    // 7. Seed victim personas (for simulation mode)
    const victimPersonas = await seedVictimPersonas();

    // 8. Initialize system config
    console.log('🌱 Initializing system config...');
    await prisma.systemConfig.upsert({
      where: { key: 'kill_switch' },
      update: {},
      create: {
        key: 'kill_switch',
        value: { enabled: false },
      },
    });

    await prisma.systemConfig.upsert({
      where: { key: 'fixture_version' },
      update: {},
      create: {
        key: 'fixture_version',
        value: { version: '1.0.0', seededAt: new Date().toISOString() },
      },
    });
    console.log('✅ System config initialized\n');

    console.log('✅ Database seeding completed successfully!\n');
    console.log('📊 Summary:');
    console.log(`   - Users: 3`);
    console.log(`   - Personas: ${personas.length}`);
    console.log(`   - Allowlist targets: ${targets.length}`);
    console.log(`   - Cases: ${cases.length}`);
    console.log(`   - Missions: ${missions.length}`);
    console.log(`   - Artefacts: ${artefacts.length}`);
    console.log(`   - Victim Personas: ${victimPersonas.length}`);
    console.log('\n🔑 Test credentials:');
    console.log('   Username: analyst1 / Password: demo123');
    console.log('   Username: ops_lead / Password: demo123');
    console.log('   Username: demo_operator / Password: demo123\n');
  } catch (error) {
    console.error('❌ Error during seeding:', error);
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
