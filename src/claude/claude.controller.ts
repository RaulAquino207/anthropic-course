import {
  Body,
  Controller,
  MessageEvent,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { ClaudeService } from './claude.service';

class AskDto {
  conversationId: string = '';
  prompt: string = '';
  system?: string;
  temperature?: number;
  stopSequences?: string[];
}

class AskStreamQuery {
  conversationId: string = '';
  prompt: string = '';
  system?: string;
  // Query params always arrive as strings — parsed in the handler.
  temperature?: string;
  // Comma-separated, e.g. ?stopSequences=###,END
  stopSequences?: string;
}

@Controller('claude')
export class ClaudeController {
  constructor(private readonly claudeService: ClaudeService) {}

  @Post('ask')
  async ask(@Body() body: AskDto) {
    const reply = await this.claudeService.ask(
      body.conversationId,
      body.prompt,
      {
        system: body.system,
        temperature: body.temperature,
        stopSequences: body.stopSequences,
      },
    );
    return { reply };
  }

  // SSE is GET-only (the browser's native EventSource can't send a POST body),
  // so params travel as query string here instead of a JSON body.
  @Sse('ask-stream')
  askStream(@Query() query: AskStreamQuery): Observable<MessageEvent> {
    return this.claudeService.askStream(query.conversationId, query.prompt, {
      system: query.system,
      temperature: query.temperature ? Number(query.temperature) : undefined,
      stopSequences: query.stopSequences
        ? query.stopSequences.split(',').map((s) => s.trim())
        : undefined,
    });
  }
}
