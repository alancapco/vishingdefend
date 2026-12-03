import { logger } from '@/config/logger.js';
import { env } from '@/config/env.js';

/**
 * TypeSafe AI Integration for Adjudication Assistance
 * Uses TypeSafe's System One model (Jev) for fast, focused semantic judgments
 */

interface TypeSafeChoiceQuestion {
  id: string;
  instructions: string;
  state: Record<string, any>;
  criteria: Array<{
    value: string;
    definition: string;
  }>;
}

interface TypeSafeNoulQuestion {
  id: string;
  instructions: string;
  state: Record<string, any>;
}

interface TypeSafeScoreQuestion {
  id: string;
  instructions: string;
  state: Record<string, any>;
  levels: Array<{
    value: number;
    description: string;
  }>;
}

interface TypeSafeResponse {
  answer: string | boolean | number;
  confidence?: number;
  probability?: number;
  distribution?: Record<string, number>;
}

// Export types for external use
export type { TypeSafeChoiceQuestion, TypeSafeResponse };

export class TypeSafeService {
  private apiKey: string;
  private baseUrl = 'https://api.typesafe.ai/v1';

  constructor() {
    this.apiKey = env.TYPESAFE_API_KEY || '';
  }

  /**
   * Public wrapper for TypeSafe Choice primitive.
   * Normalizes confidence to 0-1 range (score levels are 0-100, choice confidence is 0-1).
   */
  async classify(question: TypeSafeChoiceQuestion): Promise<TypeSafeResponse> {
    if (!this.apiKey) {
      throw new Error('TypeSafe API key not configured');
    }

    const response = await this.makeTypeSafeRequest<TypeSafeResponse>('choice', question);

    // Normalize confidence: score levels are 0-100, choice confidence should be 0-1
    if (response.confidence !== undefined && response.confidence > 1) {
      response.confidence = response.confidence / 100;
    }

    return response;
  }

  /**
   * Get adjudication recommendation using TypeSafe Choice primitive
   * Returns recommended decision (ACCEPT/EDIT/REJECT) with confidence distribution
   */
  async getAdjudicationRecommendation(artefact: any): Promise<{
    recommendation: 'ACCEPT' | 'EDIT' | 'REJECT';
    confidence: number;
    distribution: Record<string, number>;
    reasoning: string;
  }> {
    if (!this.apiKey) {
      logger.warn('TypeSafe API key not configured, returning fallback recommendation');
      return this.getFallbackRecommendation(artefact);
    }

    try {
      const question: TypeSafeChoiceQuestion = {
        id: 'adjudication_decision',
        instructions: `Given this extracted artefact from a scam conversation, what action should the analyst take?

Consider:
- Is the extracted value correctly formatted for its type?
- Does the source span accurately reference the conversation?
- Is the confidence score reasonable?
- Could this be a false positive?`,
        state: {
          type: artefact.type,
          value: artefact.value,
          confidence: artefact.confidence,
          sourceContext: artefact.sourceSpan?.context || '',
          extractedBy: artefact.extractedBy,
        },
        criteria: [
          {
            value: 'ACCEPT',
            definition: 'The artefact is correctly extracted, properly formatted, and clearly present in the source. High confidence this is genuine fraud infrastructure.',
          },
          {
            value: 'EDIT',
            definition: 'The artefact is present but has formatting issues, extraction errors, or needs normalization. The core information is correct but the value needs correction.',
          },
          {
            value: 'REJECT',
            definition: 'The artefact is a false positive, hallucinated, not fraud-related, or the extraction is fundamentally incorrect. Should be discarded.',
          },
        ],
      };

      const response = await this.makeTypeSafeRequest<TypeSafeResponse>('choice', question);

      return {
        recommendation: response.answer as 'ACCEPT' | 'EDIT' | 'REJECT',
        confidence: response.confidence || 0,
        distribution: response.distribution || {},
        reasoning: this.generateReasoning(response, artefact),
      };
    } catch (error) {
      logger.error({ error, artefactId: artefact.id }, 'TypeSafe recommendation failed');
      return this.getFallbackRecommendation(artefact);
    }
  }

  /**
   * Assess if artefact is genuine fraud infrastructure using Noul primitive
   */
  async assessFraudLikelihood(artefact: any): Promise<{
    isFraud: boolean;
    probability: number;
  }> {
    if (!this.apiKey) {
      return { isFraud: artefact.confidence > 0.7, probability: artefact.confidence };
    }

    try {
      const question: TypeSafeNoulQuestion = {
        id: 'fraud_likelihood',
        instructions: `Is this artefact genuine fraud infrastructure used by a scammer?

Indicators of genuine fraud infrastructure:
- Bank account numbers from scammer (not victim)
- Cryptocurrency wallets for receiving scam proceeds
- Phishing URLs mimicking legitimate banks
- Scammer contact information (phone, email, social handles)
- Payment/remittance details for transferring funds

NOT fraud infrastructure:
- Victim's own account numbers
- Legitimate bank URLs
- Official customer service contacts`,
        state: {
          type: artefact.type,
          value: artefact.value,
          sourceContext: artefact.sourceSpan?.context || '',
          confidence: artefact.confidence,
        },
      };

      const response = await this.makeTypeSafeRequest<TypeSafeResponse>('noul', question);

      return {
        isFraud: response.answer as boolean,
        probability: response.probability || 0.5,
      };
    } catch (error) {
      logger.error({ error }, 'TypeSafe fraud assessment failed');
      return { isFraud: artefact.confidence > 0.7, probability: artefact.confidence };
    }
  }

