import { Global, Module } from '@nestjs/common';
import { MAILER } from '../../common/contracts';
import { SmtpMailer } from './smtp-mailer';

/** Global so notifications and users can inject MAILER (GEN-01-B). */
@Global()
@Module({
  providers: [SmtpMailer, { provide: MAILER, useExisting: SmtpMailer }],
  exports: [MAILER],
})
export class MailModule {}
