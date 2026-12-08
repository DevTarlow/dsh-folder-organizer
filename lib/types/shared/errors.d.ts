/**
 * Stable error vocabulary shared by the Host service, the RPC channel and the
 * browser half. Codes are wire values: never renumber or rename one without a
 * document version bump.
 *
 * @module dsh-folder-organizer/shared/errors
 */
/** Every failure the organizer can report. */
export type OrganizerErrorCode = 'folder-organizer/bad-request' | 'folder-organizer/forbidden' | 'folder-organizer/not-found' | 'folder-organizer/invariant' | 'folder-organizer/unsupported-version' | 'folder-organizer/persistence' | 'folder-organizer/unavailable';
/** One failure as it crosses the wire. */
export interface OrganizerFailure {
    readonly code: OrganizerErrorCode;
    readonly message: string;
    readonly details: Record<string, unknown>;
}
/** A failure with a stable code, thrown by the Host and rendered by the Client. */
export declare class OrganizerError extends Error {
    /** Stable wire code. */
    readonly code: OrganizerErrorCode;
    /** Structured context; never carries credentials. */
    readonly details: Record<string, unknown>;
    /**
     * @param code - Stable wire code.
     * @param message - Human-readable, untranslated.
     * @param details - Structured context.
     */
    constructor(code: OrganizerErrorCode, message: string, details?: Record<string, unknown>);
    /** Project this failure onto the wire shape. */
    toFailure(): OrganizerFailure;
}
/**
 * Normalize any thrown value into a wire failure, defaulting to persistence.
 * @param error - Thrown value.
 * @returns A wire failure with a stable code.
 */
export declare function toFailure(error: unknown): OrganizerFailure;
