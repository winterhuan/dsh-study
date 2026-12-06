/** Parent-facing authorization copy, owned by the Student plugin. */
export declare const NS: "studentOpenmaicSettings";
export declare const zh: {
    nav: string;
    jevTitle: string;
    jevBaseUrl: string;
    jevApiKey: string;
    jevSave: string;
    jevBaseUrlHint: string;
    jevApiKeyHint: string;
    jevUrlInvalid: string;
    jevSaveFailed: string;
    writeOnly: string;
    reset: string;
    title: string;
    description: string;
    accessCode: string;
    account: string;
    password: string;
    accessCodeHint: string;
    accountHint: string;
    passwordHint: string;
    storageHint: string;
    configured: string;
    unconfigured: string;
    save: string;
    saving: string;
    saved: string;
    saveFailed: string;
    loadFailed: string;
    readOnly: string;
    retry: string;
    loading: string;
};
export declare const en: Record<keyof typeof zh, string>;
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        studentOpenmaicSettings: keyof typeof zh;
    }
}
//# sourceMappingURL=openmaic-settings-copy.d.ts.map