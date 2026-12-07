// Mengelola isi dan status formulir rekomendasi Wakasek Sarpras.
import { useState } from 'react'
import type { RecommendationDraft } from '@/app/features/sarpras/use-recommendation-actions'

export function useRecommendationFormState() {
  // Menyimpan target rekomendasi, metode, isi, file, dan indikator proses pengiriman.
  const [recommendationDraft, setRecommendationDraft] = useState<RecommendationDraft | null>(null)
  const [recommendationMode, setRecommendationMode] = useState<'text' | 'upload'>('text')
  const [recommendationText, setRecommendationText] = useState('')
  const [recommendationPdf, setRecommendationPdf] = useState<File | null>(null)
  const [recommendationSubmitting, setRecommendationSubmitting] = useState(false)

  return {
    recommendationDraft,
    setRecommendationDraft,
    recommendationMode,
    setRecommendationMode,
    recommendationText,
    setRecommendationText,
    recommendationPdf,
    setRecommendationPdf,
    recommendationSubmitting,
    setRecommendationSubmitting,
  }
}
