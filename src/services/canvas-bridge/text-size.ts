/**
 * @fileoverview Estimates, from its parse tree alone, how long a text a statement may build in one
 * row. Sizes are carried from tables through CTEs, subqueries, aliases, and lambdas to the calls
 * that lengthen a text.
 * @module services/canvas-bridge/text-size
 */

import { argumentsOf, functionName, isNode, type Node, writtenText } from './sql-tree.js';

/* Sizes are in characters. */

/** A value in a column of a stored table. The longest place name has fewer. */
const COLUMN = 100;
/** A number or a date. */
const NUMBER = 10;
/** An element of a list. A list of shorter ones has been counted for more by what made it. */
const ELEMENT = 10;
/** A text or list over many rows. Its length is up to the data, and this is what it counts for. */
const AGGREGATED = 20_000;
/** What `replace()` holds of its result while that grows. */
const WORKING_COPIES = 4;
/** `*COLUMNS(...)` stands for as many arguments as there are columns. */
const UNPACKED_COLUMNS = 100;

const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/));

const AGGREGATES = words(
  'array_agg group_concat histogram histogram_exact json_group_array json_group_object json_group_structure list listagg lttb string_agg variant_group_object',
);
/** Aggregates that give a list when a last argument says how many values to keep. */
const EXTREMES = /^(max|min)$/;
const EXTREMES_BY = /^(arg_?(max|min)\w*|(max|min)_by)$/;

