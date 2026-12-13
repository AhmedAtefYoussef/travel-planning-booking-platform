import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** ACC-02: the token from the emailed verification link. */
export class VerifyEmailQueryDto {
  @ApiProperty({
    example: 'q3J1c2V0LXRva2VuLWZyb20tdGhlLWVtYWlsLWxpbms',
    description: 'The token from the verification link',
  })
  @IsString()
  @IsNotEmpty({ message: 'token is required' })
  @MaxLength(200)
  token!: string;
}

/** ACC-02: a plain confirmation message. */
export class VerifyEmailResponseDto {
  @ApiProperty({ example: 'Your email is verified. You can now book.' })
  message!: string;
}
