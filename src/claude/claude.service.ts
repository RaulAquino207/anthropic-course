import { Injectable, Logger, MessageEvent, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { Observable } from 'rxjs';

export interface AskOptions {
  system?: string;
  temperature?: number;
  stopSequences?: string[];
}

@Injectable()
export class ClaudeService implements OnModuleInit {
  private readonly logger = new Logger(ClaudeService.name);
  private client!: Anthropic;

  // Sonnet 4.6 (not Opus 4.8) — Opus 4.7/4.8 reject `temperature` entirely,
  // even at its default value, so this service uses a model that supports it.
  private readonly model = 'claude-sonnet-4-6';

  // In-memory "database": conversationId -> full message history.
  // Resets on server restart — swap for a real DB/Redis for persistence.
  private readonly conversations = new Map<string, Anthropic.MessageParam[]>();

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    this.client = new Anthropic({
      apiKey: this.configService.get<string>('ANTHROPIC_API_KEY'),
    });
  }

  /** Appends a user turn to the conversation's stored history. */
  private saveUserMessage(conversationId: string, content: string): void {
    const history = this.conversations.get(conversationId) ?? [];
    history.push({ role: 'user', content });
    this.conversations.set(conversationId, history);
  }

  /** Appends an assistant turn to the conversation's stored history. */
  private saveAssistantMessage(conversationId: string, content: string): void {
    const history = this.conversations.get(conversationId) ?? [];
    history.push({ role: 'assistant', content });
    this.conversations.set(conversationId, history);
  }

  /**
   * Sends the full stored history for `conversationId` (plus the new prompt)
   * to Claude, then persists both the prompt and the reply for next time.
   */
  async ask(
    conversationId: string,
    prompt: string,
    options: AskOptions = {},
  ): Promise<string> {
    this.saveUserMessage(conversationId, prompt);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 1024,
      system: options.system,
      temperature: options.temperature ?? 1.0,
      stop_sequences: options.stopSequences,
      messages: this.conversations.get(conversationId) ?? [],
    });

    this.logger.debug(JSON.stringify(response, null, 2));

    const textBlock = response.content.find((block) => block.type === 'text');
    const reply = textBlock?.text ?? '';

    this.saveAssistantMessage(conversationId, reply);

    return reply;
  }

  /**
   * Same as `ask`, but emits each text chunk as it arrives instead of
   * waiting for the full response. The full reply is still persisted to
   * history once streaming finishes.
   */
  askStream(
    conversationId: string,
    prompt: string,
    options: AskOptions = {},
  ): Observable<MessageEvent> {
    this.saveUserMessage(conversationId, prompt);

    return new Observable<MessageEvent>((subscriber) => {
      const stream = this.client.messages.stream({
        model: this.model,
        max_tokens: 1024,
        system: options.system,
        temperature: options.temperature ?? 1.0,
        stop_sequences: options.stopSequences,
        messages: this.conversations.get(conversationId) ?? [],
      });

      stream.on('text', (delta) => {
        subscriber.next({ data: delta });
      });

      stream
        .finalMessage()
        .then((message) => {
          this.logger.debug(JSON.stringify(message, null, 2));

          const textBlock = message.content.find(
            (block) => block.type === 'text',
          );
          this.saveAssistantMessage(conversationId, textBlock?.text ?? '');

          subscriber.complete();
        })
        .catch((error: unknown) => subscriber.error(error));
    });
  }
}
