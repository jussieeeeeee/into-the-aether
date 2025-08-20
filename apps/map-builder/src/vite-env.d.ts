// src/vite-env.d.ts

/// <reference types="node" />

interface ImportMeta {
    /**
     * Dynamically import assets by glob pattern.
     * @param pattern A glob string, e.g. '../assets/icons/*.png'
     * @param options Eager loading and output format
     */
    glob(
      pattern: string,
      options?: {
        eager?: boolean;
        as?: 'url' | 'raw';
      }
    ): Record<string, string>;
  }