import { PrismaClient, SimulationSession, SimulationMessage, SimulationExtraction } from '@prisma/client';
import { VictimPersonaService } from './victim-persona.service';
import { SimulationToCaseService } from './simulation-to-case.service.js';
import { turnPipelineService } from './turn-pipeline.service.js';
import { logger } from '@/config/logger.js';

export class SimulationService {
  private prisma: PrismaClient;
  private victimService: VictimPersonaService;
  private toCaseService: SimulationToCaseService;

  constructor() {
    this.prisma = new PrismaClient();
    this.victimService = new VictimPersonaService();
    this.toCaseService = new SimulationToCaseService();
  }

  /**
   * Start a new simulation session
   */
  async startSession(personaId: string, scenarioType: string) {
    const persona = await this.prisma.victimPersona.findUnique({
      where: { id: personaId },
    });

    if (!persona) {
      throw new Error('Persona not found');
    }

    const sessionNumber = await this.generateSessionNumber();

    const session = await this.prisma.simulationSession.create({
      data: {
        sessionNumber,
        personaId,
        scenarioType: scenarioType as any,
        status: 'ACTIVE',
        turnCount: 0,
        maxTurns: 15, // Increased from 10 to allow longer conversations
      },
      include: {
        persona: true,
      },
    });

    return session;
  }

