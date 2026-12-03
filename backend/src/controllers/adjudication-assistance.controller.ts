import type { FastifyRequest, FastifyReply } from 'fastify';
import { typeSafeService } from '@/services/adjudication/typesafe.service.js';
import { artefactRepository } from '@/repositories/artefact.repository.js';
import { NotFoundError } from '@/lib/errors/app-error.js';

export async function getAdjudicationAssistanceController(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const { id } = request.params;

  const artefact = await artefactRepository.findById(id);
  if (!artefact) {
    throw new NotFoundError('Artefact', id);
  }

  // Get TypeSafe AI recommendations
  const [recommendation, fraudAssessment, qualityScores] = await Promise.all([
    typeSafeService.getAdjudicationRecommendation(artefact),
    typeSafeService.assessFraudLikelihood(artefact),
    typeSafeService.scoreExtractionQuality(artefact),
  ]);

  return reply.send({
    success: true,
    data: {
      artefactId: id,
      recommendation: {
        decision: recommendation.recommendation,
        confidence: recommendation.confidence,
        distribution: recommendation.distribution,
        reasoning: recommendation.reasoning,
      },
      fraudAssessment: {
        isFraud: fraudAssessment.isFraud,
        probability: fraudAssessment.probability,
      },
      qualityScores: {
        formatValidity: qualityScores.formatValidity,
        contextConsistency: qualityScores.contextConsistency,
        extractionAccuracy: qualityScores.extractionAccuracy,
        overall: qualityScores.overall,
      },
    },
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}
