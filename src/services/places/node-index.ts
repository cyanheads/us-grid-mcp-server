/**
 * @fileoverview Finds nodes in the operators' location lists, by exact ID or by words. The operator
 * modules fetch and cache the lists.
 * @module services/places/node-index
 */

import type { CallScope, LocationRecord, OperatorId } from '@/services/grid/types.js';
import { failedRead } from '@/services/net/fetch.js';
import type { OperatorRegistry } from '@/services/operators/registry.js';
import { bundledPoints, idForm } from './bundled-places.js';
import { normalizeName } from './normalize.js';

interface IndexedNode {
  id: string;
  record: LocationRecord;
  /** The words of its name and ID, by {@link normalizeName}. */
  words: readonly string[];
}

export interface NodeQuery {
  /** Compared with whole IDs. */
  id: string;
  /** Text whose every word has to start a word of the name or ID. */
  words: string;
}

export interface NodeHits {
  /** The text is a node's ID. More than one market can have it. */
  exact: readonly LocationRecord[];
  /** Markets whose list couldn't be loaded. Their hubs and zones were still searched. */
  notChecked: readonly OperatorId[];
  /** Every word of the text starts a word of a node's name or ID. In ID order. */
  worded: readonly LocationRecord[];
}

export interface NodeIndex {
  /** Searches the lists of these markets. One without a module has only its bundled points. */
  find(query: NodeQuery, markets: readonly OperatorId[], call: CallScope): Promise<NodeHits>;
}

/**
 * What runs into the next word in an operator's IDs: a utility's code in SPP's (`OKGEREDBUD1`), and
 * the kind of node in CAISO's (`HUGHESBH_LNODEGILLETTE`).
 */
const RUN_IN: ReadonlyMap<OperatorId, RegExp> = new Map([
  ['CAISO', /^[gl]node(?=[a-z])/],
  ['SPP', /^(?:csw|ede|grda|indn|kacy|kcpl|mkec|mps|okge|seci|ucu|wr)(?=[a-z]{3})/],
]);

/** A period ends a word here, unlike in `St. Louis`: `AMIL.IP.AZ` is three words. */
function wordsOf({ id, market, name }: LocationRecord): readonly string[] {
  const words = normalizeName(`${name} ${id}`.replaceAll('.', ' ')).split(' ');
  const runIn = RUN_IN.get(market);
  const inner = runIn ? words.map((word) => word.replace(runIn, '')) : [];
  return [...new Set([...words, ...inner])];
}

const toNode = (record: LocationRecord): IndexedNode => ({
  id: idForm(record.id),
  record,
  words: wordsOf(record),
});

const bundledNodes = (market: OperatorId): IndexedNode[] => bundledPoints(market).map(toNode);

/** Trading names that a list has another word for: the California-Oregon Border, and Mid-Columbia. */
const LISTED_AS: ReadonlyMap<string, string> = new Map([
  ['cob', 'cobh'],
  ['mid columbia', 'midc'],
]);

/** Up to this length a word has to be a whole one: `CMP` isn't in `CMPEVRS`. */
const SHORT_WORD = 3;

const hasWord = (node: IndexedNode, asked: string): boolean =>
  node.words.some((word) => (asked.length > SHORT_WORD ? word.startsWith(asked) : word === asked));

const byId = (a: LocationRecord, b: LocationRecord): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : a.market < b.market ? -1 : 1;

export function createNodeIndex(operators: OperatorRegistry): NodeIndex {
  /** A list keeps its index for as long as the operator module keeps the list. */
  const indexed = new WeakMap<readonly LocationRecord[], readonly IndexedNode[]>();

  /** One entry for each ID. A hub keeps its bundled name where the list has another. */
  function indexOf(market: OperatorId, list: readonly LocationRecord[]): readonly IndexedNode[] {
    let nodes = indexed.get(list);
    if (!nodes) {
      const all = [...list.map(toNode), ...bundledNodes(market)];
      const distinct = new Map(all.map((node) => [node.id, node]));
      nodes = [...distinct.values()];
      indexed.set(list, nodes);
    }
    return nodes;
  }

  async function read(market: OperatorId, call: CallScope) {
    const operator = operators.get(market);
    if (!operator) return { isChecked: true, nodes: bundledNodes(market) };
    try {
      return { isChecked: true, nodes: indexOf(market, await operator.locations(call)) };
    } catch (error) {
      failedRead(error, call);
      return { isChecked: false, nodes: bundledNodes(market) };
    }
  }

  return {
    async find(query, markets, call) {
      const id = idForm(query.id);
      const name = normalizeName(query.words);
      const words = (LISTED_AS.get(name) ?? name)
        .split(' ')
        .map((word) => LISTED_AS.get(word) ?? word);
      // `Palo Verde` is one word in `AZPS_PALOVERDE500-APND`.
      const runTogether = words.join('');
      const lists = await Promise.all(markets.map((market) => read(market, call)));
      const nodes = lists.flatMap((list) => list.nodes);
      const pick = (isHit: (node: IndexedNode) => boolean) =>
        nodes
          .filter(isHit)
          .map((node) => node.record)
          .sort(byId);
      return {
        exact: pick((node) => node.id === id),
        notChecked: markets.filter((_, index) => !lists[index]?.isChecked),
        // Single letters are in nearly every name.
        worded: words.some((word) => word.length > 1)
          ? pick(
              (node) =>
                words.every((word) => hasWord(node, word)) ||
                (words.length > 1 && hasWord(node, runTogether)),
            )
          : [],
      };
    },
  };
}
