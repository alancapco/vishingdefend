import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function seedVictimPersonas() {
  console.log('🌱 Seeding victim personas...');

  const personas = [
    {
      name: 'Margaret Chen',
      age: 68,
      occupation: 'Retired Primary School Teacher',
      backstory:
        'Recently inherited $500,000 from late husband. Looking to invest for grandchildren\'s education. Lives alone, relies on bank teller for most transactions.',
      photoUrl: '/personas/margaret-chen.jpg',
      trustLevel: 'HIGH',
      techLiteracy: 'LOW',
      urgencySensitivity: 'MEDIUM',
      disclosurePattern: {
        afterTurns: 4,
        triggers: ['investment', 'government', 'guaranteed', 'exclusive', 'opportunity'],
      },
      languageStyle: {
        formality: 'polite',
        vocabulary: 'simple',
        sentenceLength: 'medium',
      },
    },
    {
      name: 'David Wong',
      age: 45,
      occupation: 'Bank Executive at HSBC',
      backstory:
        'Managing Director in corporate banking. Extremely busy, handles multiple accounts. Often multitasking during calls.',
      photoUrl: '/personas/david-wong.jpg',
      trustLevel: 'MEDIUM',
      techLiteracy: 'HIGH',
      urgencySensitivity: 'HIGH',
      disclosurePattern: {
        afterTurns: 3,
        triggers: ['security', 'urgent', 'verify', 'immediate', 'suspicious'],
      },
      languageStyle: {
        formality: 'professional',
        vocabulary: 'business',
        sentenceLength: 'short',
      },
    },
    {
      name: 'Susan Li',
      age: 35,
      occupation: 'Working Mother, Marketing Manager',
      backstory:
        'Has 7-year-old daughter. Recently received phishing SMS about school emergency. Extremely protective of child.',
      photoUrl: '/personas/susan-li.jpg',
      trustLevel: 'MEDIUM',
      techLiteracy: 'MEDIUM',
      urgencySensitivity: 'EXTREME',
      disclosurePattern: {
        afterTurns: 2,
        triggers: ['child', 'daughter', 'school', 'emergency', 'hospital', 'urgent'],
      },
      languageStyle: {
        formality: 'casual',
        vocabulary: 'modern',
        sentenceLength: 'medium',
      },
    },
    {
      name: 'James Tan',
      age: 72,
      occupation: 'Retired Civil Servant',
      backstory:
        'Worked for Hong Kong government for 40 years. Has significant retirement savings. Very law-abiding, fears legal trouble.',
      photoUrl: '/personas/james-tan.jpg',
      trustLevel: 'VERY_HIGH',
      techLiteracy: 'VERY_LOW',
      urgencySensitivity: 'MEDIUM',
      disclosurePattern: {
        afterTurns: 5,
        triggers: ['government', 'official', 'tax', 'police', 'legal', 'authority'],
      },
      languageStyle: {
        formality: 'formal',
        vocabulary: 'traditional',
        sentenceLength: 'long',
      },
    },
    {
      name: 'Emily Ng',
      age: 28,
      occupation: 'Junior Investment Banker',
      backstory:
        'Recent MBA graduate, high income. Interested in cryptocurrency and alternative investments. FOMO-driven. 後生投資銀行家，鍾意炒crypto，驚執輸。(Young investment banker, likes crypto trading, fears missing out.)',
      photoUrl: '/personas/emily-ng.jpg',
      trustLevel: 'LOW',
      techLiteracy: 'HIGH',
      urgencySensitivity: 'LOW',
      disclosurePattern: {
        afterTurns: 6,
        triggers: ['exclusive', 'high-return', 'crypto', 'limited', 'opportunity', 'investment', '獨家', '高回報', '限額'],
      },
      languageStyle: {
        formality: 'casual',
        vocabulary: 'finance',
        sentenceLength: 'short',
        language: 'zh-HK', // Cantonese (Hong Kong Traditional Chinese)
      },
    },
    {
      name: '王芳 (Wang Fang)',
      age: 52,
      occupation: 'Small Business Owner (Mainland Immigrant)',
      backstory:
        '从深圳移居香港10年，经营小餐馆。不太会说广东话和英文，主要使用微信。有一些积蓄但对香港法律系统不熟悉。非常害怕中国公安和政府部门。(Moved from Shenzhen to Hong Kong 10 years ago, runs a small restaurant. Limited Cantonese and English, mainly uses WeChat. Has some savings but unfamiliar with HK legal system. Very afraid of mainland Chinese police and government authorities.)',
      photoUrl: '/personas/wang-fang.jpg',
      trustLevel: 'VERY_HIGH',
      techLiteracy: 'LOW',
      urgencySensitivity: 'HIGH',
      disclosurePattern: {
        afterTurns: 3,
        triggers: ['公安', '政府', '中国', '违法', '逮捕', 'police', 'government', 'illegal', 'arrest'],
      },
      languageStyle: {
        formality: 'casual',
        vocabulary: 'simple',
        sentenceLength: 'short',
        language: 'zh-CN', // Mandarin (Simplified Chinese)
      },
    },
  ];

  for (const persona of personas) {
    await prisma.victimPersona.upsert({
      where: { name: persona.name },
      update: persona,
      create: persona,
    });
  }

  const count = await prisma.victimPersona.count();
  console.log(`✅ Victim personas seeded (${count} total)\n`);

  return personas;
}
