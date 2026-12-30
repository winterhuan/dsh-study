/** Retrieval hints are not evidence that a book actually teaches the skill. */
export interface SkillHint {
    name: string;
    matches: RegExp;
    fallback?: RegExp;
    extension?: boolean;
}
/** Check exercise lines separately so a later task cannot hide an earlier skill. */
export declare function pageSkills(subject: string, text: string): SkillHint[];
export declare function skillHint(subject: string, stem: string, reference?: string): SkillHint | undefined;
//# sourceMappingURL=skills.d.ts.map