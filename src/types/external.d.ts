declare module 'gifsicle-wasm-browser' {
  export interface GifsicleInput {
    file: File | Blob | string;
    name: string;
  }
  export interface GifsicleRunOptions {
    input: GifsicleInput[];
    command: string[];
    isStrict?: boolean;
  }
  const gifsicle: {
    run(options: GifsicleRunOptions): Promise<File[]>;
  };
  export default gifsicle;
}

declare module 'svgo/browser' {
  export function optimize(
    input: string,
    config?: { multipass?: boolean; plugins?: unknown[] }
  ): { data: string };
}
