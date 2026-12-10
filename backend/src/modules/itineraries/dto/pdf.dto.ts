import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches } from 'class-validator';

/** ITN-28: the display currency of the PDF's converted budget total. */
export class ItineraryPdfQueryDto {
  @ApiPropertyOptional({
    example: 'EUR',
    description:
      "Show the converted budget total in this currency (GET /api/currencies) instead of the caller's preferred currency (ACC-09), which defaults to the platform currency.",
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency must be a 3-letter ISO 4217 code',
  })
  currency?: string;
}
