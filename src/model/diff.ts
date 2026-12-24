/* A small word-level compare (longest common subsequence). */
// ponytail: O(n·m) over words. Fine for messages; use a real diff library for documents.
export function wordDiff(a: string, b: string) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/)
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1))
  for (let i = A.length - 1; i >= 0; i--)
    for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: { t: string; k: 'same' | 'add' | 'del' }[] = []
  const push = (t: string, k: 'same' | 'add' | 'del') => {
    const last = out.at(-1)
    if (last?.k === k) last.t += t
    else out.push({ t, k })
  }
  let i = 0, j = 0
  while (i < A.length || j < B.length)
    if (i < A.length && j < B.length && A[i] === B[j]) { push(A[i], 'same'); i++; j++ }
    else if (j >= B.length || (i < A.length && L[i + 1][j] >= L[i][j + 1])) push(A[i++], 'del')
    else push(B[j++], 'add')
  return out
}
