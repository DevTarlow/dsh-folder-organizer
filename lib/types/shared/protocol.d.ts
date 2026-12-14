/**
 * The wire contract between the Host service and the browser half: one absolute
 * Connection RPC channel, six endpoints, and a Zod request schema per endpoint.
 *
 * Why a generic Connection channel instead of a generated Typert namespace: the
 * Remote artifacts are produced by the DSH monorepo build and mounted by
 * `@deepseek-ai/dsh-api-remotes`, a list an out-of-tree package cannot join. The
 * generic channel is the supported route for a package-owned endpoint set
 * (`HostConnectionRpc.handle`), and it carries the same guarantees: authenticated
 * transport, a validated payload, and one structured result envelope.
 *
 * @module dsh-folder-organizer/shared/protocol
 */
import { z } from 'zod';
import type { OrganizerDocument } from './schema.ts';
import type { OrganizerFailure } from './errors.ts';
/** Absolute Connection RPC channel. One segment: `[A-Za-z0-9._~-]`. */
export declare const ORGANIZER_CHANNEL = "/folder-organizer";
/** Largest accepted backup; a richer layout is a bug, not a use case. */
export declare const MAX_IMPORT_BYTES: number;
/** A create op: a fresh folder under `parentId`, inserted at `index` when given. */
export declare const createFolderOpSchema: z.ZodObject<{
    kind: z.ZodLiteral<"create">;
    name: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    index: z.ZodOptional<z.ZodNumber>;
    icon: z.ZodOptional<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>;
    color: z.ZodOptional<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>;
}, z.core.$strip>;
/** A rename op. */
export declare const renameFolderOpSchema: z.ZodObject<{
    kind: z.ZodLiteral<"rename">;
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>;
/** A delete op; children promote one level and members become unfiled. */
export declare const deleteFolderOpSchema: z.ZodObject<{
    kind: z.ZodLiteral<"delete">;
    id: z.ZodString;
}, z.core.$strip>;
/** A move op; `parentId: null` targets the root. */
export declare const moveFolderOpSchema: z.ZodObject<{
    kind: z.ZodLiteral<"move">;
    id: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    index: z.ZodNumber;
}, z.core.$strip>;
/** A style op; `null` resets that facet to the theme default. */
export declare const setStyleFolderOpSchema: z.ZodObject<{
    kind: z.ZodLiteral<"setStyle">;
    id: z.ZodString;
    icon: z.ZodNullable<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>;
    color: z.ZodNullable<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>;
}, z.core.$strip>;
/** An auto-file rule op; `null` clears the rule. */
export declare const setAutoRuleFolderOpSchema: z.ZodObject<{
    kind: z.ZodLiteral<"setAutoRule">;
    id: z.ZodString;
    rule: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
/** Every workspace-folder mutation. */
export declare const folderOpSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"create">;
    name: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    index: z.ZodOptional<z.ZodNumber>;
    icon: z.ZodOptional<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>;
    color: z.ZodOptional<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"rename">;
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"delete">;
    id: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"move">;
    id: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    index: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"setStyle">;
    id: z.ZodString;
    icon: z.ZodNullable<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>;
    color: z.ZodNullable<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"setAutoRule">;
    id: z.ZodString;
    rule: z.ZodNullable<z.ZodString>;
}, z.core.$strip>], "kind">;
/** Every session-folder mutation, plus session assignment. */
export declare const sessionFolderOpSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"create">;
    name: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    index: z.ZodOptional<z.ZodNumber>;
    icon: z.ZodOptional<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>;
    color: z.ZodOptional<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"rename">;
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"delete">;
    id: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"move">;
    id: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    index: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"setStyle">;
    id: z.ZodString;
    icon: z.ZodNullable<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>;
    color: z.ZodNullable<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"assignSession">;
    sessionId: z.ZodString;
    folderId: z.ZodNullable<z.ZodString>;
}, z.core.$strip>], "kind">;
/** `getState` payload: nothing. */
export declare const getStateRequestSchema: z.ZodUnknown;
/** `mutateFolders` payload. */
export declare const mutateFoldersRequestSchema: z.ZodObject<{
    op: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"create">;
        name: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        index: z.ZodOptional<z.ZodNumber>;
        icon: z.ZodOptional<z.ZodEnum<{
            folder: "folder";
            "folder-open": "folder-open";
            briefcase: "briefcase";
            home: "home";
            code: "code";
            book: "book";
            flask: "flask";
            palette: "palette";
            music: "music";
            globe: "globe";
            terminal: "terminal";
            database: "database";
            rocket: "rocket";
            star: "star";
            bolt: "bolt";
            archive: "archive";
            "emoji-folder": "emoji-folder";
            "emoji-briefcase": "emoji-briefcase";
            "emoji-rocket": "emoji-rocket";
            "emoji-star": "emoji-star";
            "emoji-bolt": "emoji-bolt";
            "emoji-book": "emoji-book";
            "emoji-art": "emoji-art";
            "emoji-globe": "emoji-globe";
        }>>;
        color: z.ZodOptional<z.ZodEnum<{
            slate: "slate";
            blue: "blue";
            teal: "teal";
            green: "green";
            amber: "amber";
            orange: "orange";
            rose: "rose";
            violet: "violet";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"rename">;
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"delete">;
        id: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"move">;
        id: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        index: z.ZodNumber;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"setStyle">;
        id: z.ZodString;
        icon: z.ZodNullable<z.ZodEnum<{
            folder: "folder";
            "folder-open": "folder-open";
            briefcase: "briefcase";
            home: "home";
            code: "code";
            book: "book";
            flask: "flask";
            palette: "palette";
            music: "music";
            globe: "globe";
            terminal: "terminal";
            database: "database";
            rocket: "rocket";
            star: "star";
            bolt: "bolt";
            archive: "archive";
            "emoji-folder": "emoji-folder";
            "emoji-briefcase": "emoji-briefcase";
            "emoji-rocket": "emoji-rocket";
            "emoji-star": "emoji-star";
            "emoji-bolt": "emoji-bolt";
            "emoji-book": "emoji-book";
            "emoji-art": "emoji-art";
            "emoji-globe": "emoji-globe";
        }>>;
        color: z.ZodNullable<z.ZodEnum<{
            slate: "slate";
            blue: "blue";
            teal: "teal";
            green: "green";
            amber: "amber";
            orange: "orange";
            rose: "rose";
            violet: "violet";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"setAutoRule">;
        id: z.ZodString;
        rule: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>], "kind">;
}, z.core.$strip>;
/** `assignWorkspace` payload; the style facets are optional overrides. */
export declare const assignWorkspaceRequestSchema: z.ZodObject<{
    workspaceId: z.ZodString;
    folderId: z.ZodNullable<z.ZodString>;
    index: z.ZodOptional<z.ZodNumber>;
    icon: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        folder: "folder";
        "folder-open": "folder-open";
        briefcase: "briefcase";
        home: "home";
        code: "code";
        book: "book";
        flask: "flask";
        palette: "palette";
        music: "music";
        globe: "globe";
        terminal: "terminal";
        database: "database";
        rocket: "rocket";
        star: "star";
        bolt: "bolt";
        archive: "archive";
        "emoji-folder": "emoji-folder";
        "emoji-briefcase": "emoji-briefcase";
        "emoji-rocket": "emoji-rocket";
        "emoji-star": "emoji-star";
        "emoji-bolt": "emoji-bolt";
        "emoji-book": "emoji-book";
        "emoji-art": "emoji-art";
        "emoji-globe": "emoji-globe";
    }>>>;
    color: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        slate: "slate";
        blue: "blue";
        teal: "teal";
        green: "green";
        amber: "amber";
        orange: "orange";
        rose: "rose";
        violet: "violet";
    }>>>;
}, z.core.$strip>;
/** `mutateSessionFolders` payload. */
export declare const mutateSessionFoldersRequestSchema: z.ZodObject<{
    workspaceId: z.ZodString;
    op: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"create">;
        name: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        index: z.ZodOptional<z.ZodNumber>;
        icon: z.ZodOptional<z.ZodEnum<{
            folder: "folder";
            "folder-open": "folder-open";
            briefcase: "briefcase";
            home: "home";
            code: "code";
            book: "book";
            flask: "flask";
            palette: "palette";
            music: "music";
            globe: "globe";
            terminal: "terminal";
            database: "database";
            rocket: "rocket";
            star: "star";
            bolt: "bolt";
            archive: "archive";
            "emoji-folder": "emoji-folder";
            "emoji-briefcase": "emoji-briefcase";
            "emoji-rocket": "emoji-rocket";
            "emoji-star": "emoji-star";
            "emoji-bolt": "emoji-bolt";
            "emoji-book": "emoji-book";
            "emoji-art": "emoji-art";
            "emoji-globe": "emoji-globe";
        }>>;
        color: z.ZodOptional<z.ZodEnum<{
            slate: "slate";
            blue: "blue";
            teal: "teal";
            green: "green";
            amber: "amber";
            orange: "orange";
            rose: "rose";
            violet: "violet";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"rename">;
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"delete">;
        id: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"move">;
        id: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        index: z.ZodNumber;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"setStyle">;
        id: z.ZodString;
        icon: z.ZodNullable<z.ZodEnum<{
            folder: "folder";
            "folder-open": "folder-open";
            briefcase: "briefcase";
            home: "home";
            code: "code";
            book: "book";
            flask: "flask";
            palette: "palette";
            music: "music";
            globe: "globe";
            terminal: "terminal";
            database: "database";
            rocket: "rocket";
            star: "star";
            bolt: "bolt";
            archive: "archive";
            "emoji-folder": "emoji-folder";
            "emoji-briefcase": "emoji-briefcase";
            "emoji-rocket": "emoji-rocket";
            "emoji-star": "emoji-star";
            "emoji-bolt": "emoji-bolt";
            "emoji-book": "emoji-book";
            "emoji-art": "emoji-art";
            "emoji-globe": "emoji-globe";
        }>>;
        color: z.ZodNullable<z.ZodEnum<{
            slate: "slate";
            blue: "blue";
            teal: "teal";
            green: "green";
            amber: "amber";
            orange: "orange";
            rose: "rose";
            violet: "violet";
        }>>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"assignSession">;
        sessionId: z.ZodString;
        folderId: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>], "kind">;
}, z.core.$strip>;
/** `exportConfig` payload: nothing. */
export declare const exportConfigRequestSchema: z.ZodUnknown;
/** `importConfig` payload. */
export declare const importConfigRequestSchema: z.ZodObject<{
    json: z.ZodString;
}, z.core.$strip>;
/** A workspace-folder mutation. */
export type FolderOp = z.infer<typeof folderOpSchema>;
/** A session-folder mutation. */
export type SessionFolderOp = z.infer<typeof sessionFolderOpSchema>;
/** `assignWorkspace` payload. */
export type AssignWorkspaceRequest = z.infer<typeof assignWorkspaceRequestSchema>;
/** `mutateFolders` payload. */
export type MutateFoldersRequest = z.infer<typeof mutateFoldersRequestSchema>;
/** `mutateSessionFolders` payload. */
export type MutateSessionFoldersRequest = z.infer<typeof mutateSessionFoldersRequestSchema>;
/** `getState` result. */
export interface OrganizerState {
    readonly document: OrganizerDocument;
    /** False when the profile mounts no `storageDomain`; state then lives in memory only. */
    readonly persisted: boolean;
    /** Monotonic write counter, equal to `document.revision`. */
    readonly revision: number;
    /** Host-evaluated auto-filing: workspace id to the folder that claims it. */
    readonly derived: Readonly<Record<string, string | null>>;
    /** Host home directory used to expand a leading `~` in auto-file rules. */
    readonly home: string;
}
/** A mutation result: the authoritative post-write document. */
export interface OrganizerMutation {
    readonly document: OrganizerDocument;
}
/** `exportConfig` result. */
export interface OrganizerExport {
    readonly json: string;
    readonly revision: number;
}
/** `importConfig` result. */
export interface OrganizerImport extends OrganizerMutation {
    /** True when the incoming document had to be re-stamped or re-normalized. */
    readonly migrated: boolean;
}
/** Successful endpoint value. */
export type OrganizerValue = OrganizerState | OrganizerMutation | OrganizerExport | OrganizerImport;
/** One RPC result envelope. */
export type OrganizerResult<T> = {
    readonly ok: true;
    readonly value: T;
} | {
    readonly ok: false;
    readonly error: OrganizerFailure;
};
/** The six endpoint names. */
export declare const ENDPOINTS: {
    readonly getState: "getState";
    readonly mutateFolders: "mutateFolders";
    readonly assignWorkspace: "assignWorkspace";
    readonly mutateSessionFolders: "mutateSessionFolders";
    readonly exportConfig: "exportConfig";
    readonly importConfig: "importConfig";
};
/** One endpoint name. */
export type OrganizerEndpoint = (typeof ENDPOINTS)[keyof typeof ENDPOINTS];
/** Endpoint to request schema, for Host-side dispatch validation. */
export declare const REQUEST_SCHEMAS: Readonly<Record<OrganizerEndpoint, z.ZodType>>;
/**
 * Narrow an untrusted endpoint string to a known endpoint.
 * @param value - Wire endpoint.
 * @returns The endpoint name, or undefined when unknown.
 */
export declare function isEndpoint(value: string): value is OrganizerEndpoint;
