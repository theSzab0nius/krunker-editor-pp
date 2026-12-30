// setting types
type Shared = { label: string, needsReload? : boolean };
type NumberSetting = Shared & { type: 'number'; default: number; min: number; max: number; step? : number };
type BooleanSetting = Shared & { type: 'boolean'; default: boolean };
type SelectSetting = Shared & { type: 'select'; default: string; options: readonly string[] };
type KeybindSetting = Shared & { type: 'keybind'; default: readonly string[] };

export type Setting = NumberSetting | BooleanSetting | SelectSetting | KeybindSetting;
export type Schema = Record<string, Setting>;

type ValueOf<Def> = 
  Def extends { type: 'number' } ? number :
  Def extends { type: 'boolean' } ? boolean : 
  Def extends { type: 'select'; options: readonly (infer Option)[] } ? Option :
  Def extends { type: 'keybind' } ? readonly string[] :
  never;

export type Values<S extends Schema> = { [K in keyof S]: ValueOf<S[K]> };

// checks if a value is within bounds based on the definition
function isValid(def: Setting, value: unknown): boolean {
  switch (def.type) {
    case 'number': return typeof value === 'number' && value >= def.min && value <= def.max;
    case 'boolean': return typeof value === 'boolean';
    case 'select': return typeof value === 'string' && def.options.includes(value);
    case 'keybind': return Array.isArray(value) && value.every((code) => typeof code === 'string');
  }
}

// load settings from localstorage
function load(storageKey: string): Record<string, unknown> {
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

export class Settings<const S extends Schema> {
  readonly schema: S;
  readonly #storageKey: string;
  readonly #values: Values<S>;
  readonly #listeners = new Map<keyof S, Set<(value: any) => void>>();

  constructor(storageKey: string, schema: S) {
    this.schema = schema;
    this.#storageKey = storageKey;

    // load settings
    const savedSettings = load(storageKey);
    const values: Record<string, unknown> = {};
    for (const [key, def] of Object.entries(schema)) {
      values[key] = isValid(def, savedSettings[key]) ? savedSettings[key] : def.default;
    }
    this.#values = values as Values<S>;
  }

  get<K extends keyof S>(key: K): Values<S>[K] {
    return this.#values[key];
  }

  set<K extends keyof S>(key: K, value: Values<S>[K]): void {
    if (!isValid(this.schema[key], value)) throw new RangeError(`Invalid value for ${String(key)}: ${value}`);
    if (this.#values[key] === value) return;

    this.#values[key] = value;
    this.#listeners.get(key)?.forEach((fn) => fn(value));
    localStorage.setItem(this.#storageKey, JSON.stringify(this.#values));
  }

  bind<K extends keyof S>(key: K, fn: (value: Values<S>[K]) => void): () => void {
    let set = this.#listeners.get(key);
    if (!set) this.#listeners.set(key, (set = new Set()));
    set.add(fn);
    fn(this.#values[key]);
    return () => set.delete(fn);
  }
}