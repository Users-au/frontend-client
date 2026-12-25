import type { ConfidentialClientConfig } from './index';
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
export declare class UserManagementError extends Error {
    readonly status: number;
    readonly errorCode?: string | undefined;
    readonly retryAfter?: string | undefined;
    readonly invitationStatus?: InvitationStatus | undefined;
    constructor(status: number, errorCode?: string | undefined, retryAfter?: string | undefined, invitationStatus?: InvitationStatus | undefined);
}
export declare class UserManagementClient {
    #private;
    constructor(config: ConfidentialClientConfig);
    listUsers(options?: ListUsersOptions): Promise<ManagedUserPage>;
    getUser(id: string): Promise<ManagedUser>;
    updateUser(id: string, changes: ManagedUserChanges): Promise<void>;
    blockUser(id: string): Promise<void>;
    unblockUser(id: string): Promise<void>;
    /** Ends the user's Users.au sessions and revokes their tokens without blocking them. */
    signOutUser(id: string): Promise<void>;
    /** Deletes the user permanently. This cannot be undone. */
    deleteUser(id: string): Promise<void>;
    /** The roles a user of this project can have. */
    listRoles(): Promise<ManagedRole[]>;
    /** Replaces the user's roles with these role keys. An empty list takes all of them away. */
    setUserRoles(id: string, roles: string[]): Promise<void>;
    /** The user's sign-ins and failed sign-in attempts, newest first. */
    listSignIns(id: string, options?: ListSignInsOptions): Promise<SignInPage>;
    inviteUser(input: InviteUserInput): Promise<CreatedInvitation>;
    resendInvitation(id: string): Promise<{
        invitation_status: InvitationStatus;
    }>;
    private grant;
    private issue;
    private request;
    private readJson;
    private send;
}
