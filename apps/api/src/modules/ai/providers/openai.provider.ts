import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class OpenAiProvider {
  private readonly client: OpenAI;
  private readonly logger = new Logger(OpenAiProvider.name);
  private readonly defaultModel: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('ai.openai.apiKey', '');
    this.defaultModel = this.configService.get<string>('ai.openai.model', 'gpt-4-turbo-preview');

    if (apiKey) {
      this.client = new OpenAI({
        apiKey,
        organization: this.configService.get<string>('ai.openai.orgId', undefined),
      });
    }
  }

  async chat(
    systemPrompt: string,
    history: { role: string; content: string }[],
    userMessage: string,
  ): Promise<{ content: string; suggestions?: string[]; usage?: any }> {
    if (!this.client) {
      return {
        content: 'AI service is not configured. Please set up your OpenAI API key in the settings.',
        suggestions: ['Configure AI settings', 'Contact administrator'],
      };
    }

    try {
      const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
        { role: 'system', content: systemPrompt },
      ];

      // Add conversation history
      for (const msg of history.slice(-20)) {
        messages.push({
          role: msg.role as 'user' | 'assistant',
          content: msg.content,
        });
      }

      // Add current message
      messages.push({ role: 'user', content: userMessage });

      const response = await this.client.chat.completions.create({
        model: this.defaultModel,
        messages,
        temperature: 0.7,
        max_tokens: 2048,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
      });

      const content = response.choices[0]?.message?.content || 'No response generated.';
      const usage = response.usage;

      // Extract suggestions from the response if any
      const suggestions = this.extractSuggestions(content);

      return {
        content,
        suggestions,
        usage: {
          promptTokens: usage?.prompt_tokens || 0,
          completionTokens: usage?.completion_tokens || 0,
          totalTokens: usage?.total_tokens || 0,
        },
      };
    } catch (error) {
      this.logger.error('OpenAI API error:', error);
      throw new Error('Failed to get AI response. Please try again.');
    }
  }

  private extractSuggestions(content: string): string[] {
    const suggestions: string[] = [];
    const lines = content.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (
        trimmed.startsWith('Suggestion:') ||
        trimmed.startsWith('Tip:') ||
        trimmed.startsWith('Recommendation:') ||
        trimmed.startsWith('Try:') ||
        trimmed.match(/^\d+\.\s/)
      ) {
        suggestions.push(trimmed.replace(/^(Suggestion:|Tip:|Recommendation:|Try:|\d+\.\s)/, '').trim());
      }
    }

    return suggestions.slice(0, 5);
  }
}