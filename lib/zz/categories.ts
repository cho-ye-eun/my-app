import type { CategoryId } from './types'

export interface CategoryMeta {
  id: CategoryId
  label: string
  chip: string
  dot: string
  block: string
  bar: string
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  study: {
    id: 'study',
    label: '학습',
    chip: 'bg-cat-study-bg text-cat-study-fg',
    dot: 'bg-cat-study',
    block: 'bg-cat-study-bg text-cat-study-fg border-cat-study',
    bar: 'bg-cat-study md:bg-cat-study-bg md:text-cat-study-fg',
  },
  work: {
    id: 'work',
    label: '과정·업무',
    chip: 'bg-cat-work-bg text-cat-work-fg',
    dot: 'bg-cat-work',
    block: 'bg-cat-work-bg text-cat-work-fg border-cat-work',
    bar: 'bg-cat-work md:bg-cat-work-bg md:text-cat-work-fg',
  },
  job: {
    id: 'job',
    label: '아르바이트',
    chip: 'bg-cat-job-bg text-cat-job-fg',
    dot: 'bg-cat-job',
    block: 'bg-cat-job-bg text-cat-job-fg border-cat-job',
    bar: 'bg-cat-job md:bg-cat-job-bg md:text-cat-job-fg',
  },
  personal: {
    id: 'personal',
    label: '약속·개인',
    chip: 'bg-cat-personal-bg text-cat-personal-fg',
    dot: 'bg-cat-personal',
    block: 'bg-cat-personal-bg text-cat-personal-fg border-cat-personal',
    bar: 'bg-cat-personal md:bg-cat-personal-bg md:text-cat-personal-fg',
  },
  health: {
    id: 'health',
    label: '운동·건강',
    chip: 'bg-cat-health-bg text-cat-health-fg',
    dot: 'bg-cat-health',
    block: 'bg-cat-health-bg text-cat-health-fg border-cat-health',
    bar: 'bg-cat-health md:bg-cat-health-bg md:text-cat-health-fg',
  },
  exam: {
    id: 'exam',
    label: '시험·마감',
    chip: 'bg-cat-exam-bg text-cat-exam-fg',
    dot: 'bg-cat-exam',
    block: 'bg-cat-exam-bg text-cat-exam-fg border-cat-exam',
    bar: 'bg-cat-exam md:bg-cat-exam-bg md:text-cat-exam-fg',
  },
}

export const CATEGORY_LIST = Object.values(CATEGORIES)

export function inferCategory(title: string): CategoryId {
  if (/토익|공부|단어|문제|RC|LC|Part|암기|복습/i.test(title)) return 'study'
  if (/운동|헬스|러닝|산책|요가/.test(title)) return 'health'
  if (/알바|아르바이트/.test(title)) return 'job'
  if (/시험|마감|제출/.test(title)) return 'exam'
  if (/프로젝트|기획|회의|미팅|과정|업무/.test(title)) return 'work'
  return 'personal'
}
