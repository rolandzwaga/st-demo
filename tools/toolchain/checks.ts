/** Pure checks shared by the installer and the doctor. */

export type FindingStatus = 'ok' | 'fail';

export type Finding = {
  readonly name: string;
  readonly status: FindingStatus;
  readonly detail: string;
};

const minimumNode = [22, 18] as const;

/** Node runs the TypeScript sources directly, which needs type stripping (22.18+). */
export const nodeIsSupported = (version: string): boolean => {
  const [major = 0, minor = 0] = version.split('.').map(Number);
  return major > minimumNode[0] || (major === minimumNode[0] && minor >= minimumNode[1]);
};

/** True when `hatari --version` output names exactly the pinned version. */
export const reportsHatariVersion = (versionOutput: string, version: string): boolean =>
  versionOutput.split('\n').some((line) => line.trim().startsWith(`Hatari v${version} `));

/** True when `rg-asm --version` output names exactly the pinned version. */
export const reportsRgAsmVersion = (versionOutput: string, version: string): boolean =>
  versionOutput.trim() === `rg-asm ${version}`;

export const hasFailure = (findings: readonly Finding[]): boolean =>
  findings.some((finding) => finding.status === 'fail');

export const formatFindings = (findings: readonly Finding[]): string => {
  const width = Math.max(...findings.map((finding) => finding.name.length));
  return findings
    .map(
      (finding) =>
        `${finding.status.padEnd(4)}  ${finding.name.padEnd(width)}  ${finding.detail}`,
    )
    .join('\n');
};
