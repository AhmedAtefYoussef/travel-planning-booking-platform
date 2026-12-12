import { timingSafeEqual } from 'node:crypto';
import { Controller, Get, Headers, HttpCode, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { NoRateLimit } from '../../common/security/rate-limit';
import { IntervalJob } from '../../common/utils/interval-job';

/**
 * Entry point for a scheduler (Vercel Cron) on a host that cannot keep the in-process timers running
 * between requests. It runs every background job once, whether or not its interval has passed; the jobs
 * are safe to run twice (status-conditioned writes). Not part of the public API, so it is not in
 * Swagger. It answers 401 unless the caller sends `Authorization: Bearer <CRON_SECRET>`.
 */
@ApiExcludeController()
@NoRateLimit()
@Controller('internal/jobs')
export class JobsController {
  constructor(private readonly config: ConfigService) {}

  @Get('run')
  @Public()
  @HttpCode(200)
  async run(
    @Headers('authorization') authorization?: string,
  ): Promise<{ ran: number }> {
    const secret = this.config.get<string>('CRON_SECRET');
    const given = Buffer.from(authorization ?? '');
    const wanted = Buffer.from(`Bearer ${secret ?? ''}`);
    const same =
      given.length === wanted.length && timingSafeEqual(given, wanted);
    if (!secret || !same)
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.UNAUTHENTICATED,
        'Authentication required',
      );
    return { ran: await IntervalJob.runDueJobs(true) };
  }
}
