// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { SignupSurvey } from './SignupSurvey'

afterEach(cleanup)

const shared = { programming_experience: 'yes', rule_confidence: 'partial' } as const

it.each([
  ['roles_correct', 'CSS → JavaScript → HTML'],
  ['roles_swap_html_css', 'HTML → JavaScript → CSS'],
  ['roles_swap_css_js', 'JavaScript → CSS → HTML'],
  ['roles_unknown', '分からない'],
] as const)('displays and resubmits %s against the three tasks in order', async (knowledge_concept, label) => {
  const answers = { ...shared, knowledge_concept }
  const saveAnswers = vi.fn(async () => answers)
  const onComplete = vi.fn()
  render(<SignupSurvey experimentCurriculum userName="合成利用者" accessToken="synthetic"
    initialAnswers={answers} saveAnswers={saveAnswers} onComplete={onComplete} />)

  expect(screen.getAllByRole('combobox')).toHaveLength(3)
  expect(screen.getByRole('combobox', { name: /HTMLのタグやCSSの指定の書き方/ }).textContent).toBe('一部は理解している')
  expect(screen.getByText(/ブラウザーで使う「やることリスト」のWebアプリを作ります。/)).toBeTruthy()
  expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual([
    '「追加」ボタンの文字の色を決める', '「追加」を押すと、入力した用事を一覧に加える', '用事を一件ずつ並べる一覧の構造を作る',
  ])
  expect(screen.getByRole('combobox', { name: 'HTML・CSS・JavaScriptの役割' }).textContent).toBe(label)
  await userEvent.setup().click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))
  expect(saveAnswers).toHaveBeenCalledWith(answers, 'synthetic')
  expect(onComplete).toHaveBeenCalledWith(answers)
})

it('does not submit an old self-assessment in place of the new roles question', async () => {
  const saveAnswers = vi.fn()
  render(<SignupSurvey experimentCurriculum userName="合成利用者" accessToken="synthetic"
    initialAnswers={{ ...shared, knowledge_concept: 'structure_style' }}
    saveAnswers={saveAnswers} onComplete={vi.fn()} />)
  expect(screen.queryByText('HTML/CSSの概念理解')).toBeNull()
  await userEvent.setup().click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))
  expect(screen.getByText('すべての必須項目に回答してください')).toBeTruthy()
  expect(saveAnswers).not.toHaveBeenCalled()
})
