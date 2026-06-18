import { Injectable } from '@nestjs/common'; @Injectable() export class AIAgentFactory { createAgent(type: string) { return { type }; } }
