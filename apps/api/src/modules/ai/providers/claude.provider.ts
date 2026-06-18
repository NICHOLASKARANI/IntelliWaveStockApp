import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';

@Injectable()
export class ClaudeProvider {
  private readonly client: Anthropic;
  private readonly logger = new Logger(ClaudeProvider.name);
  private readonly defaultModel: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('ai.anthropic.apiKey', '');
    this.defaultModel = this.configService.get<string>('ai.anthropic.model', 'claude-3-opus-20240229');

    if (apiKey) {
      this.client = new Anthropic({ apiKey });
    }
  }

  async chat(
    systemPrompt: string,
    history: { role: string; content: string }[],
    userMessage: string,
  ): Promise<{ content: string; suggestions?: string[]; usage?: any }> {
    if (!this.client) {
      throw new Error('Anthropic API key not configured.');
    }

    try {
      const messages: Anthropic.MessageParam[] = [];

      for (const msg of history.slice(-20)) {
        messages.push({
          role: msg.role as 'user' | 'assistant',
          content: msg.content,
        });
      }

      messages.push({ role: 'user', content: userMessage });

      const response = await this.client.messages.create({
        model: this.defaultModel,
        system: systemPrompt,
        messages,
        max_tokens: 2048,
        temperature: 0.7,
      });

      const content = response.content
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('\n');

      return {
        content,
        usage: {
          inputTokens: response.usage?.input_tokens || 0,
          outputTokens: response.usage?.output_tokens || 0,
        },
      };
    } catch (error) {
      this.logger.error('Claude API error:', error);
      throw new Error('Failed to get Claude response.');
    }
  }
}