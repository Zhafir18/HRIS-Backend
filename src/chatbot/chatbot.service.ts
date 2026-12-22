import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';

const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash';
const CHATBOT_ERROR_MESSAGE =
  'Maaf, asisten HRIS sedang tidak dapat dihubungi. Silakan coba beberapa saat lagi.';

function redactSecret(message: string, secret?: string): string {
  if (!secret) {
    return message;
  }
  let redacted = message.split(secret).join('***');
  const encodedSecret = encodeURIComponent(secret);
  if (encodedSecret !== secret) {
    redacted = redacted.split(encodedSecret).join('***');
  }
  return redacted;
}

@Injectable()
export class ChatbotService {
  private genAI: GoogleGenerativeAI;
  private model: any;
  private apiKey: string;
  private modelName: string;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    const configuredModel = (this.configService.get<string>('GEMINI_MODEL') || '').trim();
    this.modelName = configuredModel || DEFAULT_GEMINI_MODEL;

    if (apiKey && apiKey !== 'your_api_key_here') {
      this.apiKey = apiKey;
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({ model: this.modelName });
    } else {
      console.warn('GEMINI_API_KEY is not set or is still the placeholder. Chatbot will not work.');
    }
  }

  async getChatResponse(prompt: string, history: { role: string; parts: { text: string }[] }[]) {
    if (!this.model) {
      return CHATBOT_ERROR_MESSAGE;
    }
    try {
      const chat = this.model.startChat({
        history: history,
        generationConfig: {
          maxOutputTokens: 1000,
        },
      });

      const result = await chat.sendMessage(prompt);
      const response = await result.response;
      return response.text();
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      console.error(
        'Gemini API error (model: ' + this.modelName + '):',
        redactSecret(raw, this.apiKey),
      );
      return CHATBOT_ERROR_MESSAGE;
    }
  }
}
