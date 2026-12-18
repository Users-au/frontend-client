import type { ConfidentialClientConfig } from './index';
export interface ManagedUser {
    id: string;
    name: string;
    email: string;
    email_verified: boolean;
    blocked_at: string | null;
    created_at: string | null;
}
export interface ListUsersOptions {
    search?: string;
    status?: 'active' | 'blocked' | 'verified' | 'unverified';
    limit?: number;
    cursor?: string;
}
export interface ManagedUserPage {
    data: ManagedUser[];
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
