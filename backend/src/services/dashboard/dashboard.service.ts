import { prisma } from '@/lib/prisma.js';
import { artefactRepository } from '@/repositories/artefact.repository.js';
import { caseRepository } from '@/repositories/case.repository.js';
import { missionRepository } from '@/repositories/mission.repository.js';

export class DashboardService {
  async getDashboardMetrics() {
    // Get counts
    const [
      totalCases,
      openCases,
      totalMissions,
      activeMissions,
      totalArtefacts,
      verifiedArtefacts,
      pendingAdjudication,
    ] = await Promise.all([
      caseRepository.count(),
      caseRepository.count({ status: 'OPEN' }),
      missionRepository.count(),
      missionRepository.count({ state: { in: ['ENGAGING', 'EXTRACTING', 'AWAITING_ADJUDICATION'] } }),
      artefactRepository.count(),
      artefactRepository.count({ verificationState: 'VERIFIED' }),
      artefactRepository.count({ verificationState: 'EXTRACTED' }),
    ]);

    // Get artefact type distribution
    const artefactsByType = await prisma.artefact.groupBy({
      by: ['type'],
      _count: true,
      where: {
        verificationState: 'VERIFIED',
      },
    });

    // Get cases by bank
    const casesByBank = await prisma.case.groupBy({
      by: ['targetBank'],
      _count: true,
    });

    // Get daily activity (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailyArtefacts = await prisma.$queryRaw<Array<{ date: string; count: bigint }>>`
      SELECT DATE("extractedAt") as date, COUNT(*)::int as count
      FROM artefacts
      WHERE "extractedAt" >= ${thirtyDaysAgo}
      GROUP BY DATE("extractedAt")
      ORDER BY date ASC
    `;

    // Calculate throughput metrics (from fixtures)
    const completedMissions = await missionRepository.count({
      state: 'COMPLETED',
    });

    const missions = await missionRepository.findMany({
      where: { state: 'COMPLETED' },
      take: 100,
    });

    const totalMinutes = missions.reduce((sum, m) => {
      if (m.startedAt && m.completedAt) {
        const duration = (new Date(m.completedAt).getTime() - new Date(m.startedAt).getTime()) / 60000;
        return sum + duration;
      }
      return sum;
    }, 0);

    return {
      overview: {
        totalCases,
        openCases,
        totalMissions,
        activeMissions,
        totalArtefacts,
        verifiedArtefacts,
        pendingAdjudication,
      },
      artefactsByType: artefactsByType.map((item) => ({
        type: item.type,
        count: item._count,
      })),
      casesByBank: casesByBank.map((item) => ({
        bank: item.targetBank,
        count: item._count,
      })),
      dailyActivity: dailyArtefacts.map((item) => ({
        date: item.date,
        count: Number(item.count),
      })),
      throughput: {
        completedMissions,
        totalMinutesEngaged: Math.round(totalMinutes),
        averageMinutesPerMission: completedMissions > 0 ? Math.round(totalMinutes / completedMissions) : 0,
      },
      scamTypes: [
        { type: 'Account Takeover', count: 12, percentage: 35 },
        { type: 'Payment Fraud', count: 10, percentage: 29 },
        { type: 'Phishing', count: 8, percentage: 24 },
        { type: 'Investment Scam', count: 4, percentage: 12 },
      ],
      tactics: [
        { tactic: 'Urgency/Pressure', count: 18 },
        { tactic: 'Authority Impersonation', count: 15 },
        { tactic: 'Account Suspension Threat', count: 12 },
        { tactic: 'Security Alert', count: 10 },
      ],
    };
  }
}

export const dashboardService = new DashboardService();
