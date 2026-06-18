import {
  IsString, IsNumber, IsOptional, IsUUID, IsArray, ValidateNested, Min, Max, IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SaleItemDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() batchId?: string;
  @ApiProperty() @IsNumber() @Min(0.001) quantity: number;
  @ApiProperty() @IsNumber() @Min(0) unitPrice: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) discount?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class CreateSaleDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() cashRegisterId?: string;
  @ApiProperty({ type: [SaleItemDto] }) @IsArray() @ValidateNested({ each: true }) @Type(() => SaleItemDto) items: SaleItemDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() paymentMethod?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) amountPaid?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() discountType?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) discountValue?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class UpdateSaleDto {
  @ApiPropertyOptional({ type: [SaleItemDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => SaleItemDto) items?: SaleItemDto[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
}

export class VoidSaleDto { @ApiProperty() @IsString() reason: string; }

export class RefundSaleDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsUUID('4', { each: true }) itemIds: string[];
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) refundAmount?: number;
  @ApiProperty() @IsString() reason: string;
}

export class ApplyDiscountDto {
  @ApiProperty() @IsString() discountType: string;
  @ApiProperty() @IsNumber() @Min(0) discountValue: number;
  @ApiPropertyOptional() @IsOptional() @IsString() reason?: string;
}

export class CreateCashRegisterDto {
  @ApiProperty() @IsString() name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() code?: string;
  @ApiProperty() @IsNumber() @Min(0) openingBalance: number;
}

export class CloseCashRegisterDto {
  @ApiProperty() @IsNumber() @Min(0) actualCash: number;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}

export class SaleQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() skip?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() take?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() paymentMethod?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
}