/** As long as their arguments together. */
const JOINING = words(
  '|| + add array_append array_cat array_concat array_prepend array_push_back array_push_front array_zip concat json_deep_merge json_merge_patch list_append list_cat list_concat list_prepend list_zip map_concat path_join struct_concat struct_insert struct_update',
);
/** As their arguments together, and marks before the quotes inside. */
const QUOTING = words(
  'array_value json_array json_object list_pack list_value map row struct_pack union_value',
);
/** As their longest argument, so many times. */
const WIDENING: ReadonlyMap<string, number> = new Map([
  ['array_to_json', 2],
  ['base64', 2],
  ['bin', 8],
  ['encode', 4],
  ['hex', 2],
  ['hive_partition_component', 3],
  ['json_quote', 2],
  ['parse_path', 4],
  ['regexp_escape', 2],
  ['regexp_extract_all', 4],
  ['regexp_split_to_array', 4],
  ['row_to_json', 2],
  ['split', 4],
  ['str_split', 4],
  ['str_split_regex', 4],
  ['string_split', 4],
  ['string_split_regex', 4],
  ['string_to_array', 4],
  ['to_base64', 2],
  ['to_binary', 8],
  ['to_hex', 2],
  ['to_json', 2],
  ['url_encode', 3],
]);
/** They give the key a text sorts by, in hexadecimal. */
const SORT_KEY = /^(icu_)?(collate|sort_key)/;
const SORT_KEY_WIDTH = 15;
/** What their first argument holds, as often as their second one says. */
const PICKING = words(
  '-> ->> array_select json_extract json_extract_path json_extract_path_text json_extract_string list_select',
);
const LIST_TO_TEXT = words('array_to_string array_to_string_comma_default');
/** A separator up to this long is in what a list counts for. */
const SEPARATOR = 3;
/** Numbers, whatever they are given. */
const ARITHMETIC = words('- * / // % ** ^');
const PLACEHOLDERS: ReadonlyMap<string, RegExp> = new Map([
  ['format', /\{/g],
  ['printf', /%/g],
]);

/** What the names in an expression stand for. */
interface Scope {
  /** The columns set in the same SELECT so far, by name. */
  aliases: ReadonlyMap<string, number>;
  /** The longest value in a column of what the SELECT reads. */
  column: number;
  /** Parameters of the lambdas around it. Each holds the whole list. */
  parameters: ReadonlyMap<string, number>;
  /** The elements that the lambdas around it run over, at most. */
  rounds: number;
  /** The CTEs, by name. */
  tables: ReadonlyMap<string, number>;
}

const sum = (sizes: readonly number[]): number => sizes.reduce((total, size) => total + size, 0);

class TextSize {
  /** The longest text so far. */
  most = 0;

  of(value: unknown, scope: Scope): number {
    if (!isNode(value)) return 0;
    const size = Array.isArray(value) ? this.#longest(value, scope) : this.#ofNode(value, scope);
    if (size > this.most) this.most = size;
    return size;
  }

  #longest(values: readonly unknown[], scope: Scope): number {
    let most = 0;
    for (const value of values) most = Math.max(most, this.of(value, scope));
    return most;
  }

  #ofNode(node: Node, scope: Scope): number {
    switch (node.type) {
      case 'SELECT_NODE':
        return this.#ofSelect(node, this.#withTables(node, scope));
      case 'SET_OPERATION_NODE':
        return this.#longest(Object.values(node), this.#withTables(node, scope));
      case 'RECURSIVE_CTE_NODE':
        return this.#ofRecursion(node, this.#withTables(node, scope));
      case 'BASE_TABLE':
        return scope.tables.get(String(node.table_name).toLowerCase()) ?? COLUMN;
      case 'TABLE_FUNCTION':
        return Math.max(COLUMN, this.of(node.function, scope));
      case 'JOIN': {
        // What stands on the right may use the columns on the left.
        const { left, ...rest } = node;
        const column = this.of(left, scope);
        return Math.max(
          column,
          this.#longest(Object.values(rest), {
            ...scope,
            column: Math.max(scope.column, column),
          }),
        );
      }
      case 'VALUE_CONSTANT':
        return (writtenText(node)?.length ?? 0) * scope.rounds;
      case 'COLUMN_REF':
        return this.#ofColumn(node, scope);
      case 'STAR':
      case 'POSITIONAL_REFERENCE':
        return Math.max(scope.column * scope.rounds, this.#longest(Object.values(node), scope));
      case 'OPERATOR_UNPACK':
        return this.#longest(Object.values(node), scope) * UNPACKED_COLUMNS;
      case 'OPERATOR_CAST':
        return this.of(node.child, scope) * (isBitType(node.type_expr) ? 8 : 1);
      default:
        break;
    }
    switch (node.class) {
      case 'COMPARISON':
      case 'CONJUNCTION':
      case 'BETWEEN':
        this.#longest(Object.values(node), scope);
        return scope.rounds;
      case 'FUNCTION':
      case 'WINDOW':
        return this.#ofCall(node, scope);
      default:
        return this.#longest(Object.values(node), scope);
    }
  }

  /* ── Queries ──────────────────────────────────────────────────────── */

  #withTables({ cte_map }: Node, scope: Scope): Scope {
    const entries = isNode(cte_map) && Array.isArray(cte_map.map) ? cte_map.map : [];
    let { tables } = scope;
    for (const { key, value } of entries) {
      tables = new Map(tables).set(String(key).toLowerCase(), this.of(value, { ...scope, tables }));
    }
    return { ...scope, tables };
  }

  #ofSelect({ cte_map: _, from_table, select_list, ...rest }: Node, outer: Scope): number {
    // A subquery may use the columns of the query around it.
    const column = Math.max(outer.column, this.of(from_table, outer));
    const aliases = new Map(outer.aliases);
    const scope: Scope = { ...outer, aliases, column };
    let size = 0;
    for (const item of Array.isArray(select_list) ? select_list : []) {
      const itemSize = this.of(item, scope);
      if (item.alias) aliases.set(String(item.alias).toLowerCase(), itemSize);
      size = Math.max(size, itemSize);
    }
    this.#longest(Object.values(rest), scope);
    return size;
  }

  /** A step reads what the step before it made, which DuckDB keeps, as it does an aggregate. */
  #ofRecursion({ cte_name, left, right }: Node, scope: Scope): number {
    const tables = new Map(scope.tables).set(String(cte_name).toLowerCase(), AGGREGATED);
    return Math.max(this.of(left, scope), this.of(right, { ...scope, tables }));
  }

  /* ── Expressions ──────────────────────────────────────────────────── */

  #ofColumn({ column_names }: Node, scope: Scope): number {
    const [first] = Array.isArray(column_names) ? column_names : [];
    const name = String(first).toLowerCase();
    return (
      scope.parameters.get(name) ??
      Math.max(scope.column * scope.rounds, scope.aliases.get(name) ?? 0)
    );
  }

  #ofCall(node: Node, scope: Scope): number {
    const { arguments: _, ...rest } = node;
    this.#longest(Object.values(rest), scope);
    const name = functionName(node) ?? '';
    const given = argumentsOf(node);
    const lambda = given.find((value) => isNode(value) && value.class === 'LAMBDA');
    if (isNode(lambda)) return this.#ofLambda(name, given, lambda, scope);

    const sizes: number[] = [];
    for (const value of given) sizes.push(this.of(value, scope));
    const [subject = 0, second = 0, third = 0] = sizes;
    const longest = Math.max(0, ...sizes);
    const isTopList =
      (given.length > 1 && EXTREMES.test(name)) || (given.length > 2 && EXTREMES_BY.test(name));
    if (AGGREGATES.has(name) || isTopList) {
      return Math.max(AGGREGATED, longest);
    }
    // A sum of lists joins them, and a number can only be added to a number or a date.
    if (ARITHMETIC.has(name) || (name === '+' && given.some(isWrittenNumber))) {
      return NUMBER * scope.rounds;
    }
    if (JOINING.has(name)) return sum(sizes);
    if (QUOTING.has(name)) return sum(sizes) + longest;
    if (LIST_TO_TEXT.has(name)) {
      return subject * Math.max(1, second / scope.rounds / SEPARATOR);
    }
    if (PICKING.has(name)) {
      const path = writtenText(given[1]);
      return subject * (path === undefined || path.includes('*') ? Math.max(1, second) : 1);
    }
    switch (name) {
      case 'replace':
        return this.#lengthened(
          subject,
          subject * (third / scope.rounds / (writtenText(given[1])?.length || 1)),
        );
      case 'concat_ws':
        // Between the elements too, where an argument is a list.
        return subject + sum(sizes.slice(1)) * Math.max(1, subject / scope.rounds / SEPARATOR);
      case 'regexp_replace':
        return this.#ofRegexpReplace(given, sizes, scope);
      case 'regexp_extract':
        // Once for each group that a list names.
        return subject * (writtenText(given[2]) === undefined ? Math.max(1, third) : 1);
      case 'lpad':
      case 'rpad':
        return Math.max(subject, Number(writtenText(given[1])) * scope.rounds);
      default:
        break;
    }
    const placeholders = PLACEHOLDERS.get(name);
    if (placeholders) {
      const pattern = writtenText(given[0]) ?? '';
      const width = /\d{3}/.test(pattern) ? 1_000 * scope.rounds : 0;
      const count = pattern.match(placeholders)?.length ?? 0;
      return subject + count * Math.max(width, ...sizes.slice(1));
    }
    if (given.length === 0) return COLUMN * scope.rounds;
    return longest * (SORT_KEY.test(name) ? SORT_KEY_WIDTH : (WIDENING.get(name) ?? 1));
  }

  /** The first match, or with the option `g` every one, of which there may be one a character. */
  #ofRegexpReplace(given: readonly unknown[], sizes: readonly number[], { rounds }: Scope): number {
    const [subject = 0, , replacement = 0] = sizes;
    const options = given.length > 3 ? writtenText(given[3]) : '';
    if (options === undefined || options.includes('g')) {
      return this.#lengthened(subject, subject * (replacement / rounds));
    }
    const written = writtenText(given[2]);
    const groups = written === undefined ? replacement : (written.match(/\\\d/g)?.length ?? 0);
    return this.#lengthened(subject, subject * groups + replacement);
  }

  /** A text of `from` characters with every one replaced, which may make it shorter. */
  #lengthened(from: number, to: number): number {
    if (to <= from) return from;
    this.most = Math.max(this.most, to * WORKING_COPIES);
    return to;
  }

  /** Over a whole list: its elements together, and whatever else the lambda uses once for each. */
  #ofLambda(name: string, given: readonly unknown[], lambda: Node, scope: Scope): number {
    const list = this.#longest(
      given.filter((value) => value !== lambda),
      scope,
    );
    const { lhs } = lambda;
    const named = isNode(lhs) && lhs.class === 'FUNCTION' ? argumentsOf(lhs) : [lhs];
    const parameters = new Map(scope.parameters);
    for (const parameter of named) {
      const names = isNode(parameter) ? parameter.column_names : undefined;
      if (Array.isArray(names)) parameters.set(String(names[0]).toLowerCase(), list);
    }
    const rounds = Math.max(scope.rounds, list / ELEMENT);
    const made = this.of(lambda.expr, { ...scope, parameters, rounds });
    return name.includes('filter') ? list : made;
  }
}

const isWrittenNumber = (expression: unknown): boolean =>
  isNode(expression) &&
  isNode(expression.literal) &&
  /^(INTEGER|NUMERIC)$/.test(String(expression.literal.kind));

/** Written a character for each bit. */
const isBitType = (type: unknown): boolean =>
  isNode(type) && /^bit(string)?$/i.test(String(type.type_name));

/**
 * The longest text, in characters, that the statement may build on the way to one value. It calls
 * itself for each level of the tree, so the caller limits the levels.
 */
export function longestText(statement: unknown): number {
  const size = new TextSize();
  size.of(statement, {
    aliases: new Map(),
    column: 0,
    parameters: new Map(),
    rounds: 1,
    tables: new Map(),
  });
  return size.most;
}
