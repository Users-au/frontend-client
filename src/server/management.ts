import type { ConfidentialClientConfig } from './index';

type Scope = 'users:read' | 'users:write' | 'users:block' | 'users:invite' | 'users:delete' | 'users:roles';

export interface ManagedUser {
    id: string;
    name: string;
    email: string;
    email_verified: boolean;
    blocked_at: string | null;
    created_at: string | null;
    /** Keys of the user's roles. */
    roles: string[];
}

export interface ManagedRole {
    key: string;
    name: string;
    description: string | null;
    permissions: string[];
}

export interface ListUsersOptions {
    search?: string;
    status?: 'active' | 'blocked' | 'verified' | 'unverified';
    /** The key of a role, to list only users who have it. */
    role?: string;
    limit?: number;
    cursor?: string;
}

export interface ManagedUserPage {
    data: ManagedUser[];
    next_cursor: string | null;
}

export interface SignInEvent {
    id: string;
    occurred_at: string | null;
    status: 'success' | 'failed' | 'blocked';
    method: 'password' | 'passwordless' | 'oauth' | 'passkey' | '2fa' | 'impersonation' | string;
    oauth_provider: string | null;
    event: string;
    ip_address: string | null;
    user_agent: string | null;
    city: string | null;
    country: string | null;
    suspicious: boolean;
}

export interface ListSignInsOptions {
    limit?: number;
    cursor?: string;
}

export interface SignInPage {
    data: SignInEvent[];
    next_cursor: string | null;
}

export interface ManagedUserChanges {
    name?: string;
    email?: string;
    profile?: Record<string, unknown>;
}

export interface InviteUserInput {
    name: string;
    email: string;
    password?: string;
    password_confirmation?: string;
}

export type InvitationStatus = 'invitation_sent' | 'invitation_blocked' | 'invitation_throttled' | 'invitation_failed';
export interface CreatedInvitation {
    id: string;
    invitation_status: InvitationStatus;
}

export class UserManagementError extends Error {
    constructor(
        readonly status: number,
        readonly errorCode?: string,
        readonly retryAfter?: string,
        readonly invitationStatus?: InvitationStatus,
    ) {
        super(`Users.au user management request failed (HTTP ${status}).`);
        this.name = 'UserManagementError';
    }
}

const usersPath = '/api/management/v1/users';
const rolesPath = '/api/management/v1/roles';
type Grant = { accessToken: string; validUntil: number };

