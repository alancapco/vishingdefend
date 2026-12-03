import OpenAI from 'openai';
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
} from 'openai/resources/chat/completions';
import { env } from '@/config/env.js';
import { logger } from '@/config/logger.js';

let openaiClient: OpenAI | null = null;

export interface LlmRuntimeConfig {
  model: string;
  baseURL: string;
}

export function getLlmRuntimeConfig(): LlmRuntimeConfig {
  return {
    model: env.OPENAI_MODEL,
    baseURL: env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  };
}

export function logLlmRuntimeConfig(): void {
  const config = getLlmRuntimeConfig();
  logger.info(
    {
      model: config.model,
      baseURL: config.baseURL,
      apiKeyConfigured: Boolean(env.OPENAI_API_KEY),
    },
    'LLM configured exclusively from .env'
  );
}

export function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    if (!env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    openaiClient = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      ...(env.OPENAI_BASE_URL ? { baseURL: env.OPENAI_BASE_URL } : {}),
    });
  }

  return openaiClient;
}

export interface ChatCompletionRequest {
  messages: ChatCompletionMessageParam[];
  responseFormat?: { type: 'json_object' };
}

function buildChatCompletionParams(
  request: ChatCompletionRequest
): ChatCompletionCreateParamsNonStreaming {
  const params: ChatCompletionCreateParamsNonStreaming = {
    model: env.OPENAI_MODEL,
    messages: request.messages,
  };

  if (request.responseFormat) {
    params.response_format = request.responseFormat;
  }

  return params;
}

function promptStats(messages: ChatCompletionMessageParam[]) {
  const chars = messages.reduce((sum, message) => {
    const content = typeof message.content === 'string' ? message.content : JSON.stringify(message.content ?? '');
    return sum + content.length;
  }, 0);

  return {
    messageCount: messages.length,
    promptChars: chars,
    estimatedTokens: Math.ceil(chars / 4),
  };
}

export function describeLlmError(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return String(error);
  }

  const err = error as {
    message?: string;
    error?: { message?: string };
  };

  return err.error?.message || err.message || 'LLM request failed';
}

export function serializeLlmError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return { message: String(error) };
  }

  const err = error as {
    name?: string;
    message?: string;
    status?: number;
    code?: string;
    type?: string;
    error?: unknown;
    headers?: unknown;
    stack?: string;
  };

  return {
    name: err.name,
    message: describeLlmError(error),
    status: err.status,
    code: err.code,
    type: err.type,
    providerError: err.error,
    providerHeaders: err.headers,
    stack: err.stack,
  };
}

export async function createChatCompletion(
  request: ChatCompletionRequest
): Promise<ChatCompletion> {
  const client = getOpenAIClient();
  const params = buildChatCompletionParams(request);
  const config = getLlmRuntimeConfig();
  const stats = promptStats(request.messages);

  logger.info(
    {
      model: params.model,
      baseURL: config.baseURL,
      ...stats,
    },
    'LLM chat completion using .env provider'
  );

  try {
    const response = await client.chat.completions.create(params);
    const choice = response.choices[0];

    logger.info(
      {
        model: response.model,
        requestedModel: params.model,
        finishReason: choice?.finish_reason,
        contentChars: choice?.message?.content?.length ?? 0,
        hasContent: Boolean(choice?.message?.content?.trim()),
        usage: response.usage,
        ...stats,
      },
      'LLM chat completion succeeded'
    );

    if (choice?.finish_reason === 'length') {
      logger.warn(
        { usage: response.usage, finishReason: choice.finish_reason },
        'LLM hit an output length/token cap'
      );
    }

    return response;
  } catch (error) {
    logger.error(
      {
        model: params.model,
        baseURL: config.baseURL,
        ...stats,
        ...serializeLlmError(error),
      },
      'LLM chat completion failed'
    );
    throw error;
  }
}

export async function completeChatText(request: ChatCompletionRequest): Promise<string> {
  const response = await createChatCompletion(request);
  const choice = response.choices[0];
  const content = choice?.message?.content?.trim();

  if (!content) {
    logger.error(
      {
        finishReason: choice?.finish_reason,
        usage: response.usage,
        message: choice?.message,
      },
      'LLM returned an empty response'
    );
    throw new Error(
      `LLM returned an empty response (finish_reason=${choice?.finish_reason ?? 'unknown'}, ` +
        `prompt_tokens=${response.usage?.prompt_tokens ?? 'n/a'}, ` +
        `completion_tokens=${response.usage?.completion_tokens ?? 'n/a'})`
    );
  }

  return content;
}

export interface StructuredExtractionResult {
  artefacts: Array<{
    type: 'account' | 'wallet' | 'url' | 'email' | 'phone' | 'handle' | 'script' | 'payment_detail';
    value: string;
    confidence: number;
    sourceSpan: {
      messageId: string;
      turnNumber: number;
      startOffset: number;
      endOffset: number;
      rawText: string;
      context: string;
    };
  }>;
}

export async function extractArtefactsWithLLM(
  transcript: any[],
  extractionGoal: string
): Promise<StructuredExtractionResult> {
  const conversationText = transcript
    .map((turn) => `[Turn ${turn.turn}, ${turn.role}]: ${turn.message}`)
    .join('\n\n');

  const systemPrompt = `You are an expert at extracting fraud infrastructure artefacts from scam conversations.

Extract the following types of artefacts with exact source locations:
- account: Bank account numbers (format: XXX-XXXXXX-XXX or similar)
- wallet: Cryptocurrency wallet addresses (starting with 0x for Ethereum)
- url: URLs and domain names
- email: Email addresses
- phone: Phone numbers (including +852 Hong Kong format)
- handle: Social media handles (starting with @)
- script: Script names or commands
- payment_detail: Payment references or transaction IDs

For each artefact found:
1. Extract the EXACT text value
2. Identify which turn/message it appears in
3. Calculate the character offset within that message
4. Provide surrounding context (20 chars before and after)
5. Assign a confidence score (0.0-1.0)

Focus on artefacts that appear to be from the scammer, not the persona.
Only extract artefacts that are clearly present in the text - do not infer or generate.

Return a JSON object with an "artefacts" array.`;

  const userPrompt = `Extraction goal: ${extractionGoal}

Conversation:
${conversationText}

Extract all relevant artefacts with precise source spans.`;

  try {
    const content = await completeChatText({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      responseFormat: { type: 'json_object' },
    });

    const result = JSON.parse(content);

    logger.info({
      extractionGoal,
      artefactsFound: result.artefacts?.length || 0,
    }, 'LLM extraction completed');

    return result as StructuredExtractionResult;
  } catch (error) {
    logger.error({ error: describeLlmError(error), extractionGoal }, 'LLM extraction failed');
    throw error;
  }
}
