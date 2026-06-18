import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@shared/database/prisma.service';
import { RedisService } from '@shared/cache/redis.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import axios from 'axios';
import { TransactionStatus } from '@prisma/client';

@Injectable()
export class MpesaService {
  private readonly logger = new Logger(MpesaService.name);
  private readonly consumerKey: string;
  private readonly consumerSecret: string;
  private readonly passkey: string;
  private readonly shortcode: string;
  private readonly environment: string;
  private readonly callbackUrl: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.consumerKey = this.configService.get<string>('payment.mpesa.consumerKey', '');
    this.consumerSecret = this.configService.get<string>('payment.mpesa.consumerSecret', '');
    this.passkey = this.configService.get<string>('payment.mpesa.passkey', '');
    this.shortcode = this.configService.get<string>('payment.mpesa.shortcode', '174379');
    this.environment = this.configService.get<string>('payment.mpesa.environment', 'sandbox');
    this.callbackUrl = this.configService.get<string>('payment.mpesa.callbackUrl', '');
  }

  private getBaseUrl(): string {
    return this.environment === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';
  }

  private async getAccessToken(): Promise<string> {
    const cacheKey = 'mpesa:access_token';

    // Try cache first
    const cached = await this.redis.get<string>(cacheKey);
    if (cached) return cached;

    try {
      const auth = Buffer.from(`${this.consumerKey}:${this.consumerSecret}`).toString('base64');
      const response = await axios.get(
        `${this.getBaseUrl()}/oauth/v1/generate?grant_type=client_credentials`,
        { headers: { Authorization: `Basic ${auth}` } },
      );

      const token = response.data.access_token;
      // Cache for 55 minutes (token expires in 60 min)
      await this.redis.set(cacheKey, token, 3300);

      return token;
    } catch (error: any) {
      this.logger.error('Failed to get M-Pesa access token:', error.response?.data || error.message);
      throw new BadRequestException('Failed to authenticate with M-Pesa.');
    }
  }

  async stkPush(
    tenantId: string,
    phoneNumber: string,
    amount: number,
    accountReference: string,
    transactionDesc: string = 'Payment',
  ) {
    const token = await this.getAccessToken();
    const timestamp = this.generateTimestamp();
    const password = Buffer.from(`${this.shortcode}${this.passkey}${timestamp}`).toString('base64');

    // Format phone number (remove +254 or 0 prefix, ensure 254 format)
    const formattedPhone = this.formatPhoneNumber(phoneNumber);

    const payload = {
      BusinessShortCode: this.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: Math.round(amount),
      PartyA: formattedPhone,
      PartyB: this.shortcode,
      PhoneNumber: formattedPhone,
      CallBackURL: this.callbackUrl || 'https://api.intelliwave.app/v1/payments/mpesa/callback',
      AccountReference: accountReference?.substring(0, 12) || 'IntelliWave',
      TransactionDesc: transactionDesc?.substring(0, 13) || 'Payment',
    };

    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/mpesa/stkpush/v1/processrequest`,
        payload,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
      );

      const result = response.data;

      // Store transaction
      const transaction = await this.prisma.transaction.create({
        data: {
          tenantId,
          gateway: 'MPESA',
          gatewayTransactionId: result.MerchantRequestID,
          checkoutRequestId: result.CheckoutRequestID,
          merchantRequestId: result.MerchantRequestID,
          amount,
          currency: 'KES',
          phoneNumber: formattedPhone,
          accountReference,
          transactionDescription: transactionDesc,
          status: TransactionStatus.PROCESSING,
          rawRequest: payload,
          rawResponse: result,
        },
      });

      this.eventEmitter.emit('payment.mpesa.initiated', {
        tenantId,
        transactionId: transaction.id,
        checkoutRequestId: result.CheckoutRequestID,
        amount,
        phoneNumber: formattedPhone,
      });

      return {
        success: true,
        message: 'STK Push initiated. Please check your phone to complete payment.',
        transactionId: transaction.id,
        checkoutRequestId: result.CheckoutRequestID,
        merchantRequestId: result.MerchantRequestID,
        responseCode: result.ResponseCode,
        responseDescription: result.ResponseDescription,
      };
    } catch (error: any) {
      this.logger.error('M-Pesa STK Push failed:', error.response?.data || error.message);

      // Store failed transaction
      await this.prisma.transaction.create({
        data: {
          tenantId,
          gateway: 'MPESA',
          amount,
          currency: 'KES',
          phoneNumber: formattedPhone,
          accountReference,
          transactionDescription: transactionDesc,
          status: TransactionStatus.FAILED,
          rawRequest: payload,
          rawResponse: error.response?.data || {},
          resultDescription: error.response?.data?.errorMessage || error.message,
        },
      });

      throw new BadRequestException(
        error.response?.data?.errorMessage || 'M-Pesa payment request failed. Please try again.',
      );
    }
  }

  async queryStatus(tenantId: string, checkoutRequestId: string) {
    const token = await this.getAccessToken();
    const timestamp = this.generateTimestamp();
    const password = Buffer.from(`${this.shortcode}${this.passkey}${timestamp}`).toString('base64');

    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/mpesa/stkpushquery/v1/query`,
        {
          BusinessShortCode: this.shortcode,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: checkoutRequestId,
        },
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
      );

      const result = response.data;

      // Update transaction if successful
      if (result.ResultCode === '0') {
        await this.updateTransactionFromCallback({
          CheckoutRequestID: checkoutRequestId,
          ResultCode: result.ResultCode,
          ResultDesc: result.ResultDesc,
          MpesaReceiptNumber: result.MpesaReceiptNumber,
          Amount: result.Amount,
          PhoneNumber: result.PhoneNumber,
        } as any);
      }

      return result;
    } catch (error: any) {
      this.logger.error('M-Pesa status query failed:', error.response?.data || error.message);
      throw new BadRequestException('Failed to query M-Pesa status.');
    }
  }

  async b2c(tenantId: string, phoneNumber: string, amount: number, remarks?: string) {
    const token = await this.getAccessToken();

    const payload = {
      OriginatorConversationID: `B2C_${Date.now()}`,
      InitiatorName: this.configService.get<string>('payment.mpesa.initiatorName', ''),
      SecurityCredential: this.configService.get<string>('payment.mpesa.securityCredential', ''),
      CommandID: 'BusinessPayment',
      Amount: Math.round(amount),
      PartyA: this.shortcode,
      PartyB: this.formatPhoneNumber(phoneNumber),
      Remarks: remarks || 'Payment',
      QueueTimeOutURL: `${this.callbackUrl}/b2c/timeout`,
      ResultURL: `${this.callbackUrl}/b2c/result`,
      Occasion: remarks || '',
    };

    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/mpesa/b2c/v1/paymentrequest`,
        payload,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
      );

      await this.prisma.transaction.create({
        data: {
          tenantId,
          gateway: 'MPESA_B2C',
          gatewayTransactionId: response.data.ConversationID,
          amount,
          currency: 'KES',
          phoneNumber: this.formatPhoneNumber(phoneNumber),
          status: TransactionStatus.PROCESSING,
          rawRequest: payload,
          rawResponse: response.data,
        },
      });

      return { success: true, message: 'B2C payment initiated.', data: response.data };
    } catch (error: any) {
      this.logger.error('M-Pesa B2C failed:', error.response?.data || error.message);
      throw new BadRequestException(error.response?.data?.errorMessage || 'B2C payment failed.');
    }
  }

  async b2b(tenantId: string, shortcode: string, amount: number, remarks?: string) {
    const token = await this.getAccessToken();

    const payload = {
      OriginatorConversationID: `B2B_${Date.now()}`,
      Initiator: this.configService.get<string>('payment.mpesa.initiatorName', ''),
      SecurityCredential: this.configService.get<string>('payment.mpesa.securityCredential', ''),
      CommandID: 'BusinessPayBill',
      SenderIdentifierType: '4',
      RecieverIdentifierType: '4',
      Amount: Math.round(amount),
      PartyA: this.shortcode,
      PartyB: shortcode,
      AccountReference: remarks || 'Payment',
      Requester: this.configService.get<string>('payment.mpesa.initiatorName', ''),
      Remarks: remarks || 'Payment',
      QueueTimeOutURL: `${this.callbackUrl}/b2b/timeout`,
      ResultURL: `${this.callbackUrl}/b2b/result`,
    };

    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/mpesa/b2b/v1/paymentrequest`,
        payload,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
      );

      return { success: true, message: 'B2B payment initiated.', data: response.data };
    } catch (error: any) {
      this.logger.error('M-Pesa B2B failed:', error.response?.data || error.message);
      throw new BadRequestException(error.response?.data?.errorMessage || 'B2B payment failed.');
    }
  }

  async registerUrls(tenantId: string) {
    const token = await this.getAccessToken();

    const payload = {
      ShortCode: this.shortcode,
      ResponseType: 'Completed',
      ConfirmationURL: `${this.callbackUrl}/confirmation`,
      ValidationURL: `${this.callbackUrl}/validation`,
    };

    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/mpesa/c2b/v1/registerurl`,
        payload,
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } },
      );

      return { success: true, message: 'URLs registered successfully.', data: response.data };
    } catch (error: any) {
      this.logger.error('M-Pesa URL registration failed:', error.response?.data || error.message);
      throw new BadRequestException('Failed to register M-Pesa URLs.');
    }
  }

  async handleCallback(callback: any) {
    this.logger.log('M-Pesa callback received:', JSON.stringify(callback));

    const body = callback.Body?.stkCallback || callback;

    const resultCode = body.ResultCode;
    const checkoutRequestId = body.CheckoutRequestID;
    const resultDesc = body.ResultDesc;

    if (resultCode === 0) {
      // Payment successful
      await this.updateTransactionFromCallback(body);
    } else {
      // Payment failed
      await this.prisma.transaction.updateMany({
        where: { checkoutRequestId },
        data: {
          status: TransactionStatus.FAILED,
          resultCode: String(resultCode),
          resultDescription: resultDesc,
          rawCallback: callback,
        },
      });
    }

    // Always respond with success to M-Pesa
    return { ResultCode: 0, ResultDesc: 'Accepted' };
  }

  async handleConfirmation(confirmation: any) {
    this.logger.log('M-Pesa confirmation:', JSON.stringify(confirmation));

    const { TransID, TransAmount, BillRefNumber, MSISDN, TransTime } = confirmation;

    // Create or update transaction
    const existing = await this.prisma.transaction.findFirst({
      where: { gatewayTransactionId: TransID },
    });

    if (!existing) {
      await this.prisma.transaction.create({
        data: {
          tenantId: await this.findTenantByShortcode(confirmation.BusinessShortCode),
          gateway: 'MPESA_C2B',
          gatewayTransactionId: TransID,
          amount: parseFloat(TransAmount),
          currency: 'KES',
          phoneNumber: MSISDN,
          accountReference: BillRefNumber,
          status: TransactionStatus.COMPLETED,
          rawCallback: confirmation,
          completedAt: new Date(TransTime),
        },
      });
    }

    return { ResultCode: 0, ResultDesc: 'Accepted' };
  }

  async handleValidation(validation: any) {
    this.logger.log('M-Pesa validation:', JSON.stringify(validation));

    // Validate the transaction - accept all for now
    return {
      ResultCode: 0,
      ResultDesc: 'Accepted',
    };
  }

  private async updateTransactionFromCallback(body: any) {
    const checkoutRequestId = body.CheckoutRequestID;
    const mpesaReceiptNumber = body.MpesaReceiptNumber || body.TransID;

    const updated = await this.prisma.transaction.updateMany({
      where: { checkoutRequestId },
      data: {
        status: TransactionStatus.COMPLETED,
        gatewayTransactionId: mpesaReceiptNumber,
        resultCode: '0',
        resultDescription: body.ResultDesc || 'Success',
        rawCallback: body,
        completedAt: new Date(),
      },
    });

    if (updated.count > 0) {
      // Get the transaction to emit event
      const transaction = await this.prisma.transaction.findFirst({
        where: { checkoutRequestId },
      });

      if (transaction) {
        this.eventEmitter.emit('payment.mpesa.completed', {
          tenantId: transaction.tenantId,
          transactionId: transaction.id,
          checkoutRequestId,
          mpesaReceiptNumber,
          amount: Number(transaction.amount),
          phoneNumber: transaction.phoneNumber,
        });

        // Auto-reconcile if linked to a payment
        if (transaction.paymentId) {
          await this.prisma.payment.update({
            where: { id: transaction.paymentId },
            data: { status: 'COMPLETED' },
          });
        }
      }
    }
  }

  private async findTenantByShortcode(shortcode: string): Promise<string> {
    // In production, look up tenant by their configured shortcode
    const setting = await this.prisma.setting.findFirst({
      where: {
        key: 'mpesa_shortcode',
        value: { equals: { shortcode } },
      },
    });
    return setting?.tenantId || '';
  }

  private formatPhoneNumber(phone: string): string {
    // Remove all non-digits
    let cleaned = phone.replace(/\D/g, '');

    // Handle various formats
    if (cleaned.startsWith('0')) {
      cleaned = '254' + cleaned.substring(1);
    } else if (cleaned.startsWith('254')) {
      // Already correct
    } else if (cleaned.startsWith('+254')) {
      cleaned = cleaned.substring(1);
    } else if (cleaned.length === 9) {
      cleaned = '254' + cleaned;
    }

    return cleaned;
  }

  private generateTimestamp(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}${hours}${minutes}${seconds}`;
  }
}