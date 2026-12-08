/**
 * Versioned organizer document: one Zod schema is the single authority for the
 * stored shape, the RPC payloads' nested records, and export/import.
 *
 * The Host half hands the global schema straight to `storageDomain`, which calls
 * only `parse()` on load; the browser half parses imported backups with the same
 * schema before sending them. `validateInvariants` carries the rules Zod cannot
 * express (unique ids, parent existence, acyclicity, contiguous sibling order,
 * assignment targets).
 *
 * @module dsh-folder-organizer/shared/schema
 */
import { z } from 'zod';
/** Current document format. A stored or imported document with any other version is refused. */
export declare const DOCUMENT_VERSION = 1;
/** Curated folder glyph ids; the picker renders exactly these. */
export declare const FOLDER_ICON_IDS: readonly ["folder", "folder-open", "briefcase", "home", "code", "book", "flask", "palette", "music", "globe", "terminal", "database", "rocket", "star", "bolt", "archive", "emoji-folder", "emoji-briefcase", "emoji-rocket", "emoji-star", "emoji-bolt", "emoji-book", "emoji-art", "emoji-globe"];
/** Curated muted accent ids; `undefined` means "theme default". */
export declare const ACCENT_COLOR_IDS: readonly ["slate", "blue", "teal", "green", "amber", "orange", "rose", "violet"];
/** Maximum number of top-level and nested workspace folders in one document. */
export declare const MAX_FOLDERS = 2000;
/** Maximum number of session folders per workspace. */
export declare const MAX_SESSION_FOLDERS = 500;
/** Maximum folder name length. */
export declare const MAX_NAME_LENGTH = 80;
/** Maximum auto-file rule length. */
export declare const MAX_RULE_LENGTH = 200;
/** Maximum id length. */
export declare const MAX_ID_LENGTH = 64;
/** Maximum key length for a workspace or session identity. */
export declare const MAX_KEY_LENGTH = 128;
/** One workspace folder. */
export declare const folderSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    order: z.ZodNumber;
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
    autoRule: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
/** One per-workspace session folder; session folders never carry rules. */
export declare const sessionFolderSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    order: z.ZodNumber;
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
/** Display overrides and folder membership for one workspace. */
export declare const workspaceAssignmentSchema: z.ZodObject<{
    folderId: z.ZodNullable<z.ZodString>;
    order: z.ZodNumber;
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
/** Everything one workspace owns in the session layer. */
export declare const workspaceSessionFoldersSchema: z.ZodObject<{
    folders: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        order: z.ZodNumber;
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
    }, z.core.$strip>>;
    assignments: z.ZodRecord<z.ZodString, z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
/** The complete persisted organizer document. */
export declare const organizerDocumentSchema: z.ZodObject<{
    version: z.ZodLiteral<1>;
    revision: z.ZodNumber;
    updatedAt: z.ZodString;
    workspaceFolders: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        order: z.ZodNumber;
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
        autoRule: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    workspaceAssignments: z.ZodRecord<z.ZodString, z.ZodObject<{
        folderId: z.ZodNullable<z.ZodString>;
        order: z.ZodNumber;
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
    }, z.core.$strip>>;
    sessionFolders: z.ZodRecord<z.ZodString, z.ZodObject<{
        folders: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            parentId: z.ZodNullable<z.ZodString>;
            order: z.ZodNumber;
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
        }, z.core.$strip>>;
        assignments: z.ZodRecord<z.ZodString, z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** One workspace folder. */
export type Folder = z.infer<typeof folderSchema>;
/** One per-workspace session folder. */
export type SessionFolder = z.infer<typeof sessionFolderSchema>;
/** Display overrides and membership for one workspace. */
export type WorkspaceAssignment = z.infer<typeof workspaceAssignmentSchema>;
/** The session layer of one workspace. */
export type WorkspaceSessionFolders = z.infer<typeof workspaceSessionFoldersSchema>;
/** The complete organizer document. */
export type OrganizerDocument = z.infer<typeof organizerDocumentSchema>;
/** A curated glyph id. */
export type FolderIconId = (typeof FOLDER_ICON_IDS)[number];
/** A curated accent id. */
export type AccentColorId = (typeof ACCENT_COLOR_IDS)[number];
/**
 * Value served before the first durable write.
 * @returns An empty, valid document.
 */
export declare function emptyDocument(): OrganizerDocument;
/** Outcome of parsing a stored or imported document. */
export type DocumentParseResult = {
    readonly ok: true;
    readonly document: OrganizerDocument;
} | {
    readonly ok: false;
    readonly code: 'bad-request' | 'unsupported-version' | 'invariant';
    readonly message: string;
};
/**
 * Check the rules Zod cannot express.
 *
 * Every check is reported with the offending identity so a caller can point at
 * the exact row instead of guessing.
 * @param document - A schema-valid document.
 * @returns A human-readable violation, or undefined when the document is sound.
 */
export declare function validateInvariants(document: OrganizerDocument): string | undefined;
/**
 * Parse a stored or imported value into a document.
 *
 * Refuses an unknown `version` before touching any other field, so a backup from
 * a newer release fails with a stable code instead of silently losing data.
 * @param value - Untrusted value.
 * @returns The document, or a coded failure.
 */
export declare function parseDocument(value: unknown): DocumentParseResult;
/**
 * Parse a JSON backup produced by the export endpoint.
 * @param raw - JSON text.
 * @returns The document, or a coded failure.
 */
export declare function parseImport(raw: string): DocumentParseResult;
