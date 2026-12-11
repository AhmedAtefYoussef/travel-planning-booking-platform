import { Test } from '@nestjs/testing';
import { checkOpenApi, OpenApiLike } from '../../../scripts/openapi-rules';
import { buildOpenApiDocument } from '../../common/swagger/swagger.setup';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { PublicBudgetsController } from './public-budgets.controller';

interface Operation {
  security?: unknown[];
  responses: Record<string, unknown>;
}

/** ITN-21, ITN-18: the OpenAPI document tells the truth about which budget routes need a session. */
describe('Budgets OpenAPI document: ITN-21, ITN-18', () => {
  async function build() {
    const moduleRef = await Test.createTestingModule({
      controllers: [BudgetsController, PublicBudgetsController],
      providers: [{ provide: BudgetsService, useValue: {} }],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    const doc = buildOpenApiDocument(app);
    await app.close();
    return doc;
  }

  it('documents the public budget summary with no security and no 401/403', async () => {
    const doc = await build();
    const op = doc.paths['/api/itineraries/public/{id}/budget-summary']
      .get as unknown as Operation;
    expect(op.security).toBeUndefined();
    expect(Object.keys(op.responses)).not.toContain('401');
    expect(Object.keys(op.responses)).not.toContain('403');
    expect(Object.keys(op.responses)).toEqual(
      expect.arrayContaining(['200', '400', '404', '503']),
    );
  });

  it('keeps cookie security and 401/403 on every protected budget route', async () => {
    const doc = await build();
    const protectedOps = Object.entries(doc.paths)
      .filter(([path]) => !path.includes('/public/'))
      .flatMap(([path, item]) =>
        Object.values(item as unknown as Record<string, Operation>).map(
          (op) => ({ path, op }),
        ),
      );
    expect(protectedOps.length).toBeGreaterThan(5);
    for (const { path, op } of protectedOps) {
      expect(JSON.stringify(op.security)).toContain('access_token');
      expect(Object.keys(op.responses)).toEqual(
        expect.arrayContaining(['401', '403']),
      );
      expect(path).toMatch(/^\/api\//);
    }
  });

  it('still passes the openapi-contract rules', async () => {
    const doc = await build();
    expect(
      checkOpenApi(
        doc as unknown as OpenApiLike,
        new Set(['ITN-14', 'ITN-16', 'ITN-18', 'ITN-21', 'ITN-27']),
      ),
    ).toEqual([]);
  });
});
