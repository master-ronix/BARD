/**
 * The module's handle on its own config namespace.
 *
 * `onLoad` receives the guarded container; a command handler and a component handler do not. Capturing the
 * surface once at load is what lets every panel persist a change through one path.
 *
 * `read` is part of the same surface on purpose: a writer with no reader cannot do read-modify-write, and
 * read-modify-write is the only safe way to change one key without dropping its siblings.
 */
export interface ModuleConfigSurface {
  read(guildId: string): Promise<Record<string, unknown>>;
  write(guildId: string, patch: Record<string, unknown>): Promise<void>;
}

let surface: ModuleConfigSurface | undefined;

/** The symbol the core publishes. `Symbol.for` is the only way a module can name a core token. */
export const CONFIG_WRITER_TOKEN: symbol = Symbol.for('core.ConfigWriter');

export function captureWriter(container: unknown): void {
  const c = container as { tryResolve?: (t: symbol) => unknown } | undefined;
  const resolved = c?.tryResolve?.(CONFIG_WRITER_TOKEN);
  if (resolved !== undefined && resolved !== null) surface = resolved as ModuleConfigSurface;
}

export function configSurface(): ModuleConfigSurface | undefined {
  return surface;
}

export function requireSurface(): ModuleConfigSurface {
  if (surface === undefined) {
    throw new Error(
      'BARD cannot persist: this deployment granted no config writer, so every toggle would be a display',
    );
  }
  return surface;
}