function object(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function invitationStatus(value: unknown): InvitationStatus | undefined {
    switch (value) {
        case 'invitation_sent':
        case 'invitation_blocked':
        case 'invitation_throttled':
        case 'invitation_failed':
            return value;
    }
}

function userPath(id: string): string {
    if (!/^[0-9]+$/.test(id)) throw new TypeError('A Users.au user ID must be a decimal string.');
    return `${usersPath}/${id}`;
}

export class UserManagementClient {
    #origin: URL;
    #clientId: string;
    #clientSecret: string;
    #grants = new Map<Scope, Promise<Grant>>();

    constructor(config: ConfidentialClientConfig) {
        if (typeof window !== 'undefined') throw new Error('Users.au user management requires a server.');
        try { this.#origin = new URL(config.host); } catch {
            throw new Error('A valid HTTPS Users.au origin is required.');
        }
        if (this.#origin.protocol !== 'https:' || this.#origin.username || this.#origin.password
            || this.#origin.pathname !== '/' || this.#origin.search || this.#origin.hash
            || !config.clientId || !config.clientSecret) {
            throw new Error('An HTTPS Users.au origin and server application credentials are required.');
        }
        this.#clientId = config.clientId;
        this.#clientSecret = config.clientSecret;
    }

    listUsers(options: ListUsersOptions = {}): Promise<ManagedUserPage> {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(options)) {
            if (value !== undefined) query.set(key, String(value));
        }
        return this.request('users:read', 'GET', `${usersPath}?${query}`, 200);
    }

    async getUser(id: string): Promise<ManagedUser> {
        return (await this.request<{ data: ManagedUser }>('users:read', 'GET', userPath(id), 200)).data;
    }

    updateUser(id: string, changes: ManagedUserChanges): Promise<void> {
        return this.request('users:write', 'PATCH', userPath(id), 204, changes);
    }

    blockUser(id: string): Promise<void> {
        return this.request('users:block', 'POST', `${userPath(id)}/block`, 204);
    }

    unblockUser(id: string): Promise<void> {
        return this.request('users:block', 'POST', `${userPath(id)}/unblock`, 204);
    }

    /** Ends the user's Users.au sessions and revokes their tokens without blocking them. */
    signOutUser(id: string): Promise<void> {
        return this.request('users:block', 'DELETE', `${userPath(id)}/sessions`, 204);
    }

    /** Deletes the user permanently. This cannot be undone. */
    deleteUser(id: string): Promise<void> {
        return this.request('users:delete', 'DELETE', userPath(id), 204);
    }

    /** The roles a user of this project can have. */
    async listRoles(): Promise<ManagedRole[]> {
        return (await this.request<{ data: ManagedRole[] }>('users:read', 'GET', rolesPath, 200)).data;
    }

    /** Replaces the user's roles with these role keys. An empty list takes all of them away. */
    setUserRoles(id: string, roles: string[]): Promise<void> {
        return this.request('users:roles', 'PUT', `${userPath(id)}/roles`, 204, { roles });
    }

    /** The user's sign-ins and failed sign-in attempts, newest first. */
    listSignIns(id: string, options: ListSignInsOptions = {}): Promise<SignInPage> {
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries(options)) {
            if (value !== undefined) query.set(key, String(value));
        }
        return this.request('users:read', 'GET', `${userPath(id)}/sign-ins?${query}`, 200);
    }

    inviteUser(input: InviteUserInput): Promise<CreatedInvitation> {
        return this.request('users:invite', 'POST', usersPath, 201, input);
    }

    resendInvitation(id: string): Promise<{ invitation_status: InvitationStatus }> {
        return this.request('users:invite', 'POST', `${userPath(id)}/invitations`, 200);
    }

    private async grant(scope: Scope): Promise<Grant> {
        const cached = this.#grants.get(scope);
        if (cached) {
            const grant = await cached;
            if (grant.validUntil > Date.now()) return grant;
            if (this.#grants.get(scope) !== cached) return this.grant(scope);
        }
        const pending = this.issue(scope);
        this.#grants.set(scope, pending);
        try {
            return await pending;
        } catch (error) {
            if (this.#grants.get(scope) === pending) this.#grants.delete(scope);
            throw error;
        }
    }

    private async issue(scope: Scope): Promise<Grant> {
        const response = await this.send('/oauth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'client_credentials',
                client_id: this.#clientId,
                client_secret: this.#clientSecret,
                scope,
            }),
        });
        const data = object(await this.readJson(response, 200));
        if (typeof data.access_token !== 'string' || !/^[A-Za-z0-9._~+/=-]+$/.test(data.access_token)
            || typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer'
            || typeof data.expires_in !== 'number' || !Number.isSafeInteger(data.expires_in) || data.expires_in <= 0) {
            throw new UserManagementError(502);
        }
        const ttl = Math.min(data.expires_in, 3600);
        return { accessToken: data.access_token, validUntil: Date.now() + (ttl - Math.min(30, ttl / 2)) * 1000 };
    }

    private async request<T>(scope: Scope, method: string, path: string, status: number, data?: unknown): Promise<T> {
        const send = (grant: Grant) => this.send(path, {
            method,
            headers: { Authorization: `Bearer ${grant.accessToken}`, ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
            body: data === undefined ? undefined : JSON.stringify(data),
        });
        const grant = await this.grant(scope);
        try {
            return await this.readJson<T>(await send(grant), status);
        } catch (error) {
            if (!(error instanceof UserManagementError) || error.status !== 401 || error.errorCode !== 'invalid_token') throw error;
            const cached = this.#grants.get(scope);
            if (cached && await cached === grant && this.#grants.get(scope) === cached) this.#grants.delete(scope);
            return this.readJson<T>(await send(await this.grant(scope)), status);
        }
    }

    private async readJson<T>(response: Response, expectedStatus: number): Promise<T> {
        if (response.status === expectedStatus && expectedStatus === 204) return undefined as T;
        let data: unknown;
        try { data = await response.json(); } catch { /* Protocol and HTTP errors are handled below. */ }
        if (response.status === expectedStatus) {
            if (data && typeof data === 'object') return data as T;
            throw new UserManagementError(502);
        }
        const error = object(data);
        throw new UserManagementError(
            response.status,
            typeof error.error === 'string' && /^[a-z_]+$/.test(error.error) ? error.error : undefined,
            response.headers.get('Retry-After') ?? undefined,
            invitationStatus(error.invitation_status),
        );
    }

    private async send(path: string, init: RequestInit): Promise<Response> {
        try {
            return await fetch(new URL(path, this.#origin), {
                ...init,
                headers: { Accept: 'application/json', ...init.headers },
                redirect: 'error',
                credentials: 'omit',
                cache: 'no-store',
                signal: AbortSignal.timeout(15000),
            });
        } catch {
            throw new UserManagementError(503);
        }
    }
}
