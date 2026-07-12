import { Body, Controller, Post } from '@nestjs/common';
import { ClaudeService } from './claude.service';

class AskDto {
  prompt: string = '';
}

@Controller('claude')
export class ClaudeController {
  constructor(private readonly claudeService: ClaudeService) {}

  @Post('ask')
  async ask(@Body() body: AskDto) {
    const reply = await this.claudeService.ask(body.prompt);
    return { reply };
  }
}
