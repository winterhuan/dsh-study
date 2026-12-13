/** Check whether confirmed Chinese textbook Markdown contains explicit inline pinyin annotations. */
export declare function hasConfirmedChinesePinyin(markdown: string): boolean;
/** Remove confirmed inline pinyin annotations for pinyin-free reading practice without altering other text. */
export declare function stripConfirmedChinesePinyin(markdown: string): string;
/** Render confirmed Chinese lines with deterministic `<ruby>` pinyin above characters while preserving headings and textbook images. */
export declare function ChineseRubyText({ text, showPinyin, resolveImage }: {
    text: string;
    showPinyin: boolean;
    resolveImage?: (path: string) => string | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=chinese-ruby.d.ts.map