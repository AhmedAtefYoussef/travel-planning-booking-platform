import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ProviderListQueryDto } from './provider-directory.dto';

const toDto = (query: object) => plainToInstance(ProviderListQueryDto, query);
const failing = (query: object) =>
  validateSync(toDto(query)).map((e) => e.property);

describe('ProviderListQueryDto (ACC-15, ACC-13)', () => {
  it('lets every filter be left out and defaults to page 1', () => {
    expect(failing({})).toEqual([]);
    expect(toDto({}).page).toBe(1);
  });

  it('normalises type, status and q', () => {
    const dto = toDto({ type: ' HoTeL ', status: 'inactive', q: '  Nile  ' });
    expect(dto).toMatchObject({ type: 'hotel', status: 'INACTIVE', q: 'Nile' });
    expect(failing(dto)).toEqual([]);
  });

  it.each(['plane', 'airlines', '', 'AIRLINE,HOTEL'])(
    'rejects the type %p',
    (type) => {
      expect(failing({ type })).toEqual(['type']);
    },
  );

  it.each(['active-ish', 'SUSPENDED', '', 'true'])(
    'rejects the status %p',
    (status) => {
      expect(failing({ status })).toEqual(['status']);
    },
  );

  it('accepts a 100-character q and rejects 101 (after trimming)', () => {
    expect(failing({ q: 'a'.repeat(100) })).toEqual([]);
    expect(failing({ q: ` ${'a'.repeat(100)} ` })).toEqual([]);
    expect(failing({ q: 'a'.repeat(101) })).toEqual(['q']);
  });

  it('rejects q given twice', () => {
    expect(failing({ q: ['a', 'b'] })).toEqual(['q']);
  });
});
