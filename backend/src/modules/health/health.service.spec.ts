import { HealthService } from './health.service';

/** TRVL-128: the replica set name is shown outside production and hidden in production. */
describe('HealthService', () => {
  const original = process.env.NODE_ENV;
  const connection = {
    db: {
      admin: () => ({ command: () => Promise.resolve({ setName: 'rs0' }) }),
    },
  };
  const service = () => new HealthService(connection as never);

  afterEach(() => {
    process.env.NODE_ENV = original;
  });

  it('reports the replica set outside production', async () => {
    process.env.NODE_ENV = 'development';
    expect(await service().check()).toMatchObject({
      status: 'ok',
      db: 'up',
      replicaSet: 'rs0',
    });
  });

  it('does not disclose the replica set in production', async () => {
    process.env.NODE_ENV = 'production';
    expect(await service().check()).toMatchObject({
      status: 'ok',
      db: 'up',
      replicaSet: null,
    });
  });
});
