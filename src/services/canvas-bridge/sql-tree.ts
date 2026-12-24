/**
 * @fileoverview Reads the parse tree that DuckDB's `json_serialize_sql` makes of a statement.
 * @module services/canvas-bridge/sql-tree
 */

import { z } from '@cyanheads/mcp-ts-core';

/** An object in the tree: a query, a table, an expression, or a part of one. */
export type Node = Readonly<Record<string, unknown>>;

export const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null;

/** Of a call, in lower case. */
export const functionName = ({ function_name }: Node): string | undefined =>
  typeof function_name === 'string' ? function_name.toLowerCase() : undefined;

const callSchema = z.object({ arguments: z.array(z.object({ expression: z.unknown() })) });

/** What a call is given, in order. Empty for a node that is no call. */
export const argumentsOf = (node: Node): unknown[] =>
  callSchema.safeParse(node).data?.arguments.map(({ expression }) => expression) ?? [];

const writtenSchema = z.object({ literal: z.object({ text: z.string() }) });

/** An expression written out as one value. `undefined` for one that has to be worked out. */
export const writtenText = (expression: unknown): string | undefined =>
  writtenSchema.safeParse(expression).data?.literal.text;
