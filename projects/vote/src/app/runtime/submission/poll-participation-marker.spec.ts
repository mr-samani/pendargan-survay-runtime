import { markPollParticipation, POLL_PARTICIPATION_STORAGE_KEY } from './poll-participation-marker';

function createStorage(initial: string | null = null) {
  const values = new Map<string, string>();
  if (initial !== null) values.set(POLL_PARTICIPATION_STORAGE_KEY, initial);
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
  };
}

describe('markPollParticipation', () => {
  it('adds a poll to the legacy _ga2 list without duplicating existing entries', () => {
    const storage = createStorage('["poll-a"]');
    expect(markPollParticipation(storage, 'poll-b')).toBe(true);
    expect(JSON.parse(storage.values.get(POLL_PARTICIPATION_STORAGE_KEY)!)).toEqual(['poll-a', 'poll-b']);
    expect(markPollParticipation(storage, 'poll-a')).toBe(true);
    expect(JSON.parse(storage.values.get(POLL_PARTICIPATION_STORAGE_KEY)!)).toEqual(['poll-a', 'poll-b']);
  });

  it('repairs malformed legacy storage and ignores invalid list entries', () => {
    const storage = createStorage('{broken');
    expect(markPollParticipation(storage, 'poll-a')).toBe(true);
    expect(JSON.parse(storage.values.get(POLL_PARTICIPATION_STORAGE_KEY)!)).toEqual(['poll-a']);
    storage.values.set(POLL_PARTICIPATION_STORAGE_KEY, '[1,"poll-a",null]');
    expect(markPollParticipation(storage, 'poll-b')).toBe(true);
    expect(JSON.parse(storage.values.get(POLL_PARTICIPATION_STORAGE_KEY)!)).toEqual(['poll-a', 'poll-b']);
  });

  it('does not fail a persisted submission when storage is absent or blocked', () => {
    expect(markPollParticipation(undefined, 'poll-a')).toBe(false);
    expect(markPollParticipation(createStorage(), '  ')).toBe(false);
    const blocked = {
      getItem: () => { throw new Error('storage blocked'); },
      setItem: () => { throw new Error('storage blocked'); },
    };
    expect(markPollParticipation(blocked, 'poll-a')).toBe(false);
  });
});
