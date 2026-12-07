/** Workspace textbook library with durable remote saves and retained local proofreading drafts. */
import { type ReactNode } from 'react';
import type { TextbookCommand, TextbookReply, TextbookDevice } from '../types.ts';
import type { Translate } from './locales.ts';
/** Session-bound callbacks; the view never receives management credentials or filesystem paths to mutate. */
export interface TextbookActions {
    openSession(id: string): Promise<void>;
    command(input: TextbookCommand): Promise<TextbookReply>;
    devices(revoke?: string): Promise<TextbookDevice[]>;
    upload(input: {
        bookId: string;
        pageId: string;
        position: number;
        printedPage: string;
        requestId?: string;
        data: string;
    }): Promise<TextbookReply>;
    image(bookId: string, pageId: string, kind: 'original' | 'asset', index: number, candidate: boolean, revision: number): Promise<{
        data: string;
        mediaType: string;
    }>;
}
/** Import pages, proofread text and manage paired devices. */
export declare function TextbookLibrary({ api, t, scope, pairing, hiddenBookIds }: {
    api: TextbookActions;
    t: Translate;
    scope: string;
    pairing?: ReactNode;
    hiddenBookIds?: readonly string[] | undefined;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=textbooks-view.d.ts.map