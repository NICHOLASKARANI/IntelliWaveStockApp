import { Injectable } from '@nestjs/common'; @Injectable() export class SSOService { async authenticate(provider: string, profile: any) { return profile; } }
