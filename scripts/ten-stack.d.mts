export function tenStack(): {
  origin: string
  key: string
  adminKey: string
  sql: (statement: string) => string
}
