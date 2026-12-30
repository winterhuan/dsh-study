/** Contained workspace files for saved course source material and submitted page images. */
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, linkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
function segments(path) {
    const parts = path.split('/');
    if (!parts.length || parts.some(part => !part || part === '.' || part === '..' || part.includes('\\') || part.includes(':') || part.includes('\0')))
        throw new Error('Invalid material path.');
    return parts;
}
/** Write one protected material file without following symbolic links or replacing unrelated content. */
export function writeMaterialFile(workspace, path, bytes) {
    const parts = segments(path), root = realpathSync(workspace);
    let directory = root;
    for (const part of parts.slice(0, -1)) {
        directory = join(directory, part);
        try {
            mkdirSync(directory);
        }
        catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
                throw error;
        }
        const stat = lstatSync(directory);
        if (!stat.isDirectory() || stat.isSymbolicLink())
            throw new Error('Material directory must be inside the current workspace.');
    }
    const target = join(directory, parts.at(-1));
    let prior;
    try {
        prior = lstatSync(target);
    }
    catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT'))
            throw error;
    }
    if (prior) {
        if (prior.isSymbolicLink() || !prior.isFile())
            throw new Error('Material path must be a regular file.');
        if (prior.size === bytes.length && readFileSync(target).equals(bytes))
            return;
        throw new Error('Course material already exists with different contents.');
    }
    const temporary = join(directory, randomUUID() + '.tmp');
    writeFileSync(temporary, bytes, { flag: 'wx', mode: 0o600 });
    try {
        linkSync(temporary, target);
    }
    finally {
        unlinkSync(temporary);
    }
}
//# sourceMappingURL=course-files.js.map