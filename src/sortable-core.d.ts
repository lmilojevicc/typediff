// The modular build ships no types of its own; it exposes the same default export as the
// package root, minus the MultiDrag/Swap/OnSpill plugins this app does not use.
declare module "sortablejs/modular/sortable.core.esm.js" {
  export { default } from "sortablejs";
}
