import { Body, Controller, Post } from '@nestjs/common';
import { ClaudeService } from './claude.service';

class AskDto {
  conversationId: string = '';
  prompt: string = '';
  system?: string;
  temperature?: number;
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
      },
    );
    return { reply };
  }
}
