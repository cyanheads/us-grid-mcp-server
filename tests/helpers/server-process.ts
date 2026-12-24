/**
 * @fileoverview Boots the server from source as a client would, and talks to it over stdio or HTTP. It
 * runs in an empty folder with only the settings a test gives it, so no `.env` of the machine is read.
 * @module tests/helpers/server-process
 */

import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { onTestFinished } from 'vitest';

const ENTRY = fileURLToPath(new URL('../../src/index.ts', import.meta.url));

/** The tools a server without settings lists, in this order. */
export const TOOLS = [
  'usgrid_get_conditions',
  'usgrid_get_prices',
  'usgrid_find_price_spikes',
  'usgrid_get_load',
  'usgrid_get_generation',
  'usgrid_find_locations',
  'usgrid_list_reference',
  'usgrid_dataframe_describe',
  'usgrid_dataframe_query',
];

export interface Reply {
  error?: { code: number; message: string };
  id: number;
  result?: Record<string, unknown>;
}

const HELLO = {
  capabilities: {},
  clientInfo: { name: 'smoke-test', version: '1.0.0' },
  protocolVersion: '2025-06-18',
};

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

/** The process, stopped when the test ends, whatever became of it. */
function spawnServer(settings: Record<string, string>): ChildProcessWithoutNullStreams {
  const folder = mkdtempSync(join(tmpdir(), 'us-grid-smoke-'));
  const child = spawn('bun', [ENTRY], {
    cwd: folder,
    env: {
      HOME: folder,
      LOGS_DIR: join(folder, 'logs'),
      PATH: process.env.PATH ?? '',
      ...settings,
    },
    stdio: 'pipe',
  });
  const closed = new Promise((resolve) => {
    child.on('error', resolve);
    child.on('close', resolve);
  });
  onTestFinished(async () => {
    child.kill();
    await closed;
    rmSync(folder, { force: true, recursive: true });
  });
  return child;
}

/** Starts the server and talks to it over stdio. */
export function startServer(settings: Record<string, string> = {}): ServerProcess {
  const child = spawnServer({
    MCP_LOG_LEVEL: 'warning',
    MCP_TRANSPORT_TYPE: 'stdio',
    ...settings,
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
      const result = await server.request('initialize', HELLO);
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

export interface HttpReply {
  /** The message sent back, or the body of a refusal. */
  body: Partial<Reply>;
  /** The session the server opened or answered in. */
  sessionId: string | null;
  status: number;
}

export interface HttpServer {
  /** Ends the session, as a client does when it leaves. */
  endSession(sessionId: string): Promise<number>;
  /** Sends one request, in a session when given one. */
  send(method: string, params?: object, sessionId?: string): Promise<HttpReply>;
  /** Opens the exchange with `initialize`. */
  sendHello(): Promise<HttpReply>;
  /** Asks the process to stop, and gives its exit code. */
  stop(): Promise<number | null>;
}

/** Starts the server on a free loopback port, and settles once it listens. */
export async function startHttpServer(settings: Record<string, string> = {}): Promise<HttpServer> {
  const child = spawnServer({
    MCP_HTTP_PORT: '0',
    MCP_LOG_LEVEL: 'info',
    MCP_TRANSPORT_TYPE: 'http',
    ...settings,
  });
  let output = '';
  const ended = new Promise<number | null>((resolve) => {
    child.on('close', resolve);
  });
  const url = await new Promise<string>((resolve, reject) => {
    const read = (text: string) => {
      output += text;
      const address = /listening at (http:\/\/127\.0\.0\.1:\d+\/mcp)/.exec(output)?.[1];
      if (address) resolve(address);
    };
    child.stdout.setEncoding('utf8').on('data', read);
    child.stderr.setEncoding('utf8').on('data', read);
    child.on('error', reject);
    child.on('close', () => reject(new Error(`The server ended: ${output.slice(-2_000)}`)));
  });

  let count = 0;
  const server: HttpServer = {
    async send(method, params = {}, sessionId) {
      const response = await fetch(url, {
        body: JSON.stringify({ id: ++count, jsonrpc: '2.0', method, params }),
        headers: {
          Accept: 'application/json, text/event-stream',
          'Content-Type': 'application/json',
          'MCP-Protocol-Version': HELLO.protocolVersion,
          ...(sessionId && { 'Mcp-Session-Id': sessionId }),
        },
        method: 'POST',
      });
      const text = await response.text();
      // An answer comes as an event stream with one message, a refusal as plain JSON.
      const message = /^data: (\{.*)$/m.exec(text)?.[1] ?? text;
      return {
        body: JSON.parse(message) as Partial<Reply>,
        sessionId: response.headers.get('mcp-session-id'),
        status: response.status,
      };
    },
    sendHello: () => server.send('initialize', HELLO),
    async endSession(sessionId) {
      const response = await fetch(url, {
        headers: { 'Mcp-Session-Id': sessionId, 'MCP-Protocol-Version': HELLO.protocolVersion },
        method: 'DELETE',
      });
      return response.status;
    },
    stop() {
      child.kill();
      return ended;
    },
  };
  return server;
}
