import api from './api'

export interface Solution {
  id: string
  user_id: string
  question_id: string
  content: string | null
  images: string[] | null
  is_correct: boolean | null
  created_at: string
  updated_at: string
}

export interface SolutionCreate {
  question_id: string
  content?: string
  images?: string[]
  is_correct?: boolean
}

export interface SolutionUpdate {
  content?: string
  images?: string[]
  is_correct?: boolean
}

/** Upload a single image, returns the public URL */
export async function uploadImage(file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const resp = await api.post<{ url: string }>('/solutions/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return resp.data.url
}

/** Submit a new solution for a question */
export async function createSolution(data: SolutionCreate): Promise<Solution> {
  const resp = await api.post<Solution>('/solutions', data)
  return resp.data
}

/** Update an existing solution */
export async function updateSolution(id: string, data: SolutionUpdate): Promise<Solution> {
  const resp = await api.put<Solution>('/solutions/' + id, data)
  return resp.data
}

/** Get solutions for a specific question (current user only) */
export async function getSolutionsByQuestion(questionId: string): Promise<Solution[]> {
  const resp = await api.get<Solution[]>('/solutions/question/' + questionId)
  return resp.data
}

/** Get all solutions for the current user */
export async function getMySolutions(skip = 0, limit = 50): Promise<Solution[]> {
  const resp = await api.get<Solution[]>('/solutions/me', { params: { skip, limit } })
  return resp.data
}

/** Delete a solution */
export async function deleteSolution(id: string): Promise<void> {
  await api.delete('/solutions/' + id)
}