  /**
   * Score extraction quality dimensions using Score primitive
   */
  async scoreExtractionQuality(artefact: any): Promise<{
    formatValidity: number;
    contextConsistency: number;
    extractionAccuracy: number;
    overall: number;
  }> {
    if (!this.apiKey) {
      return this.getFallbackQualityScore(artefact);
    }

    try {
      const formatQuestion: TypeSafeScoreQuestion = {
        id: 'format_validity',
        instructions: `Rate how well the extracted value matches the expected format for its type.`,
        state: {
          type: artefact.type,
          value: artefact.value,
        },
        levels: [
          { value: 0, description: 'Completely invalid format, wrong type, or malformed' },
          { value: 25, description: 'Partially correct but significant formatting issues' },
          { value: 50, description: 'Generally correct format with minor issues' },
          { value: 75, description: 'Proper format with minor variations' },
          { value: 100, description: 'Perfect format matching expected pattern exactly' },
        ],
      };

      const contextQuestion: TypeSafeScoreQuestion = {
        id: 'context_consistency',
        instructions: `Rate how consistent the extracted value is with its surrounding context.`,
        state: {
          value: artefact.value,
          context: artefact.sourceSpan?.context || '',
          type: artefact.type,
        },
        levels: [
          { value: 0, description: 'Value contradicts or is unrelated to context' },
          { value: 25, description: 'Weak connection to context, possibly misinterpreted' },
          { value: 50, description: 'Reasonable fit but some ambiguity' },
          { value: 75, description: 'Clear fit with context, minor ambiguity' },
          { value: 100, description: 'Perfect match, unambiguous in context' },
        ],
      };

      const [formatResponse, contextResponse] = await Promise.all([
        this.makeTypeSafeRequest<TypeSafeResponse>('score', formatQuestion),
        this.makeTypeSafeRequest<TypeSafeResponse>('score', contextQuestion),
      ]);

      const formatValidity = formatResponse.answer as number;
      const contextConsistency = contextResponse.answer as number;
      const extractionAccuracy = artefact.confidence * 100;

      return {
        formatValidity,
        contextConsistency,
        extractionAccuracy,
        overall: (formatValidity + contextConsistency + extractionAccuracy) / 3,
      };
    } catch (error) {
      logger.error({ error }, 'TypeSafe quality scoring failed');
      return this.getFallbackQualityScore(artefact);
    }
  }

  private async makeTypeSafeRequest<T>(
    primitive: 'choice' | 'noul' | 'score',
    question: any
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}/${primitive}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({ questions: [question] }),
    });

    if (!response.ok) {
      throw new Error(`TypeSafe API error: ${response.statusText}`);
    }

    const data = await response.json();
    return data.answers?.[0] || {};
  }

  private generateReasoning(response: TypeSafeResponse, artefact: any): string {
    const decision = response.answer as string;
    const confidence = response.confidence || 0;

    if (decision === 'ACCEPT') {
      return `High confidence (${(confidence * 100).toFixed(0)}%) that this ${artefact.type} is correctly extracted and genuine fraud infrastructure.`;
    } else if (decision === 'EDIT') {
      return `Moderate confidence (${(confidence * 100).toFixed(0)}%) - the artefact appears valid but may need formatting corrections.`;
    } else {
      return `Low confidence (${(confidence * 100).toFixed(0)}%) - likely a false positive or extraction error.`;
    }
  }

  private getFallbackRecommendation(artefact: any) {
    // Rule-based fallback when TypeSafe API is unavailable
    const confidence = artefact.confidence;

    if (confidence >= 0.9) {
      return {
        recommendation: 'ACCEPT' as const,
        confidence: confidence,
        distribution: { ACCEPT: confidence, EDIT: (1 - confidence) / 2, REJECT: (1 - confidence) / 2 },
        reasoning: `High extraction confidence (${(confidence * 100).toFixed(0)}%) suggests accurate extraction.`,
      };
    } else if (confidence >= 0.7) {
      return {
        recommendation: 'EDIT' as const,
        confidence: confidence,
        distribution: { ACCEPT: confidence / 2, EDIT: confidence, REJECT: (1 - confidence) },
        reasoning: `Moderate confidence (${(confidence * 100).toFixed(0)}%) - review and verify formatting.`,
      };
    } else {
      return {
        recommendation: 'REJECT' as const,
        confidence: 1 - confidence,
        distribution: { ACCEPT: confidence / 3, EDIT: confidence / 3, REJECT: 1 - confidence },
        reasoning: `Low confidence (${(confidence * 100).toFixed(0)}%) suggests possible false positive.`,
      };
    }
  }

  private getFallbackQualityScore(artefact: any) {
    const baseScore = artefact.confidence * 100;
    return {
      formatValidity: baseScore,
      contextConsistency: baseScore,
      extractionAccuracy: baseScore,
      overall: baseScore,
    };
  }
}

export const typeSafeService = new TypeSafeService();
