// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserManagementClient } from '../../src/server';

const origin = 'https://identity.example.test';
const base = '/api/management/v1/users';
const credentials = { host: origin, clientId: 'service-app', clientSecret: 'test-secret' };
const token = (access_token = 'token') => Response.json({ access_token, token_type: 'Bearer', expires_in: 3600 });

afterEach(() => vi.unstubAllGlobals());

describe('server user management', () => {
    it('requests the exact scopes, caches them independently, and forwards all management operations', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (request, init) => {
            const path = new URL(String(request)).pathname;
            expect(init?.redirect).toBe('error');
            expect(init?.credentials).toBe('omit');
            if (path === '/oauth/token') {
                const form = init?.body as URLSearchParams;
                expect(form.get('grant_type')).toBe('client_credentials');
                expect(form.get('client_secret')).toBe('test-secret');
                return token(form.get('scope')!.replace(':', '-'));
            }
            const bearer = new Headers(init?.headers).get('authorization');
            expect(bearer).toMatch(/^Bearer users-/);
            if (init?.method === 'GET') {
                expect(bearer).toBe('Bearer users-read');
                if (path === '/api/management/v1/roles') return Response.json({ data: [{ key: 'editor', permissions: [] }] });
                if (path.endsWith('/sign-ins')) return Response.json({ data: [{ id: '9', status: 'failed' }], next_cursor: null });
                return Response.json(path === base ? { data: [], next_cursor: '11' } : { data: { id: '11' } });
            }
            if (path === base) return Response.json({ id: '11', invitation_status: 'invitation_failed' }, { status: 201 });
            if (path.endsWith('/invitations')) return Response.json({ invitation_status: 'invitation_sent' });
            return new Response(null, { status: 204 });
        });
        vi.stubGlobal('fetch', fetch);
        const client = new UserManagementClient(credentials);
        const [page, user] = await Promise.all([client.listUsers({ cursor: '10', limit: 5 }), client.getUser('11')]);
        expect(page.next_cursor).toBe('11');
        expect(user.id).toBe('11');
        await client.updateUser('11', { name: 'New name' });
        await client.blockUser('11');
        await client.unblockUser('11');
        expect(await client.inviteUser({ name: 'Invitee', email: 'test@example.test' })).toEqual({ id: '11', invitation_status: 'invitation_failed' });
        expect(await client.resendInvitation('11')).toEqual({ invitation_status: 'invitation_sent' });
        expect((await client.listSignIns('11', { limit: 20 })).data[0].status).toBe('failed');
        await client.signOutUser('11');
        await client.deleteUser('11');
        expect((await client.listRoles())[0].key).toBe('editor');
        await client.setUserRoles('11', ['editor']);

        const calls = fetch.mock.calls;
        const tokens = calls.filter((call) => String(call[0]).endsWith('/oauth/token'));
        expect(tokens.map(([, init]) => (init?.body as URLSearchParams).get('scope'))).toEqual([
            'users:read', 'users:write', 'users:block', 'users:invite', 'users:delete', 'users:roles',
        ]);
        const deletes = calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => new URL(String(url)).pathname);
        expect(deletes).toEqual([`${base}/11/sessions`, `${base}/11`]);
        expect(calls.map((call) => String(call[0]))).toContain(`${origin}${base}/11/sign-ins?limit=20`);
        expect(calls.map((call) => String(call[0]))).toContain(`${origin}${base}?cursor=10&limit=5`);
        const roles = calls.find(([, init]) => init?.method === 'PUT');
        expect([String(roles?.[0]), roles?.[1]?.body]).toEqual([`${origin}${base}/11/roles`, '{"roles":["editor"]}']);
        expect(calls.find(([, init]) => init?.method === 'PATCH')?.[1]?.body).toBe('{"name":"New name"}');
    });

    it('reacquires on invalid_token once and reports invitation throttling without retrying the write', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>()
            .mockResolvedValueOnce(token('old'))
            .mockResolvedValueOnce(Response.json({ error: 'invalid_token' }, { status: 401 }))
            .mockResolvedValueOnce(token('new'))
            .mockResolvedValueOnce(Response.json({ invitation_status: 'invitation_throttled' }, {
                status: 429, headers: { 'Retry-After': '30' },
            }));
        vi.stubGlobal('fetch', fetch);
        await expect(new UserManagementClient(credentials).resendInvitation('11')).rejects.toMatchObject({
            status: 429, retryAfter: '30', invitationStatus: 'invitation_throttled',
        });
        expect(fetch).toHaveBeenCalledTimes(4);
        expect(new Headers(fetch.mock.calls[3][1]?.headers).get('authorization')).toBe('Bearer new');
    });

    it('rejects unsafe origins and user IDs before sending credentials', () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        expect(() => new UserManagementClient({ ...credentials, host: 'http://identity.example.test' })).toThrow();
        expect(() => new UserManagementClient({ ...credentials, host: origin + '/nested' })).toThrow();
        expect(() => new UserManagementClient(credentials).blockUser('../other')).toThrow();
        vi.stubGlobal('window', {});
        expect(() => new UserManagementClient(credentials)).toThrow('requires a server');
        expect(fetch).not.toHaveBeenCalled();
    });
});
