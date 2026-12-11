// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PracticeChallenge } from './PracticeChallenge'

afterEach(cleanup)

function checkPassingSolution() {
  fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
    target: {
      value: '<!DOCTYPE html><html><head><title>自己紹介</title></head><body><p>こんにちは</p></body></html>',
    },
  })
  const check = screen.getByRole('button', { name: '条件を確認' })
  fireEvent.click(check)
  for (const checkbox of screen.getAllByRole('checkbox', { name: /プレビューを目視確認/ })) {
    fireEvent.click(checkbox)
  }
  return { check, complete: screen.getByRole<HTMLButtonElement>('button', { name: '実践課題を完了して振り返りへ' }) }
}

it('keeps completion blocked until the personal review is saved and supports retry after failure', async () => {
  let rejectSave!: (error: Error) => void
  const onRecordReview = vi.fn()
    .mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectSave = reject }))
    .mockResolvedValueOnce(undefined)
  const onComplete = vi.fn()
  render(<PracticeChallenge nodeId="html-010" onComplete={onComplete}
    onDashboard={() => {}} onRecordReview={onRecordReview} persistReview />)
  const { check, complete } = checkPassingSolution()

  expect(screen.getByText('チェック結果を保存しています…')).toBeTruthy()
  expect(complete.disabled).toBe(true)
  fireEvent.click(complete)
  expect(onComplete).not.toHaveBeenCalled()

  await act(async () => rejectSave(new Error('Synthetic review save failure')))
  expect(screen.getByRole('alert').textContent).toContain('チェック結果を保存できませんでした')
  expect(screen.getByRole('button', { name: '保存を確認せず学習一覧へ戻る' })).toBeTruthy()
  expect(complete.disabled).toBe(true)

  fireEvent.click(check)
  await waitFor(() => expect(complete.disabled).toBe(false))
  expect(onRecordReview).toHaveBeenCalledTimes(2)
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(complete)
  expect(onComplete).toHaveBeenCalledOnce()
})

it('allows completion without waiting for a personal record in the non-persistent flow', () => {
  const onComplete = vi.fn()
  const onRecordReview = vi.fn(() => new Promise<void>(() => {}))
  render(<PracticeChallenge nodeId="html-010" onComplete={onComplete}
    onDashboard={() => {}} onRecordReview={onRecordReview} persistReview={false} />)
  const { complete } = checkPassingSolution()

  expect(complete.disabled).toBe(false)
  fireEvent.click(complete)
  expect(onComplete).toHaveBeenCalledOnce()
})

it.each([true, false])('checks edited code while the previous review is pending (persistent: %s)', async persistReview => {
  let rejectPrevious!: (error: Error) => void
  let finishCurrent!: () => void
  const onRecordReview = vi.fn()
    .mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectPrevious = reject }))
    .mockImplementationOnce(() => new Promise<void>(resolve => { finishCurrent = resolve }))
  const onComplete = vi.fn()
  render(<PracticeChallenge nodeId="html-021" onComplete={onComplete}
    onDashboard={vi.fn()} onRecordReview={onRecordReview} persistReview={persistReview} />)

  const check = screen.getByRole('button', { name: '条件を確認' })
  fireEvent.click(check)
  expect(onRecordReview).toHaveBeenCalledTimes(1)

  fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
    target: {
      value: '<!DOCTYPE html><html><head><title>お知らせ</title></head><body><p><strong>重要</strong>なお知らせです。</p></body></html>',
    },
  })
  fireEvent.click(check)
  expect(onRecordReview).toHaveBeenCalledTimes(2)
  expect(screen.getByText('限定自動判定の条件を満たしました。表示確認の条件はプレビューで確認してください。')).toBeTruthy()

  await act(async () => rejectPrevious(new Error('Synthetic earlier review failure')))
  expect(screen.queryByRole('alert')).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))

  const complete = screen.getByRole<HTMLButtonElement>('button', { name: '実践課題を完了して振り返りへ' })
  expect(complete.disabled).toBe(persistReview)
  await act(async () => finishCurrent())
  expect(complete.disabled).toBe(false)
  fireEvent.click(complete)
  expect(onComplete).toHaveBeenCalledOnce()
})
