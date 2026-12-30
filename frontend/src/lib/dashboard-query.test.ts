import { DEFAULT_QUERY, isFiltered, parseDashboardQuery, toSearchParams } from './dashboard-query';

const parse = (query: string) => parseDashboardQuery(new URLSearchParams(query));

describe('parseDashboardQuery', () => {
  it('uses the defaults for an empty URL', () => {
    expect(parse('')).toEqual(DEFAULT_QUERY);
  });

  it('reads search, filter, sort, order and page', () => {
    expect(parse('q=shopping+list&filter=pinned&sort=title&order=asc&page=3')).toEqual({
      search: 'shopping list',
      pinnedOnly: true,
      sort: 'title',
      order: 'asc',
      page: 3,
    });
  });

  it.each(['page=0', 'page=-2', 'page=1.5', 'page=abc', 'page=999999999'])(
    'falls back to page 1 for %s',
    (query) => {
      expect(parse(query).page).toBe(1);
    },
  );

  it('ignores unknown sort, order and filter values', () => {
    expect(parse('sort=password&order=sideways&filter=secret')).toEqual(DEFAULT_QUERY);
  });

  it('cuts a very long search to the server limit', () => {
    expect(parse(`q=${'a'.repeat(250)}`).search).toHaveLength(200);
  });
});

describe('toSearchParams', () => {
  it('leaves out default values', () => {
    expect(toSearchParams(DEFAULT_QUERY).toString()).toBe('');
  });

  it('writes the values that differ from the defaults', () => {
    const params = toSearchParams({
      search: 'ideas',
      pinnedOnly: true,
      sort: 'createdAt',
      order: 'asc',
      page: 2,
    });
    expect(params.toString()).toBe('q=ideas&filter=pinned&sort=createdAt&order=asc&page=2');
  });

  it('round-trips through parseDashboardQuery', () => {
    const query = {
      search: '50% off_now',
      pinnedOnly: false,
      sort: 'title',
      order: 'desc',
      page: 4,
    } as const;
    expect(parseDashboardQuery(toSearchParams(query))).toEqual(query);
  });

  it('does not write a search made only of spaces', () => {
    expect(toSearchParams({ ...DEFAULT_QUERY, search: '   ' }).has('q')).toBe(false);
  });
});

describe('isFiltered', () => {
  it('is true only for a search or the pinned filter', () => {
    expect(isFiltered(DEFAULT_QUERY)).toBe(false);
    expect(isFiltered({ ...DEFAULT_QUERY, sort: 'title', page: 3 })).toBe(false);
    expect(isFiltered({ ...DEFAULT_QUERY, search: 'x' })).toBe(true);
    expect(isFiltered({ ...DEFAULT_QUERY, pinnedOnly: true })).toBe(true);
  });
});
