import { describe, expect, it } from 'vitest'

import { evaluatePracticeCode, hasImageWithoutAlt, hasInvalidListChild } from './evaluatePractice'
import { pilotPracticeChallenges } from './pilotPracticeChallenges'

it('finds an invalid direct list child after a valid item without rejecting content nested inside li', () => {
  expect(hasInvalidListChild(pilotPracticeChallenges['html-040'].initialCode)).toBe(true)
  expect(hasInvalidListChild('<ol><li><p>許容する内容</p></li><li>2件目</li></ol>')).toBe(false)
  expect(hasInvalidListChild('<ul><!-- <p>説明</p> --><li>項目</li></ul>')).toBe(false)
})

it('recognizes real image alt attributes and ignores tag-shaped text in comments or attributes', () => {
  expect(hasImageWithoutAlt('<img src="example.png" alt = "山 > 雲">')).toBe(false)
  expect(hasImageWithoutAlt('<IMG ALT="" src="decoration.png">')).toBe(false)
  expect(hasImageWithoutAlt('<img data-alt="説明" src="example.png">')).toBe(true)
  expect(hasImageWithoutAlt('<img title="alt=example" src="example.png">')).toBe(true)
  expect(hasImageWithoutAlt('<!-- <img src="example.png"> -->')).toBe(false)
  expect(hasImageWithoutAlt('<span title="Sample <img src=example.png>">説明</span>')).toBe(false)
})

describe('evaluatePracticeCode', () => {
  it('requires actual heading text in the html-000 practice', () => {
    const template = pilotPracticeChallenges['html-000'].initialCode
    expect(evaluatePracticeCode('html-000', template).automaticChecksPassed).toBe(false)
    expect(evaluatePracticeCode('html-000', template.replace('<h1></h1>', '<h1>自己紹介</h1>')).automaticChecksPassed).toBe(true)
  })

  it('accepts hr between two closed paragraphs and rejects an hr closing tag', () => {
    const valid = '<html><body><p>最初</p><hr><p>次</p></body></html>'
    const invalid = [
      valid.replace('<hr>', '<hr></hr>'),
      valid.replace('</p><hr>', '<hr>'),
      valid.replace('<p>最初</p><hr>', '<hr><p>最初</p>'),
    ]
    expect(evaluatePracticeCode('html-020', valid).automaticChecksPassed).toBe(true)
    for (const attempt of invalid) {
      expect(evaluatePracticeCode('html-020', attempt).automaticChecksPassed).toBe(false)
    }
  })

  it('accepts an html-010 solution within the reviewed material range', () => {
    const result = evaluatePracticeCode('html-010', `<!DOCTYPE html>
<html>
  <head><title>自己紹介</title></head>
  <body><p>こんにちは</p></body>
</html>`)

    expect(result.automaticChecksPassed).toBe(true)
    expect(result.conditionResults.find(condition => condition.mode === 'display-only')?.passed).toBeNull()
  })

  it('rejects html-010 when body is nested inside head', () => {
    const result = evaluatePracticeCode('html-010', `<!DOCTYPE html>
<html><head><title>自己紹介</title><body><p>こんにちは</p></body></head></html>`)

    expect(result.automaticChecksPassed).toBe(false)
  })

  it('rejects html-010 when head is nested inside body', () => {
    const result = evaluatePracticeCode('html-010', `<!DOCTYPE html>
<html><body><head><title>自己紹介</title></head><p>こんにちは</p></body></html>`)

    expect(result.automaticChecksPassed).toBe(false)
  })

  it('rejects html-010 when head and body are reversed', () => {
    const result = evaluatePracticeCode('html-010', `<!DOCTYPE html>
<html><body><p>こんにちは</p></body><head><title>自己紹介</title></head></html>`)

    expect(result.automaticChecksPassed).toBe(false)
    expect(result.conditionResults.find(condition => condition.id === 'head-before-body')?.passed).toBe(false)
  })

  it('accepts the reviewed html-021 nesting and rejects crossed tags', () => {
    const accepted = evaluatePracticeCode(
      'html-021',
      '<p><strong>重要</strong>なお知らせです。</p>',
    )
    const rejected = evaluatePracticeCode(
      'html-021',
      '<p><strong>重要</p></strong>',
    )

    expect(accepted.automaticChecksPassed).toBe(true)
    expect(rejected.automaticChecksPassed).toBe(false)
  })

  it('rejects html-021 when another element separates p and strong', () => {
    const result = evaluatePracticeCode(
      'html-021',
      '<p><span><strong>重要</strong></span>なお知らせです。</p>',
    )

    expect(result.automaticChecksPassed).toBe(false)
  })

  it('accepts css-011 declarations in either order with whitespace differences', () => {
    const result = evaluatePracticeCode('css-011', `<style>
      p {
        font-size: 20px;
        color: blue;
      }
    </style>`)

    expect(result.automaticChecksPassed).toBe(true)
  })

  it('rejects css-011 declarations outside a style element', () => {
    const result = evaluatePracticeCode(
      'css-011',
      '<p>p { color: blue; font-size: 20px; }</p>',
    )

    expect(result.automaticChecksPassed).toBe(false)
  })

  it.each([
    ['color: blue; font-size: 19px;', true, false],
    ['color: red; font-size: 20px;', false, true],
  ])('reports individual CSS declarations for %s', (declarations, color, size) => {
    const result = evaluatePracticeCode('css-011', `<style>p { ${declarations} }</style>`)
    const conditions = Object.fromEntries(result.conditionResults.map(({ id, passed }) => [id, passed]))

    expect(conditions).toMatchObject({ 'blue-color': color, 'font-size': size, 'same-p-rule': false })
    expect(result.automaticChecksPassed).toBe(false)
  })

  it('requires both css-011 declarations in the same p rule', () => {
    const result = evaluatePracticeCode(
      'css-011',
      '<style>p { color: blue; } p { font-size: 20px; }</style>',
    )

    const conditions = Object.fromEntries(result.conditionResults.map(({ id, passed }) => [id, passed]))
    expect(conditions).toMatchObject({ 'blue-color': true, 'font-size': true, 'same-p-rule': false })
    expect(result.automaticChecksPassed).toBe(false)
  })

  it('rejects the css-011 initial code until its delimiters are fixed', () => {
    const result = evaluatePracticeCode(
      'css-011',
      pilotPracticeChallenges['css-011'].initialCode,
    )

    expect(result.automaticChecksPassed).toBe(false)
    expect(result.conditionResults.find(condition => condition.id === 'blue-color')?.passed).toBe(false)
    expect(result.conditionResults.find(condition => condition.id === 'font-size')?.passed).toBe(false)
  })
})
