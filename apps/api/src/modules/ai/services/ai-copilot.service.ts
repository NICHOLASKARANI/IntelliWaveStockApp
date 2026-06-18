import {
  Injectable, NotFoundException, BadRequestException, Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { OpenAiProvider } from '../providers/openai.provider';
import { DeepSeekProvider } from '../providers/deepseek.provider';
import { ClaudeProvider } from '../providers/claude.provider';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class AICopilotService {
  private readonly logger = new Logger(AICopilotService.name);
  private readonly defaultProvider: string;
  private readonly contextWindow = 20; // Keep last 20 messages for context

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
    private readonly openAi: OpenAiProvider,
    private readonly deepseek: DeepSeekProvider,
    private readonly claude: ClaudeProvider,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.defaultProvider = this.configService.get<string>('ai.defaultProvider', 'openai');
  }

  async getSessions(userId: string, tenantId: string) {
    return this.prisma.aiChatSession.findMany({
      where: { userId, tenantId, isActive: true },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        model: true,
        updatedAt: true,
        createdAt: true,
        messages: true,
      },
    });
  }

  async getSession(userId: string, sessionId: string) {
    const session = await this.prisma.aiChatSession.findFirst({
      where: { id: sessionId, userId, isActive: true },
    });

    if (!session) throw new NotFoundException('Chat session not found.');
    return session;
  }

  async createSession(userId: string, tenantId: string, title?: string) {
    return this.prisma.aiChatSession.create({
      data: {
        userId,
        tenantId,
        title: title || 'New Conversation',
        messages: [],
        model: this.defaultProvider,
      },
    });
  }

  async chat(
    tenantId: string,
    userId: string,
    message: string,
    sessionId?: string,
    context?: string,
  ) {
    let session: any;

    if (sessionId) {
      session = await this.getSession(userId, sessionId);
    } else {
      // Create new session
      const title = message.length > 50 ? message.substring(0, 50) + '...' : message;
      session = await this.createSession(userId, tenantId, title);
    }

    // Get conversation history
    const messages = (session.messages as any[]) || [];
    const recentMessages = messages.slice(-this.contextWindow);

    // Build system prompt with business context
    const systemPrompt = await this.buildSystemPrompt(tenantId, context);

    // Get AI response
    const response = await this.getAIResponse(
      systemPrompt,
      recentMessages,
      message,
      session.model || this.defaultProvider,
    );

    // Save messages
    const updatedMessages = [
      ...messages,
      { role: 'user', content: message, timestamp: new Date().toISOString() },
      { role: 'assistant', content: response.content, timestamp: new Date().toISOString() },
    ];

    await this.prisma.aiChatSession.update({
      where: { id: session.id },
      data: {
        messages: updatedMessages,
        title: messages.length === 0 ? message.substring(0, 100) : undefined,
      },
    });

    // Track usage
    this.eventEmitter.emit('ai.chat.completed', {
      tenantId,
      userId,
      sessionId: session.id,
      provider: session.model,
      tokensUsed: response.usage?.totalTokens || 0,
    });

    return {
      sessionId: session.id,
      message: response.content,
      model: session.model,
      suggestions: response.suggestions || [],
    };
  }

  async clearSession(userId: string, sessionId: string) {
    const session = await this.getSession(userId, sessionId);

    await this.prisma.aiChatSession.update({
      where: { id: sessionId },
      data: { messages: [] },
    });

    return { message: 'Session cleared.' };
  }

  async quickAction(tenantId: string, action: string, params: any) {
    const systemPrompt = await this.buildSystemPrompt(tenantId, action);
    let userPrompt = '';

    switch (action) {
      case 'analyze_sales':
        userPrompt = await this.buildSalesAnalysisPrompt(tenantId, params.period);
        break;
      case 'analyze_inventory':
        userPrompt = await this.buildInventoryAnalysisPrompt(tenantId);
        break;
      case 'business_summary':
        userPrompt = await this.buildBusinessSummaryPrompt(tenantId);
        break;
      default:
        throw new BadRequestException('Unknown quick action.');
    }

    const response = await this.getAIResponse(systemPrompt, [], userPrompt, this.defaultProvider);

    return {
      action,
      content: response.content,
      data: response.data || {},
      suggestions: response.suggestions || [],
    };
  }

  private async getAIResponse(
    systemPrompt: string,
    history: any[],
    userMessage: string,
    provider: string,
  ) {
    try {
      switch (provider) {
        case 'openai':
          return this.openAi.chat(systemPrompt, history, userMessage);
        case 'deepseek':
          return this.deepseek.chat(systemPrompt, history, userMessage);
        case 'claude':
          return this.claude.chat(systemPrompt, history, userMessage);
        default:
          return this.openAi.chat(systemPrompt, history, userMessage);
      }
    } catch (error) {
      this.logger.error(`AI provider error (${provider}):`, error);
      // Fallback to OpenAI
      if (provider !== 'openai') {
        return this.openAi.chat(systemPrompt, history, userMessage);
      }
      throw new BadRequestException('AI service temporarily unavailable. Please try again.');
    }
  }

  private async buildSystemPrompt(tenantId: string, context?: string): Promise<string> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true, settings: true },
    });

    const businessContext = await this.getBusinessContext(tenantId);

    return `You are IntelliWave AI Copilot, an intelligent business assistant for ${tenant?.name || 'the business'}.
You are integrated into IntelliWaveStockApp, a comprehensive SaaS ERP platform.

Your capabilities:
- Analyze sales data and provide insights
- Help with inventory management and reorder suggestions
- Assist with financial analysis and cash flow forecasting
- Detect potential fraud and anomalies
- Recommend pricing strategies
- Answer questions about the business operations
- Provide actionable recommendations

Current Business Context:
- Total Products: ${businessContext.productCount}
- Total Sales (Today): ${businessContext.todaySales} (${businessContext.todaySalesCount} transactions)
- Inventory Value: ${businessContext.inventoryValue}
- Active Customers: ${businessContext.customerCount}
- Cash Position: ${businessContext.cashPosition}
- Pending Invoices: ${businessContext.pendingInvoices}
- Low Stock Products: ${businessContext.lowStockCount}

${context ? `Additional Context: ${context}` : ''}

Guidelines:
1. Be concise and actionable in your responses
2. Use currency formatting appropriate for the business
3. Provide specific numbers and data when available
4. Suggest follow-up actions or questions
5. Flag any concerning patterns you notice
6. Maintain professional tone while being friendly
7. Never make up data - if you don't know, say so
8. Prioritize business impact in your analysis`;
  }

  private async getBusinessContext(tenantId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      productCount,
      todaySales,
      todaySalesCount,
      customerCount,
      lowStockCount,
      pendingInvoices,
    ] = await Promise.all([
      this.prisma.product.count({ where: { tenantId, deletedAt: null, isActive: true } }),
      this.prisma.sale.aggregate({
        where: { tenantId, saleDate: { gte: today }, status: 'COMPLETED' },
        _sum: { total: true },
      }),
      this.prisma.sale.count({ where: { tenantId, saleDate: { gte: today }, status: 'COMPLETED' } }),
      this.prisma.customer.count({ where: { tenantId, deletedAt: null, isActive: true } }),
      this.prisma.stockItem.count({
        where: {
          product: { tenantId, deletedAt: null, isActive: true },
          quantity: { lte: 5 },
        },
      }),
      this.prisma.invoice.aggregate({
        where: { tenantId, status: { in: ['SENT', 'OVERDUE', 'PARTIALLY_PAID'] }, balanceDue: { gt: 0 } },
        _sum: { balanceDue: true },
      }),
    ]);

    // Get cash position from chart of accounts
    const cashAccount = await this.prisma.chartOfAccount.findFirst({
      where: { tenantId, type: 'ASSET', subtype: 'CASH' },
      include: {
        journalItems: {
          where: { journalEntry: { isPosted: true } },
          select: { debit: true, credit: true },
        },
      },
    });

    const cashPosition = cashAccount
      ? cashAccount.journalItems.reduce((sum, item) => sum + Number(item.debit) - Number(item.credit), 0)
      : 0;

    // Calculate inventory value
    const stockItems = await this.prisma.stockItem.findMany({
      where: { product: { tenantId, deletedAt: null }, quantity: { gt: 0 } },
      include: { product: { select: { costPrice: true } } },
    });

    const inventoryValue = stockItems.reduce(
      (sum, si) => sum + Number(si.quantity) * Number(si.product.costPrice),
      0,
    );

    return {
      productCount,
      todaySales: `KES ${Number(todaySales._sum.total || 0).toLocaleString()}`,
      todaySalesCount: todaySalesCount,
      inventoryValue: `KES ${inventoryValue.toLocaleString()}`,
      customerCount,
      cashPosition: `KES ${cashPosition.toLocaleString()}`,
      pendingInvoices: `KES ${Number(pendingInvoices._sum.balanceDue || 0).toLocaleString()}`,
      lowStockCount,
    };
  }

  private async buildSalesAnalysisPrompt(tenantId: string, period?: string): Promise<string> {
    const days = period === 'week' ? 7 : period === 'month' ? 30 : 1;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const sales = await this.prisma.sale.findMany({
      where: { tenantId, saleDate: { gte: startDate }, status: 'COMPLETED' },
      select: { total: true, saleDate: true, paymentMethod: true, branchId: true },
      orderBy: { saleDate: 'desc' },
    });

    const totalSales = sales.reduce((sum, s) => sum + Number(s.total), 0);
    const avgSale = sales.length > 0 ? totalSales / sales.length : 0;

    return `Please analyze the following sales data for the last ${days} days:

Total Sales: KES ${totalSales.toLocaleString()}
Number of Transactions: ${sales.length}
Average Transaction Value: KES ${avgSale.toFixed(2)}

${JSON.stringify(sales.slice(0, 50), null, 2)}

Please provide:
1. Key trends and patterns
2. Top performing days
3. Payment method breakdown
4. Actionable recommendations to increase sales
5. Any concerning patterns`;
  }

  private async buildInventoryAnalysisPrompt(tenantId: string): Promise<string> {
    const lowStock = await this.prisma.stockItem.findMany({
      where: {
        product: { tenantId, deletedAt: null, isActive: true },
        quantity: { lte: 5 },
      },
      include: { product: { select: { name: true, sku: true, sellingPrice: true } }, warehouse: { select: { name: true } } },
      take: 20,
    });

    return `Please analyze the current inventory status:

Low Stock Products: ${lowStock.length}

${lowStock.map((s) => `- ${s.product.name} (${s.product.sku}): ${s.quantity} units in ${s.warehouse.name}`).join('\n')}

Please provide:
1. Risk assessment for stockouts
2. Recommended reorder quantities
3. Products that should be prioritized
4. Inventory optimization suggestions`;
  }

  private async buildBusinessSummaryPrompt(tenantId: string): Promise<string> {
    const context = await this.getBusinessContext(tenantId);

    return `Please provide a comprehensive business summary based on the following data:

${JSON.stringify(context, null, 2)}

Please include:
1. Overall business health assessment
2. Key metrics and their implications
3. Areas of concern
4. Opportunities for growth
5. Top 3 recommended actions`;
  }
}