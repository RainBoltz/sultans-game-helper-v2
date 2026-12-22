import fs from 'node:fs';
import path from 'node:path';
import { evalAll, type EndingResult } from '../src/engine/endings';
import { Evaluator } from '../src/engine/logic';
import { defaultDeck, emptyState } from '../src/engine/state';
import type { CoreData, GameState } from '../src/engine/types';

export const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/generated/core.json'), 'utf8')) as CoreData;

export function fresh(over: Partial<GameState> = {}): GameState {
  return { ...emptyState(), deck: defaultDeck(), day: 1, ...over };
}

export function statuses(state: GameState): Map<string, EndingResult> {
  return new Map(evalAll(new Evaluator(data, state)).map((r) => [r.ending.name, r]));
}

export const status = (state: GameState, name: string) => {
  const r = statuses(state).get(name);
  if (!r) throw new Error(`no such ending: ${name}`);
  return r.status;
};
