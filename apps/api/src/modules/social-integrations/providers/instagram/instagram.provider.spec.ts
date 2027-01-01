import { ConfigService } from '@nestjs/config';
import { EnvConfig } from '../../../../config/env';
import { InstagramProvider } from './instagram.provider';

const MAX_REDIRECT_MESSAGE_LENGTH = 180;
const ALL_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'instagram_basic',
  'instagram_content_publish',
];

describe('InstagramProvider.listAvailableAccounts', () => {
  const config = { get: jest.fn(() => 'v21.0') } as unknown as ConfigService<EnvConfig, true>;
  const provider = new InstagramProvider(config);
  let fetchSpy: jest.SpyInstance;

  function mockMeta(pages: unknown[], granted: string[] | null = ALL_SCOPES) {
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      if (String(input).includes('/me/accounts')) {
        return new Response(JSON.stringify({ data: pages }));
      }
      if (granted === null) {
        return new Response(JSON.stringify({ error: { code: 1, message: 'boom' } }), {
          status: 500,
        });
      }
      const data = ALL_SCOPES.map((permission) => ({
        permission,
        status: granted.includes(permission) ? 'granted' : 'declined',
      }));
      return new Response(JSON.stringify({ data }));
    });
  }

  async function getError(): Promise<{ message: string; options: { code: string } }> {
    return provider.listAvailableAccounts('token').then(
      () => {
        throw new Error('Expected listAvailableAccounts to reject');
      },
      (err) => err,
    );
  }

  afterEach(() => fetchSpy.mockRestore());

  it('returns the Instagram accounts linked to the authorized pages', async () => {
    mockMeta([
      { id: 'page-1', name: 'Sem Instagram' },
      {
        id: 'page-2',
        name: 'Café Aurora',
        access_token: 'page-token',
        instagram_business_account: { id: 'ig-1', username: 'cafeaurora' },
      },
    ]);

    const accounts = await provider.listAvailableAccounts('token');

    expect(accounts).toHaveLength(1);
    expect(accounts[0]).toMatchObject({ externalAccountId: 'ig-1', accessToken: 'page-token' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no page was authorized', [], ALL_SCOPES, 'INSTAGRAM_NO_PAGES'],
    [
      'the page has no Instagram',
      [{ id: 'page-1', name: 'Página' }],
      ALL_SCOPES,
      'INSTAGRAM_NOT_LINKED_TO_PAGE',
    ],
    ['a permission was declined', [], ['pages_show_list'], 'INSTAGRAM_PERMISSIONS_MISSING'],
    ['permissions cannot be read', [], null, 'INSTAGRAM_NO_PAGES'],
  ])('explains the failure when %s', async (_case, pages, granted, code) => {
    mockMeta(pages, granted);

    const error = await getError();

    expect(error.options.code).toBe(code);
    expect(error.message).toContain('Editar configurações');
    expect(error.message.length).toBeLessThanOrEqual(MAX_REDIRECT_MESSAGE_LENGTH);
  });
});
