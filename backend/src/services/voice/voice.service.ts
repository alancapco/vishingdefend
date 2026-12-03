import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { VictimPersona } from '@prisma/client';

// Voice mappings for different persona characteristics
const VOICE_PROFILES = {
  elderly_male: 'pNInz6obpgDQGcFmaJgB', // Adam - deep mature male
  elderly_female: '21m00Tcm4TlvDq8ikWAM', // Rachel - mature female
  middle_aged_male: 'VR6AewLTigWG4xSOukaG', // Arnold - middle-aged male
  middle_aged_female: 'EXAVITQu4vr4xnSDxMaL', // Bella - professional female
  young_male: 'pqHfZKP75CvOlQylNhV4', // Bill - young male
  young_female: 'ThT5KcBeYPX3keUQqHPh', // Dorothy - young female
  professional_male: 'VR6AewLTigWG4xSOukaG', // Arnold - professional
  professional_female: 'EXAVITQu4vr4xnSDxMaL', // Bella - professional
  casual_male: 'pqHfZKP75CvOlQylNhV4', // Bill - casual
  casual_female: 'ThT5KcBeYPX3keUQqHPh', // Dorothy - casual
};

export class VoiceService {
  private client: ElevenLabsClient;

  constructor() {
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (!apiKey) {
      throw new Error('ELEVENLABS_API_KEY not configured');
    }
    this.client = new ElevenLabsClient({ apiKey });
  }

  /**
   * Get available voices from ElevenLabs
   */
  async getVoices() {
    try {
      const voices = await this.client.voices.getAll();
      return voices;
    } catch (error) {
      console.error('Error fetching voices:', error);
      throw error;
    }
  }

  /**
   * Select the best voice for a persona based on characteristics
   */
  selectVoiceForPersona(persona: VictimPersona): string {
    const age = persona.age;
    const backstory = persona.backstory.toLowerCase();
    const occupation = persona.occupation.toLowerCase();
    const languageStyle = (persona.languageStyle as any)?.formality || 'casual';

    // Determine gender from backstory/name hints
    const isFemale = this.detectFemaleHints(persona.name, backstory, occupation);

    // Age-based selection
    if (age >= 65) {
      return isFemale ? VOICE_PROFILES.elderly_female : VOICE_PROFILES.elderly_male;
    } else if (age >= 40) {
      return isFemale ? VOICE_PROFILES.middle_aged_female : VOICE_PROFILES.middle_aged_male;
    } else if (age >= 25) {
      // Check formality
      if (languageStyle === 'formal' || languageStyle === 'professional') {
        return isFemale ? VOICE_PROFILES.professional_female : VOICE_PROFILES.professional_male;
      }
      return isFemale ? VOICE_PROFILES.middle_aged_female : VOICE_PROFILES.middle_aged_male;
    } else {
      return isFemale ? VOICE_PROFILES.young_female : VOICE_PROFILES.young_male;
    }
  }

  /**
   * Detect if persona is likely female based on hints
   */
  private detectFemaleHints(name: string, backstory: string, occupation: string): boolean {
    const femaleNames = ['mary', 'maria', 'sarah', 'jennifer', 'lisa', 'karen', 'susan', 'emily', 'rachel', 'linda', 'margaret', 'dorothy', 'bella'];
    const maleNames = ['john', 'michael', 'david', 'james', 'robert', 'william', 'richard', 'thomas', 'charles', 'joseph', 'adam', 'bill', 'arnold'];

    const lowerName = name.toLowerCase();

    // Check for direct name matches
    if (femaleNames.some(n => lowerName.includes(n))) return true;
    if (maleNames.some(n => lowerName.includes(n))) return false;

    // Check pronouns in backstory
    if (backstory.includes(' she ') || backstory.includes(' her ')) return true;
    if (backstory.includes(' he ') || backstory.includes(' his ')) return false;

    // Default to female for ambiguous cases (more voices available)
    return true;
  }

  /**
   * Convert text to speech using ElevenLabs
   */
  async textToSpeech(text: string, voiceId: string): Promise<Buffer> {
    try {
      const response = await this.client.textToSpeech.convert(voiceId, {
        text,
        modelId: 'eleven_v4',
        voiceSettings: {
          stability: 0.35,
          similarityBoost: 0.75,
          // Note: style and use_speaker_boost are not supported in eleven_v4
        },
      });

      // Convert AsyncIterable to Buffer
      const chunks: Uint8Array[] = [];
      for await (const chunk of response) {
        chunks.push(chunk);
      }

      return Buffer.concat(chunks);
    } catch (error) {
      console.error('Error in text-to-speech:', error);
      throw error;
    }
  }

  /**
   * Synthesize speech with emotion tags embedded in the text.
   * Eleven v4 uses audio tags like [curious], [hesitant] within the text itself.
   */
  async synthesizeWithEmotion(spokenText: string, persona: VictimPersona): Promise<Buffer> {
    const voiceId = this.selectVoiceForPersona(persona);
    return this.textToSpeech(spokenText, voiceId);
  }

  /**
   * Convert speech to text using ElevenLabs
   */
  async speechToText(audioBuffer: Buffer): Promise<string> {
    try {
      // Check if buffer is empty
      if (audioBuffer.length === 0) {
        throw new Error('Audio buffer is empty');
      }

      console.log('Processing audio buffer:', {
        size: audioBuffer.length,
        firstBytes: audioBuffer.slice(0, 4).toString('hex'),
      });

      // Write temp file and use file path (most reliable for Node.js)
      const fs = await import('fs');
      const path = await import('path');
      const os = await import('os');

      // Use appropriate extension based on file header
      let extension = 'webm';
      const header = audioBuffer.slice(0, 4).toString('hex');

      // Detect file type from magic bytes
      if (header.startsWith('1a45dfa3')) {
        extension = 'webm'; // WebM/Matroska
      } else if (header.startsWith('664c6143')) {
        extension = 'flac'; // FLAC
      } else if (header.startsWith('4f676753')) {
        extension = 'ogg'; // OGG
      } else if (header.startsWith('52494646')) {
        extension = 'wav'; // WAV
      } else if (header.startsWith('000001ba') || header.startsWith('000001b3')) {
        extension = 'mp4'; // MPEG
      }

      const tempFilePath = path.join(os.tmpdir(), `audio-${Date.now()}.${extension}`);

      // Write buffer to temp file
      fs.writeFileSync(tempFilePath, audioBuffer);

      console.log('Audio file written:', {
        path: tempFilePath,
        size: fs.statSync(tempFilePath).size,
        extension,
      });

      // Create read stream from file
      const audioStream = fs.createReadStream(tempFilePath);

      const response = await this.client.speechToText.convert({
        file: audioStream as any,
        modelId: 'scribe_v3',
      });

      // Clean up temp file
      fs.unlinkSync(tempFilePath);

      return response.text || '';
    } catch (error) {
      console.error('Error in speech-to-text:', error);
      throw error;
    }
  }

  /**
   * Generate voice for persona response
   */
  async generateVoiceResponse(text: string, persona: VictimPersona): Promise<Buffer> {
    const voiceId = this.selectVoiceForPersona(persona);
    return this.textToSpeech(text, voiceId);
  }
}

export const voiceService = new VoiceService();
