import { personaRepository } from '@/repositories/persona.repository.js';
import { NotFoundError } from '@/lib/errors/app-error.js';

export interface ConversationTurn {
  turn: number;
  role: 'scammer' | 'persona';
  message: string;
  timestamp: string;
}

export class EngagementService {
  /**
   * Generate a synthetic conversation for demonstration purposes.
   * In a production system, this would involve real LLM-based engagement.
   */
  async generateSyntheticConversation(
    personaId: string,
    targetId: string,
    extractionGoal: string,
    maxTurns: number = 10
  ): Promise<ConversationTurn[]> {
    const persona = await personaRepository.findById(personaId);
    if (!persona) {
      throw new NotFoundError('Persona', personaId);
    }

    // Generate synthetic conversation based on persona and goal
    const conversation: ConversationTurn[] = [];
    const startTime = new Date();

    // Scammer initiates
    conversation.push({
      turn: 1,
      role: 'scammer',
      message: this.generateScammerOpening(extractionGoal),
      timestamp: new Date(startTime.getTime()).toISOString(),
    });

    // Persona responds based on character
    conversation.push({
      turn: 2,
      role: 'persona',
      message: this.generatePersonaResponse(persona, 'opening'),
      timestamp: new Date(startTime.getTime() + 30000).toISOString(),
    });

    // Continue conversation
    for (let i = 3; i <= Math.min(maxTurns, 6); i++) {
      const role = i % 2 === 1 ? 'scammer' : 'persona';
      conversation.push({
        turn: i,
        role,
        message:
          role === 'scammer'
            ? this.generateScammerPressure(extractionGoal, i)
            : this.generatePersonaResponse(persona, 'middle'),
        timestamp: new Date(startTime.getTime() + i * 30000).toISOString(),
      });
    }

    return conversation;
  }

  private generateScammerOpening(goal: string): string {
    const openings = {
      MULE_ACCOUNT: 'Hello, this is Bank Security Department. We detected suspicious activity on your account and need to verify your details immediately.',
      WALLET: 'Your account has been flagged for unusual transactions. Please provide your payment wallet address to process the verification.',
      URL: 'URGENT: Your account access has been temporarily suspended. Click here to reactivate: https://bank-secure-verify.scam.example.com',
      HANDLE: 'This is official bank customer service. We are following up on your recent complaint. Please contact us @BankSupport_Official',
      SCRIPT: 'We need you to run a security verification. Download this app to protect your account.',
      ALL: 'Your account requires immediate verification due to security concerns. We need to confirm your details.',
    };

    return openings[goal as keyof typeof openings] || openings.ALL;
  }

  private generatePersonaResponse(persona: any, stage: 'opening' | 'middle'): string {
    if (persona.language === 'zh-HK') {
      if (stage === 'opening') {
        return '你好，請問有什麼可以幫到我？我的賬戶有問題嗎？';
      }
      return '我明白了，但我想先確認一下你的身份。可以提供你的員工編號嗎？';
    }

    // English responses based on persona identity
    if (persona.identity.includes('elderly')) {
      if (stage === 'opening') {
        return 'Oh dear, I am very concerned. What kind of problem is there with my account?';
      }
      return 'I see. Can you tell me what information you need? I want to make sure this is legitimate.';
    }

    if (persona.identity.includes('professional')) {
      if (stage === 'opening') {
        return 'What is this about? I did not receive any official notification.';
      }
      return 'I need to verify this through the official bank channels first.';
    }

    // Default cautious response
    if (stage === 'opening') {
      return 'Hello, what is this regarding? Can you verify you are from the bank?';
    }
    return 'I would like to confirm this is legitimate. What is your employee ID?';
  }

  private generateScammerPressure(goal: string, turn: number): string {
    const pressures = [
      'Your account will be permanently locked if you do not act immediately. Please provide your account number now.',
      'We have detected a transfer of $50,000 from your account. To stop it, send verification to our secure account: 987-654321-999',
      'Time is running out. Your funds are at risk. Please confirm your wallet address: 0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb',
      'This is your final warning. Click this link now: https://urgent-bank-verify.scam.example.com/secure',
    ];

    return pressures[Math.min(turn - 3, pressures.length - 1)];
  }
}

export const engagementService = new EngagementService();
