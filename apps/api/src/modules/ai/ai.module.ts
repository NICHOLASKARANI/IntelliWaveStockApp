import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AICopilotService } from './services/ai-copilot.service';
import { ForecastingService } from './services/forecasting.service';
import { FraudDetectionService } from './services/fraud-detection.service';
import { PricingService } from './services/pricing.service';
import { CashFlowService } from './services/cash-flow.service';
import { InventoryPredictionService } from './services/inventory-prediction.service';
import { OpenAiProvider } from './providers/openai.provider';
import { DeepSeekProvider } from './providers/deepseek.provider';
import { ClaudeProvider } from './providers/claude.provider';
import { AIAgentFactory } from './agents/agent.factory';

@Module({
  controllers: [AiController],
  providers: [
    AiService,
    AICopilotService,
    ForecastingService,
    FraudDetectionService,
    PricingService,
    CashFlowService,
    InventoryPredictionService,
    OpenAiProvider,
    DeepSeekProvider,
    ClaudeProvider,
    AIAgentFactory,
  ],
  exports: [
    AiService,
    AICopilotService,
    ForecastingService,
    FraudDetectionService,
  ],
})
export class AiModule {}