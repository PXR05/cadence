export const assets = import.meta.glob<string>("./assets/*", {
  eager: true,
  query: "?url&no-inline",
  import: "default",
});
