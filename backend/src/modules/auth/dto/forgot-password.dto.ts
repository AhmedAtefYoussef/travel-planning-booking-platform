import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NewPasswordRules } from '../../users';

const normaliseEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/**
 * ACC-07 step 1. Only presence is checked: a malformed address simply matches no account and gets the
 * same answer as any other, so the response never hints at which accounts exist.
 */
export class ForgotPasswordDto {
  @ApiProperty({ example: 'mona@example.com' })
  @Transform(normaliseEmail)
  @IsString()
  @IsNotEmpty({ message: 'email is required' })
  @MaxLength(254)
  email!: string;
}

/** ACC-07: the same text whether or not the email belongs to an account. */
export class ForgotPasswordResponseDto {
  @ApiProperty({
    example:
      'If an account uses this email, we sent it a link to reset the password. The link works once, for 30 minutes.',
  })
  message!: string;
}

/** ACC-07 step 2: the token from the emailed link and a new password that meets the ACC-01 rules. */
export class ResetForgottenPasswordDto {
  @ApiProperty({
    example: 'q3J1c2V0LXRva2VuLWZyb20tdGhlLWVtYWlsLWxpbms',
    description: 'The token from the reset link',
  })
  @IsString()
  @IsNotEmpty({ message: 'token is required' })
  @MaxLength(200)
  token!: string;

  @NewPasswordRules('Journey2027')
  newPassword!: string;
}
