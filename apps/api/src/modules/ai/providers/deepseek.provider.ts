import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class DeepSeekProvider {
  private readonly logger = new Logger(DeepSeekProvider.name);
  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.deepseek.com/v1';
  private readonly defaultModel: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('ai.deepseek.apiKey', '');
    this.defaultModel = this.configService.get<string>('ai.deepseek.model', 'deepseek-chat');
  }

  async chat(
    systemPrompt: string,
    history: { role: string; content: string }[],
    userMessage: string,
  ): Promise<{ content: string; suggestions?: string[]; usage?: any }> {
    if (!this.apiKey) {
      throw new Error('DeepSeek API key not configured.');
    }

    try {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-20).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: userMessage },
      ];

      const response = await axios.post(
        `${this.baseUrl}/chat/completions`,
        {
          model: this.defaultModel,
          messages,
          temperature: 0.7,
          max_tokens: 2048,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const content = response.data.choices?.[0]?.message?.content || 'No response.';
      const usage = response.data.usage;

      return {
        content,
        usage: {
          promptTokens: usage?.prompt_tokens || 0,
          completionTokens: usage?.completion_tokens || 0,
          totalTokens: usage?.total_tokens || 0,
        },
      };
    } catch (error) {
      this.logger.error('DeepSeek API error:', error);
      throw new Error('Failed to get DeepSeek response.');
    }
  }
}