import { installFakeApi } from '../test/fake-api';
import { notesApi } from './notes';

const note = {
  id: 7,
  title: 'Trip',
  content: '<p>Pack</p>',
  isPinned: false,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
};
const page = {
  notes: [],
  pagination: {
    page: 1,
    limit: 1,
    totalItems: 42,
    totalPages: 42,
    hasNextPage: true,
    hasPreviousPage: false,
  },
};

describe('notesApi', () => {
  it('sends only the needed query values', async () => {
    const api = installFakeApi({
      'GET /notes': { status: 200, body: { success: true, data: page } },
    });

    await notesApi.list({
      search: '  ',
      pinnedOnly: false,
      sort: 'updatedAt',
      order: 'desc',
      page: 1,
    });
    await notesApi.list({
      search: ' milk ',
      pinnedOnly: true,
      sort: 'title',
      order: 'asc',
      page: 3,
    });

    expect(api.requests[0]?.params).toEqual({
      sort: 'updatedAt',
      order: 'desc',
      page: '1',
      limit: '12',
    });
    expect(api.requests[1]?.params).toEqual({
      sort: 'title',
      order: 'asc',
      page: '3',
      limit: '12',
      search: 'milk',
      pinned: 'true',
    });
  });

  it('reads the total for the note count', async () => {
    const api = installFakeApi({
      'GET /notes': { status: 200, body: { success: true, data: page } },
    });

    await expect(notesApi.count()).resolves.toBe(42);
    expect(api.requests[0]?.params.limit).toBe('1');
  });

  it('gets, creates, updates and deletes a note', async () => {
    const reply = { status: 200, body: { success: true, data: { note } } };
    const api = installFakeApi({
      'GET /notes/7': reply,
      'POST /notes': { ...reply, status: 201 },
      'PATCH /notes/7': reply,
      'DELETE /notes/7': { status: 200, body: { success: true, data: { id: 7 } } },
    });

    await expect(notesApi.get(7)).resolves.toEqual(note);
    await expect(notesApi.create({ title: 'Trip', content: '<p>Pack</p>' })).resolves.toEqual(note);
    await expect(notesApi.update(7, { isPinned: true })).resolves.toEqual(note);
    await expect(notesApi.remove(7)).resolves.toBeUndefined();

    expect(api.requests.map((request) => [request.method, request.url, request.body])).toEqual([
      ['GET', '/notes/7', undefined],
      ['POST', '/notes', { title: 'Trip', content: '<p>Pack</p>' }],
      ['PATCH', '/notes/7', { isPinned: true }],
      ['DELETE', '/notes/7', undefined],
    ]);
  });
});
