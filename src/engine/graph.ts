import type { Skill, SkillId, TopicPack } from './types';

export interface SkillGraph {
  byId: Map<SkillId, Skill>;
  children: Map<SkillId, SkillId[]>;
  /** All prerequisites, transitively (any grade). */
  ancestors(id: SkillId): Set<SkillId>;
  /** All dependants, transitively (any grade). */
  descendants(id: SkillId): Set<SkillId>;
  /** Root-to-leaf paths through a strand's grade-4 skills, using in-strand prerequisite links. */
  chains(strand: string): SkillId[][];
  topoOrder: SkillId[];
}

export function buildGraph(pack: Pick<TopicPack, 'skills'>): SkillGraph {
  const byId = new Map(pack.skills.map((s) => [s.id, s]));
  const children = new Map<SkillId, SkillId[]>();
  for (const s of pack.skills) {
    for (const p of s.prerequisites) {
      if (!byId.has(p)) throw new Error(`Skill ${s.id} has unknown prerequisite ${p}`);
      children.set(p, [...(children.get(p) ?? []), s.id]);
    }
  }
  const walk = (start: SkillId, next: (id: SkillId) => SkillId[]) => {
    const out = new Set<SkillId>();
    const stack = [...next(start)];
    while (stack.length) {
      const id = stack.pop()!;
      if (out.has(id)) continue;
      out.add(id);
      stack.push(...next(id));
    }
    return out;
  };
  const ancCache = new Map<SkillId, Set<SkillId>>();
  const descCache = new Map<SkillId, Set<SkillId>>();

  // Topological order (Kahn), stable by pack order.
  const indeg = new Map(pack.skills.map((s) => [s.id, s.prerequisites.length]));
  const queue = pack.skills.filter((s) => s.prerequisites.length === 0).map((s) => s.id);
  const topoOrder: SkillId[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    topoOrder.push(id);
    for (const c of children.get(id) ?? []) {
      indeg.set(c, indeg.get(c)! - 1);
      if (indeg.get(c) === 0) queue.push(c);
    }
  }
  if (topoOrder.length !== pack.skills.length) throw new Error('Skill graph has a cycle');

  const chainCache = new Map<string, SkillId[][]>();
  return {
    byId,
    children,
    topoOrder,
    ancestors(id) {
      if (!ancCache.has(id)) ancCache.set(id, walk(id, (x) => byId.get(x)?.prerequisites ?? []));
      return ancCache.get(id)!;
    },
    descendants(id) {
      if (!descCache.has(id)) descCache.set(id, walk(id, (x) => children.get(x) ?? []));
      return descCache.get(id)!;
    },
    chains(strand) {
      if (chainCache.has(strand)) return chainCache.get(strand)!;
      const nodes = pack.skills.filter((s) => s.grade === 4 && s.strand === strand);
      const inStrand = new Set(nodes.map((s) => s.id));
      const parentsIn = (id: SkillId) => byId.get(id)!.prerequisites.filter((p) => inStrand.has(p));
      const childrenIn = (id: SkillId) => (children.get(id) ?? []).filter((c) => inStrand.has(c));
      const roots = nodes.filter((s) => parentsIn(s.id).length === 0).map((s) => s.id);
      const paths: SkillId[][] = [];
      const dfs = (id: SkillId, path: SkillId[]) => {
        const kids = childrenIn(id);
        if (kids.length === 0) paths.push([...path, id]);
        for (const k of kids) dfs(k, [...path, id]);
      };
      for (const r of roots) dfs(r, []);
      chainCache.set(strand, paths);
      return paths;
    },
  };
}
