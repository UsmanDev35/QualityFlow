export function operatorHeaders(key) {
  return { 'x-qualityflow-operator-key-encoded': encodeURIComponent(key) }
}
