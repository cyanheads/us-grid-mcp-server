/**
 * @fileoverview The errors of the framework's SQL gate in this server's words, about the statement
 * as the caller sent it.
 * @module services/canvas-bridge/sql-errors
 */

import { McpError, notFound, validationError } from '@cyanheads/mcp-ts-core/errors';

export const reasonOf = (error: unknown): unknown =>
  error instanceof McpError ? error.data?.reason : undefined;

/** The words that start a statement in DuckDB. */
const STATEMENT_WORDS: ReadonlySet<string> = new Set(
  'ALTER ANALYZE ATTACH BEGIN CALL CHECKPOINT COMMENT COMMIT COPY CREATE DEALLOCATE DELETE DESC DESCRIBE DETACH DROP END EXECUTE EXPLAIN EXPORT FORCE FROM IMPORT INSERT INSTALL LOAD MERGE PIVOT PIVOT_WIDER PRAGMA PREPARE REINDEX RESET ROLLBACK SELECT SET SHOW START SUMMARIZE TABLE TRUNCATE UNPIVOT UPDATE USE VACUUM VALUES WITH'.split(
    ' ',
  ),
);
/** The ones that start a read. */
const READ_WORDS: ReadonlySet<string> = new Set(['FROM', 'SELECT', 'TABLE', 'VALUES', 'WITH']);

const COMMENT = /--.*|\/\*[\s\S]*?\*\//g;
/** A parameter, and every stretch that could hold a mark that is none: a text, a name, a comment. */
const TEXT_OR_PARAMETER = new RegExp(
  `'(?:[^']|'')*'|"(?:[^"]|"")*"|${COMMENT.source}|\\?|\\$\\w+`,
  'g',
);

/**
 * The gate says "not a SELECT" of all it can't parse. This says what is wrong where that isn't it.
 * `undefined` for a statement of another kind.
 */
function notSelectError(sql: string, options: ErrorOptions): McpError | undefined {
  const tokens = Array.from(sql.matchAll(TEXT_OR_PARAMETER), ([token]) => token);
  const code = sql.replace(COMMENT, ' ').trim();
  const invalid = (message: string, reason: string, hint: string, literals: string[] = []) =>
    validationError(message, { reason, recovery: { hint } }, { ...options, literals });
  if (/^[;\s]*$/.test(code)) {
    return invalid(
      'The SQL has no statement in it.',
      'sql_parse_error',
      'Send one SELECT over a stored table.',
    );
  }
  const word = /^\(*\s*([^\s(;]+)/.exec(code)?.[1] ?? '';
  if (!STATEMENT_WORDS.has(word.toUpperCase())) {
    return invalid(
      `The SQL could not be parsed: no statement starts with "${word}".`,
      'sql_parse_error',
      'Start with SELECT, WITH, or FROM.',
      [word],
    );
  }
  const hasParameter = tokens.some((token) => token === '?' || token.startsWith('$'));
  return READ_WORDS.has(word.toUpperCase()) && hasParameter
    ? invalid(
        'The SELECT has a parameter, such as ? or $1, and this tool takes no values for one.',
        'invalid_sql',
        'Write the value itself into the SQL.',
      )
    : undefined;
}

/** How the framework's hints name a describe tool, since it can't know what a server calls it. */
const GENERIC_DESCRIBE_TOOL = "this server's dataframe-describe tool";

/** DuckDB quotes the line at fault. The word that asks for the columns isn't the caller's. */
const QUOTED_DESCRIBE = /^(LINE 1: )DESCRIBE /m;
/** Below that line, DuckDB points at the fault. It lines up only in a fixed-width font. */
const CARETS = /\n *\^+ *(?=\n|$)/g;

/** Without the quoted line, for a statement that the caller didn't write. */
export function withoutQuotedLine(error: unknown): unknown {
  if (!(error instanceof McpError)) return error;
  const [message = ''] = error.message.split('\n\nLINE ');
  const { binderMessage: _, ...data } = error.data ?? {};
  return new McpError(error.code, message, data, {
    cause: error,
    ...(error.literals && { literals: error.literals }),
  });
}

/** The gate's error in this server's words. A missing table takes the hint in the tool's contract. */
export function toCallerError(error: unknown, sql: string): unknown {
  if (!(error instanceof McpError)) return error;
  const { binderMessage, recovery, ...data } = error.data ?? {};
  const options = { cause: error, ...(error.literals && { literals: error.literals }) };
  if (data.reason === 'non_select_statement') {
    const clearer = notSelectError(sql, options);
    if (clearer) return clearer;
  }
  if (data.reason === 'missing_table') {
    return notFound(`No table named "${data.tableName}" is stored.`, data, options);
  }
  const hint = (recovery as { hint?: unknown } | undefined)?.hint;
  if (typeof hint !== 'string') return error;
  // Keep the caller's line without restoring DuckDB's list of function signatures.
  const line = typeof binderMessage === 'string' ? binderMessage.lastIndexOf('\n\nLINE ') : -1;
  const message =
    typeof binderMessage === 'string' && line >= 0 && !error.message.includes('\n\nLINE ')
      ? error.message + binderMessage.slice(line)
      : error.message;
  return new McpError(
    error.code,
    message.replace(QUOTED_DESCRIBE, '$1').replace(CARETS, ''),
    {
      ...data,
      // Default hints are marked by identity. Preserve that mark for the tool's errors[].
      recovery: hint.includes(GENERIC_DESCRIBE_TOOL)
        ? { hint: hint.replaceAll(GENERIC_DESCRIBE_TOOL, 'usgrid_dataframe_describe') }
        : recovery,
    },
    options,
  );
}
