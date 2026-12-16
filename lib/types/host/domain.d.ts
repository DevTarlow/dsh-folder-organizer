/**
 * The `folder_organizer` domain: where the single organizer document lives.
 *
 * One global slot holds the whole document, so a layout change is one durable
 * write and can never be observed half-applied. `storageDomain` calls only
 * `parse()` on this schema at open, which a Zod schema satisfies directly.
 *
 * @module dsh-folder-organizer/host/domain
 */
import type { OrganizerDocument } from '../shared/schema.ts';
/** Domain name; also the storage unit name and file stem. */
export declare const DOMAIN_NAME = "folder_organizer";
/**
 * Declaration handed to `ctx.storageDomain.open`.
 *
 * `defineDomain` is intentionally not used: it is an identity helper plus
 * load-time validation, and this module already validates its own name against
 * the same rule. Keeping the literal means the Host bundle needs no runtime
 * import from the storage packages.
 */
export declare const folderOrganizerDomain: {
    readonly name: "folder_organizer";
    readonly version: 1;
    readonly global: {
        readonly schema: import("zod").ZodObject<{
            version: import("zod").ZodLiteral<1>;
            revision: import("zod").ZodNumber;
            updatedAt: import("zod").ZodString;
            workspaceFolders: import("zod").ZodArray<import("zod").ZodObject<{
                id: import("zod").ZodString;
                name: import("zod").ZodString;
                parentId: import("zod").ZodNullable<import("zod").ZodString>;
                order: import("zod").ZodNumber;
                icon: import("zod").ZodOptional<import("zod").ZodEnum<{
                    archive: "archive";
                    bolt: "bolt";
                    book: "book";
                    briefcase: "briefcase";
                    code: "code";
                    database: "database";
                    "emoji-art": "emoji-art";
                    "emoji-bolt": "emoji-bolt";
                    "emoji-book": "emoji-book";
                    "emoji-briefcase": "emoji-briefcase";
                    "emoji-folder": "emoji-folder";
                    "emoji-globe": "emoji-globe";
                    "emoji-rocket": "emoji-rocket";
                    "emoji-star": "emoji-star";
                    flask: "flask";
                    folder: "folder";
                    "folder-open": "folder-open";
                    globe: "globe";
                    home: "home";
                    music: "music";
                    palette: "palette";
                    rocket: "rocket";
                    star: "star";
                    terminal: "terminal";
                }>>;
                color: import("zod").ZodOptional<import("zod").ZodEnum<{
                    amber: "amber";
                    blue: "blue";
                    green: "green";
                    orange: "orange";
                    rose: "rose";
                    slate: "slate";
                    teal: "teal";
                    violet: "violet";
                }>>;
                autoRule: import("zod").ZodOptional<import("zod").ZodString>;
            }, import("zod/v4/core").$strip>>;
            workspaceAssignments: import("zod").ZodRecord<import("zod").ZodString, import("zod").ZodObject<{
                folderId: import("zod").ZodNullable<import("zod").ZodString>;
                order: import("zod").ZodNumber;
                icon: import("zod").ZodOptional<import("zod").ZodEnum<{
                    archive: "archive";
                    bolt: "bolt";
                    book: "book";
                    briefcase: "briefcase";
                    code: "code";
                    database: "database";
                    "emoji-art": "emoji-art";
                    "emoji-bolt": "emoji-bolt";
                    "emoji-book": "emoji-book";
                    "emoji-briefcase": "emoji-briefcase";
                    "emoji-folder": "emoji-folder";
                    "emoji-globe": "emoji-globe";
                    "emoji-rocket": "emoji-rocket";
                    "emoji-star": "emoji-star";
                    flask: "flask";
                    folder: "folder";
                    "folder-open": "folder-open";
                    globe: "globe";
                    home: "home";
                    music: "music";
                    palette: "palette";
                    rocket: "rocket";
                    star: "star";
                    terminal: "terminal";
                }>>;
                color: import("zod").ZodOptional<import("zod").ZodEnum<{
                    amber: "amber";
                    blue: "blue";
                    green: "green";
                    orange: "orange";
                    rose: "rose";
                    slate: "slate";
                    teal: "teal";
                    violet: "violet";
                }>>;
            }, import("zod/v4/core").$strip>>;
            sessionFolders: import("zod").ZodRecord<import("zod").ZodString, import("zod").ZodObject<{
                folders: import("zod").ZodArray<import("zod").ZodObject<{
                    id: import("zod").ZodString;
                    name: import("zod").ZodString;
                    parentId: import("zod").ZodNullable<import("zod").ZodString>;
                    order: import("zod").ZodNumber;
                    icon: import("zod").ZodOptional<import("zod").ZodEnum<{
                        archive: "archive";
                        bolt: "bolt";
                        book: "book";
                        briefcase: "briefcase";
                        code: "code";
                        database: "database";
                        "emoji-art": "emoji-art";
                        "emoji-bolt": "emoji-bolt";
                        "emoji-book": "emoji-book";
                        "emoji-briefcase": "emoji-briefcase";
                        "emoji-folder": "emoji-folder";
                        "emoji-globe": "emoji-globe";
                        "emoji-rocket": "emoji-rocket";
                        "emoji-star": "emoji-star";
                        flask: "flask";
                        folder: "folder";
                        "folder-open": "folder-open";
                        globe: "globe";
                        home: "home";
                        music: "music";
                        palette: "palette";
                        rocket: "rocket";
                        star: "star";
                        terminal: "terminal";
                    }>>;
                    color: import("zod").ZodOptional<import("zod").ZodEnum<{
                        amber: "amber";
                        blue: "blue";
                        green: "green";
                        orange: "orange";
                        rose: "rose";
                        slate: "slate";
                        teal: "teal";
                        violet: "violet";
                    }>>;
                }, import("zod/v4/core").$strip>>;
                assignments: import("zod").ZodRecord<import("zod").ZodString, import("zod").ZodNullable<import("zod").ZodString>>;
            }, import("zod/v4/core").$strip>>;
        }, import("zod/v4/core").$strip>;
        readonly initial: {
            version: 1;
            revision: number;
            updatedAt: string;
            workspaceFolders: {
                id: string;
                name: string;
                parentId: string | null;
                order: number;
                icon?: "archive" | "bolt" | "book" | "briefcase" | "code" | "database" | "emoji-art" | "emoji-bolt" | "emoji-book" | "emoji-briefcase" | "emoji-folder" | "emoji-globe" | "emoji-rocket" | "emoji-star" | "flask" | "folder" | "folder-open" | "globe" | "home" | "music" | "palette" | "rocket" | "star" | "terminal" | undefined;
                color?: "amber" | "blue" | "green" | "orange" | "rose" | "slate" | "teal" | "violet" | undefined;
                autoRule?: string | undefined;
            }[];
            workspaceAssignments: Record<string, {
                folderId: string | null;
                order: number;
                icon?: "archive" | "bolt" | "book" | "briefcase" | "code" | "database" | "emoji-art" | "emoji-bolt" | "emoji-book" | "emoji-briefcase" | "emoji-folder" | "emoji-globe" | "emoji-rocket" | "emoji-star" | "flask" | "folder" | "folder-open" | "globe" | "home" | "music" | "palette" | "rocket" | "star" | "terminal" | undefined;
                color?: "amber" | "blue" | "green" | "orange" | "rose" | "slate" | "teal" | "violet" | undefined;
            }>;
            sessionFolders: Record<string, {
                folders: {
                    id: string;
                    name: string;
                    parentId: string | null;
                    order: number;
                    icon?: "archive" | "bolt" | "book" | "briefcase" | "code" | "database" | "emoji-art" | "emoji-bolt" | "emoji-book" | "emoji-briefcase" | "emoji-folder" | "emoji-globe" | "emoji-rocket" | "emoji-star" | "flask" | "folder" | "folder-open" | "globe" | "home" | "music" | "palette" | "rocket" | "star" | "terminal" | undefined;
                    color?: "amber" | "blue" | "green" | "orange" | "rose" | "slate" | "teal" | "violet" | undefined;
                }[];
                assignments: Record<string, string | null>;
            }>;
        };
    };
    readonly tables: {};
};
/** Durable-or-in-memory document storage the service writes through. */
export interface DomainStore {
    /** False when the domain could not be opened and state lives in memory only. */
    readonly persisted: boolean;
    /** Why the domain is unavailable, when it is. */
    readonly problem?: string;
    /** Synchronous read of the authoritative value. */
    read(): OrganizerDocument;
    /** Durable write (or an in-memory swap). */
    write(document: OrganizerDocument): Promise<void>;
    /** Release the domain handle. */
    close(): Promise<void>;
}
/** An in-memory store used before the domain opens and when it cannot. */
export declare class MemoryStore implements DomainStore {
    readonly persisted = false;
    readonly problem: string | undefined;
    private document;
    private closed;
    /**
     * @param initial - Value to serve before the first write.
     * @param problem - Why this store is in use.
     */
    constructor(initial?: OrganizerDocument, problem?: string);
    /** Current document. */
    read(): OrganizerDocument;
    /**
     * Replace the in-memory document.
     * @param document - Next value.
     */
    write(document: OrganizerDocument): Promise<void>;
    /** Mark the store closed; later writes reject. */
    close(): Promise<void>;
}
/** Structural shape of one open domain, avoiding a runtime import. */
export interface OpenDomain {
    readonly global: {
        get(): unknown;
        set(value: unknown): Promise<void>;
    };
    close(): Promise<void>;
}
/**
 * Wrap an open domain as a {@link DomainStore}.
 * @param domain - The opened handle.
 * @returns A store reading and writing the domain global.
 */
export declare function storeFromDomain(domain: OpenDomain): DomainStore;
