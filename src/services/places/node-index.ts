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
  /** Name and ID as one searchable text. */
  words: string;
}

export interface NodeQuery {
  /** Compared with whole IDs. */
  id: string;
  /** Text whose every word has to appear. */
  words: string;
}

export interface NodeHits {
  /** The text is a node's ID. More than one market can have it. */
  exact: readonly LocationRecord[];
  /** Markets whose list couldn't be loaded. Their hubs and zones were still searched. */
  notChecked: readonly OperatorId[];
  /** Every word of the text appears in a node's name or ID. In ID order. */
  worded: readonly LocationRecord[];
}

export interface NodeIndex {
  /** Searches the lists of these markets. One without a module has only its bundled points. */
  find(query: NodeQuery, markets: readonly OperatorId[], call: CallScope): Promise<NodeHits>;
}

const toNode = (record: LocationRecord): IndexedNode => ({
  id: idForm(record.id),
  record,
  words: normalizeName(`${record.name} ${record.id}`),
});

const byId = (a: LocationRecord, b: LocationRecord): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : a.market < b.market ? -1 : 1;

export function createNodeIndex(operators: OperatorRegistry): NodeIndex {
  /** A list keeps its index for as long as the operator module keeps the list. */
  const indexed = new WeakMap<readonly LocationRecord[], readonly IndexedNode[]>();

  /** One entry for each ID. A hub keeps its bundled name where the list has another. */
  function indexOf(market: OperatorId, list: readonly LocationRecord[]): readonly IndexedNode[] {
    let nodes = indexed.get(list);
    if (!nodes) {
      const bundled = bundledPoints(market).map(toNode);
      const distinct = new Map([...list.map(toNode), ...bundled].map((node) => [node.id, node]));
      nodes = [...distinct.values()];
      indexed.set(list, nodes);
    }
    return nodes;
  }

  async function read(market: OperatorId, call: CallScope) {
    const operator = operators.get(market);
    if (!operator) return { isChecked: true, nodes: bundledPoints(market).map(toNode) };
    try {
      return { isChecked: true, nodes: indexOf(market, await operator.locations(call)) };
    } catch (error) {
      failedRead(error, call);
      return { isChecked: false, nodes: bundledPoints(market).map(toNode) };
    }
  }

  return {
    async find(query, markets, call) {
      const id = idForm(query.id);
      const words = normalizeName(query.words).split(' ');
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
          ? pick((node) => words.every((word) => node.words.includes(word)))
          : [],
      };
    },
  };
}
