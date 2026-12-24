/** Shared helpers and form submission hook for Study plugin configuration sections. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from './openmaic-settings-copy.ts';
/** Mutation operation accepted by DSH's plugin ConfigPageForm. */
export type ConfigMutationOp = Parameters<ConfigPageForm['mutate']>[0][number];
/** Safely read a nested object property from untrusted configuration state. */
export declare function readRecord(source: unknown, key: string): Record<string, unknown> | undefined;
/** Safely read a string property from untrusted configuration state. */
export declare function readString(source: unknown, key: string, fallback?: string): string;
/** Validate an HTTP(S) base URL without query, fragment, or embedded credentials. */
export declare function isValidHttpUrl(value: string): boolean;
/** Guard an async settings commit against concurrent submits and report outcome toasts. */
export declare function useSettingsSubmit(notify: (saved: boolean) => void): {
    saving: boolean;
    failed: boolean;
    setFailed: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    run: (work: () => Promise<boolean>) => Promise<void>;
};
/** Unify readiness, dirty/invalid gating, CAS mutation, and localized labels for ConfigPageForm sections. */
export declare function useConfigSettingsForm(options: {
    form: ConfigPageForm | undefined;
    dirty: boolean;
    invalid: boolean;
    notify: (saved: boolean) => void;
    t: PropsLocale<typeof NS>['t'];
    saveKey: 'jevSave' | 'ttsSave' | 'fastModelSave';
    saveFailedKey: 'jevSaveFailed' | 'ttsSaveFailed' | 'fastModelSaveFailed';
    buildOps: () => ConfigMutationOp[];
    onSaved: () => void;
    onDiscard: () => void;
}): {
    available: boolean;
    writable: boolean;
    saving: boolean;
    failed: boolean;
    setFailed: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    disabled: boolean;
    valueFieldBase: {
        overriddenLabel: string;
        resetLabel: string;
        disabled: boolean;
    };
    formProps: {
        labels: {
            unavailable: string;
            readOnly: string;
            saveFailed: string;
            save: string;
            saving: string;
        };
        state: {
            available: boolean;
            writable: boolean;
            dirty: boolean;
            invalid: boolean;
            saving: boolean;
            failed: boolean;
        };
        onSave: () => void;
        onDiscard: () => void;
    };
};
//# sourceMappingURL=use-config-settings.d.ts.map