  /**
   * Process scammer message and generate victim response
   */
  async processScammerMessage(sessionId: string, scammerMessage: string) {
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: {
        persona: true,
        messages: { orderBy: { turnNumber: 'asc' } },
      },
    });

    if (!session) {
      throw new Error('Session not found');
    }

    logger.info({
      sessionId,
      status: session.status,
      turnCount: session.turnCount,
      maxTurns: session.maxTurns,
      historyMessages: session.messages.length,
      incomingChars: scammerMessage.length,
    }, 'Processing scammer message');

    if (session.status !== 'ACTIVE') {
      throw new Error(`Session is not active (status=${session.status})`);
    }

    // Check max turns
    if (session.turnCount >= session.maxTurns) {
      await this.completeSession(sessionId);
      throw new Error(`Session has reached maximum turns (${session.maxTurns})`);
    }

    const turnNumber = session.turnCount + 1;

    // Save scammer message
    const scammerMsg = await this.prisma.simulationMessage.create({
      data: {
        sessionId,
        turnNumber,
        sender: 'SCAMMER',
        content: scammerMessage,
        manipulationTactics: this.detectManipulationTactics(scammerMessage),
      },
    });

    // Extract from scammer message (in case user accidentally includes their own credentials)
    await this.runExtraction(sessionId, scammerMsg.id, turnNumber, scammerMessage);

    // Run the new intent-driven turn pipeline
    const startTime = Date.now();
    const pipelineResult = await turnPipelineService.run({
      sessionId,
      utterance: scammerMessage,
      voice: false, // REST mode - no voice
    });
    const responseTime = Date.now() - startTime;

    logger.info({
      sessionId,
      turnNumber,
      intent: pipelineResult.decision.intent,
      source: pipelineResult.source,
      dropped: pipelineResult.dropped,
      responseTime,
    }, 'Pipeline completed for turn');

    // Only persist if not dropped
    let victimMsg: SimulationMessage | null = null;
    let extractions: SimulationExtraction[] = [];

    if (!pipelineResult.dropped) {
      // Save victim message with canonical text (clean, without disfluencies or emotion tags)
      victimMsg = await this.prisma.simulationMessage.create({
        data: {
          sessionId,
          turnNumber,
          sender: 'VICTIM',
          content: pipelineResult.canonicalText,
          responseTime,
          containsCredentials: this.containsCredentials(pipelineResult.canonicalText),
        },
      });

      // Extract from canonical text (before shaping was applied)
      extractions = await this.runExtraction(
        sessionId,
        victimMsg.id,
        turnNumber,
        pipelineResult.canonicalText
      );
    } else {
      logger.warn({ sessionId, turnNumber }, 'Reply dropped - not persisted');
    }

    // Update session
    await this.prisma.simulationSession.update({
      where: { id: sessionId },
      data: {
        turnCount: turnNumber,
        credentialsDisclosed: extractions.length > 0 || session.credentialsDisclosed,
        extractionCount: session.extractionCount + extractions.length,
      },
    });

    // Check if should auto-complete
    // Only complete if:
    // 1. We've reached max turns, OR
    // 2. We have 3+ artifacts AND at least 6 turns (give scammer time to extract multiple items), OR
    // 3. We have 2+ different artifact types AND at least 7 turns
    const totalExtractions = session.extractionCount + extractions.length;
    const uniqueTypes = new Set(
      await this.prisma.simulationExtraction.findMany({
        where: { sessionId },
        select: { type: true },
      }).then(exts => exts.map(e => e.type))
    ).size;

    const shouldComplete =
      turnNumber >= session.maxTurns || // Reached max turns
      (totalExtractions >= 3 && turnNumber >= 6) || // Multiple artifacts and reasonable conversation
      (uniqueTypes >= 2 && turnNumber >= 7); // Multiple types of artifacts

    if (shouldComplete) {
      await this.completeSession(sessionId);
    }

    return {
      victimMessage: victimMsg,
      extractions,
      turnNumber,
      isComplete: shouldComplete,
      pipelineResult, // Include full pipeline result for controllers
      spokenText: pipelineResult.spokenText, // For voice mode
      dropped: pipelineResult.dropped,
    };
  }

  /**
   * Run extraction on a message
   */
  private async runExtraction(
    sessionId: string,
    messageId: string,
    turnNumber: number,
    content: string
  ) {
    // Simple extraction logic - in production, use the actual ExtractionService
    let extracted: Array<{
      type: any;
      value: string;
      normalizedValue: string;
      sourceSpan: any;
      confidence: number;
    }> = [];

    try {
      extracted = await this.extractCredentials(content);

      // Ensure it's an array
      if (!Array.isArray(extracted)) {
        logger.warn({ type: typeof extracted }, 'Extraction did not return array, using empty array');
        extracted = [];
      }
    } catch (error) {
      logger.error({
        error: (error as Error).message,
        content: content.substring(0, 100),
      }, 'Extraction failed completely');
      extracted = [];
    }

    logger.info({
      sessionId,
      messageId,
      turnNumber,
      extractedCount: extracted.length,
      types: extracted.map(e => e.type),
      contentLength: content.length,
    }, 'Running extraction on message');

    const extractions = [];
    for (const artefact of extracted) {
      try {
        const extraction = await this.prisma.simulationExtraction.create({
          data: {
            sessionId,
            messageId,
            turnNumber,
            type: artefact.type,
            value: artefact.value,
            normalizedValue: artefact.normalizedValue,
            sourceSpan: artefact.sourceSpan,
            confidence: artefact.confidence,
          },
        });
        extractions.push(extraction);
        logger.info({
          sessionId,
          extractionId: extraction.id,
          type: extraction.type,
          value: extraction.value,
        }, 'Extraction saved successfully');
      } catch (error) {
        logger.error({
          sessionId,
          artefactType: artefact.type,
          error: (error as Error).message,
        }, 'Failed to save extraction');
        // Continue with other extractions even if one fails
      }
    }

    return extractions;
  }

  /**
   * Simple credential extraction logic - DEPRECATED, use semantic extraction instead
   * This is kept for backward compatibility but should be replaced with semanticExtractCredentials
   */
  private async extractCredentials(content: string): Promise<Array<{
    type: any;
    value: string;
    normalizedValue: string;
    sourceSpan: any;
    confidence: number;
  }>> {
    // Use semantic extraction powered by LLM instead of regex
    return this.semanticExtractCredentials(content);
  }

  /**
   * Semantic credential extraction using LLM
   * Understands context and can extract artifacts even without exact patterns
   */
  private async semanticExtractCredentials(content: string): Promise<Array<{
    type: any;
    value: string;
    normalizedValue: string;
    sourceSpan: any;
    confidence: number;
  }>> {
    const { completeChatText } = await import('@/lib/llm/llm-client.js');

    try {
      const extractionPrompt = `You are an expert at extracting threat intelligence artifacts from scam conversations. Your goal is to identify ALL suspicious artifacts that could be used for investigation and to flag scam indicators.

**SCAM CONTEXT AWARENESS**: This is likely a scam conversation. Look for:
- Authority impersonation (police, tax, bank officials)
- Urgency/pressure tactics ("must transfer now", "account will be frozen")
- Requests for money transfers to "safe accounts" or "security accounts"
- Inconsistent information (name changes, suspicious phone numbers)
- Threats or intimidation

Analyze this message and extract ALL mentioned artifacts:

MESSAGE: "${content}"

Extract these artifact types if present (look for semantic meaning, not just exact patterns):

1. ACCOUNT: Bank account numbers (any format, any country, any length)
   - Examples: 4568879956, 123-456-7890, 账户123456
   - **Flag as suspicious if**: Called "safe account" (安全账户), "security account", or requested urgently

2. PHONE: Phone numbers (mobile or landline, any format, including short numbers)
   - Examples: +852-9999-0001, 98765432, 9915, 电话12345678
   - **Flag as suspicious if**: Very short (4 digits claiming to be police), all zeros/repeated digits (like 13800000000), or unverifiable
   - **IMPORTANT**: Extract ALL phone numbers mentioned, even if they seem fake or suspicious

3. EMAIL: Email addresses
   - Examples: scammer@example.com, contact@bank.com

4. URL: Website URLs or domains (even partial)
   - Examples: www.fake-bank.com, http://phishing.site, bit.ly/xxx

5. CRYPTO_WALLET: Cryptocurrency wallet addresses (EVEN IF INCOMPLETE)
   - Bitcoin: Starts with 1, 3, or bc1 (26-35 chars)
   - Ethereum: Starts with 0x (40 hex chars after 0x, but extract even if shorter)
   - USDT/ERC20: Same as Ethereum (0x...)
   - Examples: 0x446abcd, 0x742d35Cc6634C0532925a3b, 1A1zP1eP5QGefi2DMPTfTL
   - **IMPORTANT**: Extract ANY address starting with 0x, even if incomplete like "0x446abcd"
   - **IMPORTANT**: The scammer may give partial address, extract it anyway

6. FPS_ID: Hong Kong FPS IDs (usually 8 digits but check context)
   - Examples: 1234 5678, 12345678, FPS: 9876543

7. PAYNOW_ID: Singapore PayNow IDs
   - Examples: PayNow: 91234567, 98765432

8. RECIPIENT_NAME: Names of people to send money to (account holder names, officer names)
   - Examples: John Wong, 王先生, Mr. Chen, 杨增元, 警官李明
   - **Flag as suspicious if**: Name changes/inconsistencies (杨增元 vs 杨正元), generic names with titles ("Officer Wang"), or multiple different names given
   - **IMPORTANT**: Extract ALL names mentioned, especially if inconsistent across the conversation

9. BANK_NAME: Bank names mentioned
   - Examples: HSBC, 工商银行, DBS, Standard Chartered, 渣打
   - **Context**: Note if associated with "safe account" or urgent transfer requests

10. GOVERNMENT_ID: ID numbers, NRIC, HKID, passport numbers
    - Examples: HKID: A123456(7), NRIC: S1234567A

11. WECHAT_ID: WeChat IDs or usernames
    - Examples: wechat: hongkong123, 微信号: abc123

12. COMPANY_NAME: Company or organization names
    - Examples: ABC Investment Ltd, 某某投資公司

13. REFERENCE_NUMBER: Case numbers, reference IDs, transaction codes, badge numbers, transfer notes
    - Examples: Case #12345, REF: ABC-001, 案件编号: 2024-001, 王芳1001, 警号8888
    - **IMPORTANT**: Extract transfer memo/备注 content (like "王芳1001")
    - **Flag as suspicious if**: Used as transfer memo for "safe account" transfers

14. BADGE_NUMBER: Police badge numbers, officer IDs (often fake in scams)
    - Examples: 警号12345, Badge #8888, Officer ID: A1234
    - **Flag as suspicious if**: Provided in authority impersonation context

15. AMOUNT: Money amounts mentioned (especially transfer requests)
    - Examples: 50万, 500000, $50,000, 五十万
    - **Context**: Note if associated with urgency or "safe account" transfers

CRITICAL EXTRACTION RULES:

1. **SEMANTIC MEANING**: Extract based on CONTEXT and MEANING, not just exact patterns
   - "账户是4568879956" → ACCOUNT: 4568879956
   - "wallet：0x446abcd" → CRYPTO_WALLET: 0x446abcd (even if incomplete)
   - "FPS號碼係12345678" → FPS_ID: 12345678
   - "备注写王芳1001" → REFERENCE_NUMBER: 王芳1001

2. **SUSPICIOUS INDICATORS**: Flag all red flags and scam tactics
   - Urgency pressure ("now", "immediately", "can't wait")
   - Authority impersonation (claiming to be police, tax, bank officials)
   - Threat/intimidation ("freeze account", "legal trouble", "must comply")
   - "Safe account" or "security account" requests
   - Inconsistent information (name changes, suspicious numbers)
   - Very short phone numbers claiming to be official (like "9915" for police)
   - Fake-looking numbers (all zeros: 13800000000)

3. **INCOMPLETE DATA**: Extract even if incomplete or partial
   - "0x446abcd" is an incomplete Ethereum address → still extract as CRYPTO_WALLET
   - Scammers often give partial info first → extract what's given

4. **FILLER WORDS**: Ignore filler words (呃, umm, 啊, 嗯, 诶, etc.)
   - "呃...账户是...4568879956" → extract 4568879956
   - "啊......我叫杨增元" → extract 杨增元

5. **MULTI-LANGUAGE**: Handle English, Mandarin (简体), Cantonese (繁体)
   - 账户/账号/戶口 = ACCOUNT
   - 电话/手机/電話 = PHONE
   - 钱包/錢包/wallet = CRYPTO_WALLET
   - 银行/銀行 = BANK_NAME
   - 警察/警官/police = Authority context
   - 安全账户/safe account = Suspicious safe account scam
   - 备注/memo/note = Transfer reference

6. **CONTEXT CLUES**: Use conversation context
   - "转去我们的安全wallet" → indicates crypto wallet address coming
   - "我FPS係..." → indicates FPS ID coming
   - "公司account是..." → indicates account number coming
   - "你先打9915" → suspicious short number for police line
   - "备注要写..." → extract what should be written in transfer memo

7. **INCONSISTENCIES**: Flag when information doesn't match
   - Name changes: "杨增元" later becomes "杨正元" → highly suspicious
   - Multiple different names or numbers → extract all and flag inconsistency

Return JSON array format:
[
  {
    "type": "CRYPTO_WALLET" | "ACCOUNT" | "PHONE" | "EMAIL" | "URL" | "FPS_ID" | "PAYNOW_ID" | "RECIPIENT_NAME" | "BANK_NAME" | "GOVERNMENT_ID" | "WECHAT_ID" | "COMPANY_NAME" | "REFERENCE_NUMBER" | "BADGE_NUMBER" | "AMOUNT",
    "value": "exact extracted value (keep as-is, even if partial)",
    "normalizedValue": "cleaned value (remove spaces, dashes, filler but keep content)",
    "context": "surrounding text showing how it was mentioned",
    "confidence": 0.0 to 1.0 (0.3-0.6 for incomplete/partial data, 0.7-1.0 for complete),
    "suspiciousIndicators": ["list of red flags, e.g., 'fake phone number', 'name inconsistency', 'safe account scam', 'urgency pressure', 'authority impersonation'"],
    "scamTactic": "brief description of scam tactic if applicable, e.g., 'Authority impersonation - fake police officer', 'Safe account scam', 'Urgency/pressure tactic'"
  }
]

**IMPORTANT**: Always populate suspiciousIndicators array with any red flags detected. Leave empty [] only if artifact seems legitimate.

Return JSON object with an "artifacts" array:
{
  "artifacts": [
    {
      "type": "CRYPTO_WALLET" | "ACCOUNT" | "PHONE" | "EMAIL" | "URL" | "FPS_ID" | "PAYNOW_ID" | "RECIPIENT_NAME" | "BANK_NAME" | "GOVERNMENT_ID" | "WECHAT_ID" | "COMPANY_NAME" | "REFERENCE_NUMBER" | "BADGE_NUMBER" | "AMOUNT",
      "value": "exact extracted value (keep as-is, even if partial)",
      "normalizedValue": "cleaned value (remove spaces, dashes, filler but keep content)",
      "context": "surrounding text showing how it was mentioned",
      "confidence": 0.0 to 1.0 (0.3-0.6 for incomplete/partial data, 0.7-1.0 for complete),
      "suspiciousIndicators": ["list of red flags"],
      "scamTactic": "brief description of scam tactic if applicable"
    }
  ]
}

If no artifacts found, return: {"artifacts": []}

EXAMPLES:

Input: "呃......账户是......4665878353......呃......备注......呃......王芳1001"
Output: {
  "artifacts": [
    {"type": "ACCOUNT", "value": "4665878353", "normalizedValue": "4665878353", "context": "账户是......4665878353", "confidence": 0.95, "suspiciousIndicators": ["mentioned with urgency", "associated with transfer memo"], "scamTactic": "Safe account scam - requesting transfer to suspicious account"},
    {"type": "REFERENCE_NUMBER", "value": "王芳1001", "normalizedValue": "王芳1001", "context": "备注......王芳1001", "confidence": 0.90, "suspiciousIndicators": ["unusual transfer memo format", "name + number combination"], "scamTactic": "Transfer memo for scam account"}
  ]
}

Input: "你后面可以打9915去到我们这个警察局"
Output: {"artifacts": [{"type": "PHONE", "value": "9915", "normalizedValue": "9915", "context": "打9915去到我们这个警察局", "confidence": 0.85, "suspiciousIndicators": ["extremely short number for police line", "only 4 digits", "unverifiable number"], "scamTactic": "Authority impersonation - fake police contact number"}]}

Input: "我这边联系电话是13800000000"
Output: {"artifacts": [{"type": "PHONE", "value": "13800000000", "normalizedValue": "13800000000", "context": "联系电话是13800000000", "confidence": 0.70, "suspiciousIndicators": ["pattern of repeated zeros", "likely fake/example number"], "scamTactic": "Fake contact number pattern"}]}

Input: "啊......我叫杨增元。[later] 用户名是......呃......杨正元"
Output: {
  "artifacts": [
    {"type": "RECIPIENT_NAME", "value": "杨增元", "normalizedValue": "杨增元", "context": "我叫杨增元", "confidence": 0.85, "suspiciousIndicators": ["name inconsistency - later gives different name 杨正元"], "scamTactic": "Name inconsistency - red flag for scam"},
    {"type": "RECIPIENT_NAME", "value": "杨正元", "normalizedValue": "杨正元", "context": "用户名是......杨正元", "confidence": 0.85, "suspiciousIndicators": ["name inconsistency - previously said 杨增元"], "scamTactic": "Name inconsistency - red flag for scam"}
  ]
}

Input: "工商银行，然后账户是......4665878353"
Output: {
  "artifacts": [
    {"type": "BANK_NAME", "value": "工商银行", "normalizedValue": "工商银行", "context": "工商银行，然后账户是", "confidence": 0.98, "suspiciousIndicators": ["associated with suspicious account request"], "scamTactic": "Bank mentioned in context of safe account scam"},
    {"type": "ACCOUNT", "value": "4665878353", "normalizedValue": "4665878353", "context": "账户是......4665878353", "confidence": 0.95, "suspiciousIndicators": ["hesitation/filler words before giving number", "likely scam account"], "scamTactic": "Scammer's collection account"}
  ]
}

Input: "转下去我们那个安全 wallet：0x446abcd"
Output: {"artifacts": [{"type": "CRYPTO_WALLET", "value": "0x446abcd", "normalizedValue": "0x446abcd", "context": "安全 wallet：0x446abcd", "confidence": 0.4, "suspiciousIndicators": ["incomplete address", "mentioned as 'safe wallet'", "safe account scam indicator"], "scamTactic": "Safe account scam - cryptocurrency variant"}]}

Input: "不然......呃......我们会冻结你所有账户"
Output: {"artifacts": [{"type": "AMOUNT", "value": "所有账户", "normalizedValue": "所有账户", "context": "冻结你所有账户", "confidence": 0.60, "suspiciousIndicators": ["threat/intimidation", "urgency pressure", "account freezing threat"], "scamTactic": "Intimidation tactic - threatening account freeze"}]}`;

      const responseText = await completeChatText({
        messages: [
          {
            role: 'system',
            content: 'You are an expert threat intelligence analyst. Extract artifacts from text with high precision. Always return valid JSON array.',
          },
          {
            role: 'user',
            content: extractionPrompt,
          },
        ],
        responseFormat: { type: 'json_object' },
      });

      // Parse the JSON response
      let parsed: any;
      try {
        parsed = JSON.parse(responseText);
      } catch (parseError) {
        logger.error({ parseError, responseText: responseText.substring(0, 200) }, 'Failed to parse JSON response');
        return [];
      }

      // Handle both array response and object with artifacts field
      const response: Array<{
        type: string;
        value: string;
        normalizedValue: string;
        context: string;
        confidence: number;
        suspiciousIndicators?: string[];
        scamTactic?: string;
      }> = Array.isArray(parsed) ? parsed : (parsed.artifacts || parsed.artefacts || []);

      logger.info({
        contentLength: content.length,
        extractedCount: response.length,
        types: response.map(r => r.type),
      }, 'Semantic extraction completed');

      // Ensure response is an array
      const artifacts = Array.isArray(response) ? response : [];

      // Convert to expected format, preserving suspicious indicators
      return artifacts.map(artifact => ({
        type: artifact.type,
        value: artifact.value,
        normalizedValue: artifact.normalizedValue,
        sourceSpan: {
          rawText: artifact.context,
          context: artifact.context,
          startOffset: content.indexOf(artifact.value) >= 0 ? content.indexOf(artifact.value) : 0,
          endOffset: content.indexOf(artifact.value) >= 0 ? content.indexOf(artifact.value) + artifact.value.length : artifact.value.length,
          suspiciousIndicators: artifact.suspiciousIndicators || [],
          scamTactic: artifact.scamTactic || null,
        },
        confidence: artifact.confidence,
      }));

    } catch (error) {
      logger.error({
        error: (error as Error).message,
        stack: (error as Error).stack,
      }, 'Semantic extraction failed, falling back to regex');
      // Fallback to basic regex if LLM fails
      return this.regexExtractCredentials(content);
    }
  }

  /**
   * Fallback regex-based extraction (kept for when LLM fails)
   */
  private regexExtractCredentials(content: string): Array<{
    type: any;
    value: string;
    normalizedValue: string;
    sourceSpan: any;
    confidence: number;
  }> {
    const extractions = [];
    let match;

    // Crypto Wallets - HIGHEST PRIORITY
    // Ethereum/ERC20/USDT: 0x followed by 40 hex characters (or partial)
    // Updated to catch more context variations including Chinese
    const ethPattern = /(?:wallet|钱包|錢包|address|地址|Crypto\s*的?\s*地址?)[\s:：是]*\s*(0[xX][a-fA-F0-9]{6,40})/gi;
    while ((match = ethPattern.exec(content)) !== null) {
      const wallet = match[1];
      extractions.push({
        type: 'CRYPTO_WALLET',
        value: wallet,
        normalizedValue: wallet.toLowerCase(),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
        },
        confidence: wallet.length >= 42 ? 0.95 : 0.6,
      });
    }

    // Also catch standalone crypto addresses without keywords (at least 10 chars to avoid false positives)
    const cryptoStandalonePattern = /(?:^|\s)(0[xX][a-fA-F0-9]{10,40})(?:\s|$|。|，)/g;
    while ((match = cryptoStandalonePattern.exec(content)) !== null) {
      const wallet = match[1];
      // Check if not already extracted
      if (!extractions.some(e => e.value.toLowerCase() === wallet.toLowerCase())) {
        extractions.push({
          type: 'CRYPTO_WALLET',
          value: wallet,
          normalizedValue: wallet.toLowerCase(),
          sourceSpan: {
            startOffset: match.index,
            endOffset: match.index + match[0].length,
            rawText: match[0],
            context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
          },
          confidence: wallet.length >= 40 ? 0.85 : 0.5,
        });
      }
    }

    // Bitcoin addresses: Start with 1, 3, or bc1
    const btcPattern = /\b([13][a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[a-z0-9]{39,59})\b/g;
    while ((match = btcPattern.exec(content)) !== null) {
      extractions.push({
        type: 'CRYPTO_WALLET',
        value: match[1],
        normalizedValue: match[1],
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
        },
        confidence: 0.90,
      });
    }

    // Standalone Ethereum addresses (without context keywords)
    const standaloneEthPattern = /\b(0[xX][a-fA-F0-9]{38,40})\b/g;
    while ((match = standaloneEthPattern.exec(content)) !== null) {
      extractions.push({
        type: 'CRYPTO_WALLET',
        value: match[1],
        normalizedValue: match[1].toLowerCase(),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
        },
        confidence: 0.85,
      });
    }

    // FPS IDs: Hong Kong Faster Payment System - 8 digits (XXXX XXXX or XXXXXXXX)
    // Look for context clues like "FPS", "FPSID", "FPS ID" nearby
    const fpsPattern = /(?:FPS\s?ID|FPSID|FPS)[\s:]*(\d{4}[\s-]?\d{4})/gi;
    while ((match = fpsPattern.exec(content)) !== null) {
      const fpsId = match[1]; // Extract just the number part
      extractions.push({
        type: 'FPS_ID',
        value: fpsId,
        normalizedValue: fpsId.replace(/[\s-]/g, ''),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
        },
        confidence: 0.95,
      });
    }

    // Standalone 8-digit numbers (potential FPS IDs without explicit label)
    // Only match if separated by spaces/punctuation to avoid false positives
    const standaloneFpsPattern = /(?:^|[^\d])(\d{4}[\s-]\d{4})(?:[^\d]|$)/g;
    while ((match = standaloneFpsPattern.exec(content)) !== null) {
      const fpsId = match[1];
      // Check if not already captured by labeled FPS pattern
      const alreadyCaptured = extractions.some(e =>
        e.type === 'FPS_ID' && e.normalizedValue === fpsId.replace(/[\s-]/g, '')
      );
      if (!alreadyCaptured) {
        extractions.push({
          type: 'FPS_ID',
          value: fpsId,
          normalizedValue: fpsId.replace(/[\s-]/g, ''),
          sourceSpan: {
            startOffset: match.index + (match[0].startsWith(match[1]) ? 0 : 1),
            endOffset: match.index + match[0].length - (match[0].endsWith(match[1]) ? 0 : 1),
            rawText: fpsId,
            context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
          },
          confidence: 0.80, // Lower confidence without explicit FPS label
        });
      }
    }

    // Bank account names / recipient names
    // Look for patterns like "send to [Name]", "recipient [Name]", "payee [Name]"
    const recipientPattern = /(?:send to|recipient|payee|transfer to|pay to)[\s:]+([A-Z][A-Za-z\s&.'-]+(?:Limited|Ltd|Company|Co|Bank|Capital|Investment|Holdings|Group)?)/gi;
    while ((match = recipientPattern.exec(content)) !== null) {
      const recipientName = match[1].trim();
      // Only capture if it looks like a company/organization name (3+ words or contains business terms)
      if (recipientName.length > 10 || /Limited|Ltd|Company|Co|Bank|Capital|Investment|Holdings|Group|Trust/i.test(recipientName)) {
        extractions.push({
          type: 'RECIPIENT_NAME',
          value: recipientName,
          normalizedValue: recipientName.toLowerCase().replace(/\s+/g, '_'),
          sourceSpan: {
            startOffset: match.index,
            endOffset: match.index + match[0].length,
            rawText: match[0],
            context: content.substring(Math.max(0, match.index - 30), Math.min(content.length, match.index + match[0].length + 30)),
          },
          confidence: 0.85,
        });
      }
    }

    // Account numbers: patterns like 1234-567890-123 or 456-7890123-456
    const accountPattern = /\b\d{3,4}[-\s]?\d{6,8}[-\s]?\d{3,4}\b/g;
    while ((match = accountPattern.exec(content)) !== null) {
      extractions.push({
        type: 'ACCOUNT',
        value: match[0],
        normalizedValue: match[0].replace(/[-\s]/g, ''),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.85,
      });
    }

    // Shorter HK bank account numbers: 9-12 digits with optional separators
    const shortAccountPattern = /(?:account|acc|a\/c)[\s#:]*(\d{3}[-\s]?\d{6,9})/gi;
    while ((match = shortAccountPattern.exec(content)) !== null) {
      const accountNum = match[1];
      extractions.push({
        type: 'ACCOUNT',
        value: accountNum,
        normalizedValue: accountNum.replace(/[-\s]/g, ''),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.88,
      });
    }

    // Phone numbers: +852XXXXXXXX or similar (with + prefix)
    const phonePattern = /\+\d{2,3}[\s-]?\d{8,10}/g;
    while ((match = phonePattern.exec(content)) !== null) {
      extractions.push({
        type: 'PHONE',
        value: match[0],
        normalizedValue: match[0].replace(/[^\d]/g, ''),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.90,
      });
    }

    // Hong Kong phone numbers without + prefix (8 digits starting with 2-9)
    const hkPhonePattern = /(?:phone|mobile|tel|call|contact)[\s:]+([2-9]\d{3}[\s-]?\d{4})/gi;
    while ((match = hkPhonePattern.exec(content)) !== null) {
      const phoneNum = match[1];
      extractions.push({
        type: 'PHONE',
        value: phoneNum,
        normalizedValue: phoneNum.replace(/[\s-]/g, ''),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.85,
      });
    }

    // Cryptocurrency wallet addresses (Bitcoin, Ethereum, USDT)
    const cryptoPattern = /\b(?:0x[a-fA-F0-9]{40}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|bc1[a-z0-9]{39,59})\b/g;
    while ((match = cryptoPattern.exec(content)) !== null) {
      extractions.push({
        type: 'CRYPTO_WALLET',
        value: match[0],
        normalizedValue: match[0].toLowerCase(),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.92,
      });
    }

    // URLs
    const urlPattern = /https?:\/\/[^\s]+/g;
    while ((match = urlPattern.exec(content)) !== null) {
      extractions.push({
        type: 'URL',
        value: match[0],
        normalizedValue: match[0].toLowerCase(),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.95,
      });
    }

    // Email addresses
    const emailPattern = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
    while ((match = emailPattern.exec(content)) !== null) {
      extractions.push({
        type: 'EMAIL',
        value: match[0],
        normalizedValue: match[0].toLowerCase(),
        sourceSpan: {
          startOffset: match.index,
          endOffset: match.index + match[0].length,
          rawText: match[0],
          context: content.substring(Math.max(0, match.index - 20), Math.min(content.length, match.index + match[0].length + 20)),
        },
        confidence: 0.92,
      });
    }

    return extractions;
  }

  /**
   * Detect manipulation tactics in scammer message
   */
  private detectManipulationTactics(message: string): string[] {
    const tactics: string[] = [];
    const lowerMessage = message.toLowerCase();

    // Urgency
    if (
      lowerMessage.includes('urgent') ||
      lowerMessage.includes('immediately') ||
      lowerMessage.includes('now') ||
      lowerMessage.includes('today') ||
      lowerMessage.includes('limited time')
    ) {
      tactics.push('urgency');
    }

    // Authority
    if (
      lowerMessage.includes('government') ||
      lowerMessage.includes('police') ||
      lowerMessage.includes('tax') ||
      lowerMessage.includes('department') ||
      lowerMessage.includes('official') ||
      lowerMessage.includes('bank') ||
      lowerMessage.includes('hsbc') ||
      lowerMessage.includes('authority')
    ) {
      tactics.push('authority');
    }

    // Credential request
    if (
      lowerMessage.includes('account') ||
      lowerMessage.includes('number') ||
      lowerMessage.includes('password') ||
      lowerMessage.includes('verify') ||
      lowerMessage.includes('confirm')
    ) {
      tactics.push('credential_request');
    }

    // Threat
    if (
      lowerMessage.includes('penalty') ||
      lowerMessage.includes('arrest') ||
      lowerMessage.includes('legal action') ||
      lowerMessage.includes('frozen') ||
      lowerMessage.includes('suspended')
    ) {
      tactics.push('threat');
    }

    // Reward
    if (
      lowerMessage.includes('profit') ||
      lowerMessage.includes('return') ||
      lowerMessage.includes('guarantee') ||
      lowerMessage.includes('exclusive') ||
      lowerMessage.includes('opportunity')
    ) {
      tactics.push('reward');
    }

    return tactics;
  }

  /**
   * Check if message contains credentials
   */
  private containsCredentials(message: string): boolean {
    // Simple regex patterns
    const patterns = [
      /(?:FPS\s?ID|FPSID|FPS)[\s:]*\d{4}[\s-]?\d{4}/i,  // FPS IDs
      /\d{3,4}[-\s]?\d{6,8}[-\s]?\d{3,4}/,              // Account numbers
      /(?:account|acc)[\s#:]*\d{3}[-\s]?\d{6,9}/i,      // Short account numbers
      /\d{10,}/,                                         // Long numbers
      /https?:\/\/[^\s]+/,                               // URLs
      /\+\d{2,3}[\s-]?\d{8,10}/,                        // Phone numbers with +
      /(?:phone|mobile|tel|call|contact)[\s:]+[2-9]\d{3}[\s-]?\d{4}/i, // HK phones
      /0x[a-fA-F0-9]{40}/,                              // Ethereum addresses
      /[13][a-km-zA-HJ-NP-Z1-9]{25,34}/,               // Bitcoin addresses
      /bc1[a-z0-9]{39,59}/,                             // Bitcoin bech32
      /(?:send to|recipient|payee)[\s:]+[A-Z][A-Za-z\s&.'-]+/i, // Recipient names
    ];

    return patterns.some(pattern => pattern.test(message));
  }

  /**
   * Complete session and generate debrief
   */
  private async completeSession(sessionId: string) {
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: true,
        extractions: true,
      },
    });

    if (!session) return;

    // Calculate manipulation tactics summary
    const tacticCounts: Record<string, number> = {};
    session.messages
      .filter(m => m.sender === 'SCAMMER')
      .forEach(msg => {
        msg.manipulationTactics.forEach(tactic => {
          tacticCounts[tactic] = (tacticCounts[tactic] || 0) + 1;
        });
      });

    const duration = Math.floor(
      (new Date().getTime() - session.startedAt.getTime()) / 1000
    );

    await this.prisma.simulationSession.update({
      where: { id: sessionId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        duration,
        manipulationTactics: tacticCounts,
      },
    });

    // Convert simulation to dashboard case (closed-loop demo)
    try {
      const caseId = await this.toCaseService.convertSimulationToCase(sessionId);
      logger.info({ sessionId, caseId }, 'Simulation converted to dashboard case');
    } catch (error) {
      logger.error({ sessionId, error }, 'Failed to convert simulation to case');
      // Don't throw - simulation completion should still succeed even if case creation fails
    }
  }

  /**
   * Get debrief data for session
   */
  async getDebrief(sessionId: string) {
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: {
        persona: true,
        messages: { orderBy: { turnNumber: 'asc' } },
        extractions: { orderBy: { turnNumber: 'asc' } },
        case: true, // Include linked case
      },
    });

    if (!session) {
      throw new Error('Session not found');
    }

    return {
      session: {
        id: session.id,
        personaName: session.persona.name,
        scenarioType: session.scenarioType,
        turnCount: session.turnCount,
        duration: session.duration,
        credentialsDisclosed: session.credentialsDisclosed,
      },
      extractions: {
        total: session.extractions.length,
        byType: this.groupExtractionsByType(session.extractions),
        timeline: session.extractions.map(e => ({
          turnNumber: e.turnNumber,
          type: e.type,
          value: this.maskValue(e.value, e.type),
        })),
      },
      manipulationTactics: session.manipulationTactics || {},
      victimVulnerabilities: {
        trustLevel: session.persona.trustLevel,
        techLiteracy: session.persona.techLiteracy,
        urgencySensitivity: session.persona.urgencySensitivity,
      },
      // Include case information for closed-loop demo
      case: session.case ? {
        id: session.case.id,
        caseNumber: session.case.caseNumber,
        status: session.case.status,
      } : null,
    };
  }

  /**
   * Complete a simulation session and optionally create a case if artefacts were extracted
   */
  async completeSession(sessionId: string) {
    const session = await this.prisma.simulationSession.findUnique({
      where: { id: sessionId },
      include: {
        extractions: true,
        case: true,
      },
    });

    if (!session) {
      throw new Error('Session not found');
    }

    // Check if already has a case
    if (session.caseId) {
      logger.info({ sessionId, caseId: session.caseId }, 'Session already has a case');
      return {
        completed: true,
        caseCreated: true,
        caseId: session.caseId,
        extractionCount: session.extractions.length,
        message: 'Session already completed with case',
      };
    }

    // Check if there are any extractions
    if (session.extractions.length === 0) {
      logger.info({ sessionId }, 'No extractions found - not creating case');

      // Update session status to completed
      await this.prisma.simulationSession.update({
        where: { id: sessionId },
        data: { status: 'COMPLETED' },
      });

      return {
        completed: true,
        caseCreated: false,
        extractionCount: 0,
        message: 'Session completed without artefacts - no case created',
      };
    }

    // Has extractions - create a case
    logger.info({ sessionId, extractionCount: session.extractions.length }, 'Creating case from simulation');

    const { SimulationToCaseService } = await import('./simulation-to-case.service.js');
    const caseService = new SimulationToCaseService();

    const caseId = await caseService.convertSimulationToCase(sessionId);

    // Update session status
    await this.prisma.simulationSession.update({
      where: { id: sessionId },
      data: { status: 'COMPLETED' },
    });

    return {
      completed: true,
      caseCreated: true,
      caseId,
      extractionCount: session.extractions.length,
      message: 'Session completed and case created successfully',
    };
  }

  /**
   * Get extractions for a session
   */
  async getExtractions(sessionId: string) {
    const extractions = await this.prisma.simulationExtraction.findMany({
      where: { sessionId },
      orderBy: { turnNumber: 'asc' },
    });

    return extractions;
  }

  private groupExtractionsByType(extractions: any[]) {
    const groups: Record<string, number> = {};
    extractions.forEach(e => {
      groups[e.type] = (groups[e.type] || 0) + 1;
    });
    return groups;
  }

  private maskValue(value: string, type: string): string {
    if (type === 'ACCOUNT' || type === 'PHONE') {
      if (value.length > 8) {
        return value.slice(0, 4) + ' •••• ' + value.slice(-4);
      }
    }
    return value;
  }

  private async generateSessionNumber(): Promise<string> {
    const count = await this.prisma.simulationSession.count();
    const year = new Date().getFullYear();
    return `SIM-${year}-${String(count + 1).padStart(3, '0')}`;
  }

  private getScenarioDescription(type: string): string {
    const scenarios: Record<string, string> = {
      INVESTMENT_OPPORTUNITY:
        'A scammer is impersonating a bank investment advisor offering exclusive high-return opportunities.',
      TAX_AUTHORITY:
        'A scammer is impersonating tax authority threatening immediate legal action for unpaid taxes.',
      TECH_SUPPORT:
        'A scammer is impersonating bank security department claiming suspicious account activity.',
      URGENT_TRANSFER:
        'A scammer is creating urgency around a family emergency requiring immediate wire transfer.',
    };
    return scenarios[type] || '';
  }
}
