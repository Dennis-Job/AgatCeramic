export function calculateImportProgress(
  status: 'pending' | 'processing' | 'completed' | 'failed' | undefined,
  processed: number,
  total: number,
  uploading = false,
) {
  if (uploading) return undefined
  if (status === 'completed') return 100
  if (total > 0)
    return Math.max(0, Math.min(100, Math.round((processed / total) * 100)))
  if (status === 'pending' || status === 'processing') return undefined
  return 0
}
