import {
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  NodeEnv,
  type EnvironmentVariables,
} from '../../config/env.validation';

/** One named unit of work a job runs; its failure is logged and never stops the other tasks. */
export interface JobTask {
  name: string;
  run: () => Promise<unknown>;
}

/**
 * Base for the periodic background jobs (booking lifecycle, payments, flight status, currency). It runs
 * the startup tasks once at bootstrap, then the tasks every `intervalMs`, on an unref'd timer so it never
 * keeps the process alive, and clears the timer at shutdown. Nothing starts under NODE_ENV=test: tests
 * call the job methods directly with a fixed `now`. No scheduler dependency is needed for this.
 *
 * Every task's failure is caught and logged with its stack, so one failing task neither crashes the
 * process nor stops the others or the next tick. Jobs must be safe to run on several API instances at
 * once (status-conditioned writes).
 */
export abstract class IntervalJob
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  /**
   * Every job of this process. A host that cannot keep a timer alive between requests (serverless) calls
   * runDueJobs() from a request or a cron instead of waiting for the timers.
   */
  private static readonly instances = new Set<IntervalJob>();

  protected readonly logger = new Logger(this.constructor.name);
  private timer?: NodeJS.Timeout;
  private lastRunAt = 0;

  protected constructor(
    protected readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly intervalMs: number,
    /** Prefix of a failure message, e.g. "Payment job" gives `Payment job "x" failed: ...`. */
    private readonly label: string,
  ) {
    IntervalJob.instances.add(this);
  }

  /**
   * Runs the tick of every job whose interval has passed since it last ran (all of them when `force`),
   * and resolves when they are done. Never throws: a failing task is logged by its job.
   */
  static async runDueJobs(force = false, now = Date.now()): Promise<number> {
    const due = [...IntervalJob.instances].filter(
      (job) => force || now - job.lastRunAt >= job.intervalMs,
    );
    await Promise.all(due.map((job) => job.runTick(now)));
    return due.length;
  }

  private runTick(now: number): Promise<unknown> {
    this.lastRunAt = now;
    return this.runAll(this.tasks());
  }

  /** The tasks run on every tick, in parallel. */
  protected abstract tasks(): JobTask[];

  /** The tasks run once at bootstrap; the tick's tasks unless a job needs a different first run. */
  protected startupTasks(): JobTask[] {
    return this.tasks();
  }

  /** Hook to scrub a failure's message and stack before they are logged (e.g. an API key). */
  protected redact(text: string): string {
    return text;
  }

  onApplicationBootstrap(): void {
    if (this.config.get('NODE_ENV', { infer: true }) === NodeEnv.Test) return;
    this.lastRunAt = Date.now();
    void this.runAll(this.startupTasks());
    this.timer = setInterval(
      () => void this.runTick(Date.now()),
      this.intervalMs,
    );
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    IntervalJob.instances.delete(this);
    if (this.timer) clearInterval(this.timer);
  }

  private runAll(tasks: JobTask[]): Promise<unknown> {
    return Promise.all(
      tasks.map((task) =>
        task.run().catch((e: unknown) => this.logFailure(task.name, e)),
      ),
    );
  }

  private logFailure(name: string, e: unknown): void {
    const reason = e instanceof Error ? e.message : String(e);
    this.logger.error(
      this.redact(`${this.label} "${name}" failed: ${reason}`),
      e instanceof Error && e.stack ? this.redact(e.stack) : undefined,
    );
  }
}
