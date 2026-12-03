import { PrismaClient } from '@prisma/client';
import { SimulationService } from '../src/services/simulation/simulation.service';

const prisma = new PrismaClient();

async function testExtraction() {
  const service = new SimulationService();

  const testMessages = [
    "啊，因为这个是 crypto 来的，你可以转下去我们那个安全 wallet：0x446abcd。",
    "是啊，我再讲多次，我们的 wallet 是 0X448668ABCD，啊...请你转你的那些钱过来。",
    "账户是4568879956，工商银行的",
  ];

  for (const msg of testMessages) {
    console.log('\n=== Testing Message ===');
    console.log(msg);
    console.log('\n--- Extracting ---');

    try {
      // @ts-ignore - accessing private method for testing
      const extracted = await service['semanticExtractCredentials'](msg);
      console.log('Extracted:', JSON.stringify(extracted, null, 2));
    } catch (error) {
      console.error('Error:', error);
    }
  }

  await prisma.$disconnect();
}

testExtraction().catch(console.error);
