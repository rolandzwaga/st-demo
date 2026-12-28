import { spawn } from 'node:child_process';

export type ExecOptions = {
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  /** Kill the child after this long and report `timedOut`. */
  readonly timeoutMs?: number;
};

export type ExecResult = {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  /** stdout and stderr, in the order they arrived. */
  readonly output: string;
  readonly timedOut: boolean;
};

/** Run a program to completion. Rejects only when it cannot be started. */
export const exec = (
  command: string,
  args: readonly string[],
  options: ExecOptions = {},
): Promise<ExecResult> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const chunks: Buffer[] = [];
    const state = { timedOut: false };
    const collect = (chunk: Buffer): void => {
      chunks.push(chunk);
    };
    const timer =
      options.timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
            state.timedOut = true;
            child.kill('SIGKILL');
          }, options.timeoutMs);

    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({
        code,
        signal,
        output: Buffer.concat(chunks).toString('utf8'),
        timedOut: state.timedOut,
      });
    });
  });

export const succeeded = (result: ExecResult): boolean => result.code === 0 && !result.timedOut;

const lastLines = (text: string, count: number): string =>
  text.trimEnd().split('\n').slice(-count).join('\n');

/** Run a program and fail loudly, with the end of its output, unless it exits 0. */
export const execOrThrow = async (
  command: string,
  args: readonly string[],
  options: ExecOptions = {},
): Promise<ExecResult> => {
  const result = await exec(command, args, options);
  if (succeeded(result)) return result;
  const how = result.timedOut
    ? 'timed out'
    : result.signal !== null
      ? `was killed by ${result.signal}`
      : `exited with ${result.code}`;
  throw new Error(`${command} ${args.join(' ')} ${how}\n${lastLines(result.output, 20)}`);
};
