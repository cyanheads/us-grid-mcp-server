/**
 * @fileoverview Boots the server from source as a client would, and talks to it over stdio. It runs
 * in an empty folder with only the settings a test gives it, so no `.env` of the machine is read.
 * @module tests/helpers/server-process
 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { onTestFinished } from 'vitest';

const ENTRY = fileURLToPath(new URL('../../src/index.ts', import.meta.url));

export interface Reply {
  error?: { code: number; message: string };
  id: number;
  result?: Record<string, unknown>;
}

export interface Ended {
  code: number | null;
  stderr: string;
  /** Lines on stdout that aren't messages. A client would fail on any. */
  strayLines: string[];
}

export interface ServerProcess {
  /** A tool's result. */
  callTool(name: string, input?: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Closes stdin, as a client does when it leaves, and waits for the end. */
  close(): Promise<Ended>;
  /** Settles when the process ends by itself. */
  readonly ended: Promise<Ended>;
  /** Says hello, and gives what the server says of itself. */
  initialize(): Promise<Record<string, unknown>>;
  /** Rejects when the server ends without an answer. */
  request(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

/** Starts the server. It is stopped when the test ends, whatever became of it. */
export function startServer(settings: Record<string, string> = {}): ServerProcess {
  const folder = mkdtempSync(join(tmpdir(), 'us-grid-smoke-'));
  const child = spawn('bun', [ENTRY], {
    cwd: folder,
    env: {
      HOME: folder,
      LOGS_DIR: join(folder, 'logs'),
      MCP_LOG_LEVEL: 'warning',
      MCP_TRANSPORT_TYPE: 'stdio',
      PATH: process.env.PATH ?? '',
      ...settings,
    },
    stdio: 'pipe',
  });
  const waiting = new Map<number, (reply: Reply) => void>();
  const strayLines: string[] = [];
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (text: string) => {
    stderr += text;
  });
  createInterface({ input: child.stdout }).on('line', (line) => {
    let message: Partial<Reply>;
    try {
      message = JSON.parse(line) as Partial<Reply>;
    } catch {
      strayLines.push(line);
      return;
    }
    if (message.id !== undefined) waiting.get(message.id)?.(message as Reply);
  });
  const ended = new Promise<Ended>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stderr, strayLines }));
  });
  onTestFinished(async () => {
    child.kill();
    await ended;
    rmSync(folder, { force: true, recursive: true });
  });

  let count = 0;
  const send = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
  const server: ServerProcess = {
    ended,
    async request(method, params = {}) {
      const id = ++count;
      const reply = new Promise<Reply>((resolve) => {
        waiting.set(id, resolve);
      });
      send({ id, jsonrpc: '2.0', method, params });
      const found = await Promise.race([reply, ended]);
      if ('stderr' in found) throw new Error(`The server ended: ${found.stderr.slice(-2_000)}`);
      if (!found.result) throw new Error(`${method}: ${found.error?.message}`);
      return found.result;
    },
    async initialize() {
      const result = await server.request('initialize', {
        capabilities: {},
        clientInfo: { name: 'smoke-test', version: '1.0.0' },
        protocolVersion: '2025-06-18',
      });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      return result;
    },
    callTool: (name, input = {}) => server.request('tools/call', { arguments: input, name }),
    close() {
      child.stdin.end();
      return ended;
    },
  };
  return server;
}
