/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set for the static web build (`vite.static.config.ts`) so the root route skips a second document shell. */
  readonly VITE_SPA?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
