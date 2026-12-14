import { runInBackground } from './background';

describe('runInBackground', () => {
  it('lets the work run to completion outside a serverless host', async () => {
    let done = false;
    const work = new Promise<void>((resolve) =>
      setTimeout(() => {
        done = true;
        resolve();
      }, 5),
    );
    runInBackground(work);
    await work;
    expect(done).toBe(true);
  });

  it('refuses a value that is not a promise, so a missing await is caught in tests', () => {
    expect(() =>
      runInBackground(undefined as unknown as Promise<void>),
    ).toThrow(TypeError);
  });
});
