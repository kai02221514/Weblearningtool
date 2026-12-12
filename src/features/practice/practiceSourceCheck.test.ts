import { expect, it } from 'vitest'
import { checkPracticeSource } from './practiceSourceCheck'

it('maps CSS, HTML and JavaScript locations to actionable positions in the whole editor', () => {
  const source = '<section><strong>例</section>\n<style>p { color: }</style>\n<script>const value = ;</script>'
  const issues = checkPracticeSource(source)
  expect(issues.map(issue => [issue.language, issue.line, issue.blocksCompletion]))
    .toEqual([['HTML', 1, true], ['CSS', 2, true], ['JavaScript', 3, true]])
  for (const issue of issues) {
    expect(issue.offset).toBeGreaterThanOrEqual(0)
    expect(issue.column).toBeGreaterThan(0)
  }
})

it('uses the static document ids for advice and ignores inert script data', () => {
  const source = [
    '<input id="notice">',
    '<script type="application/json">{"example":"not JavaScript"}</script>',
    '<script type="module">export const label = document.querySelector("#missing");</script>',
    '<script>document.getElementById("notice");</script>',
  ].join('\n')
  expect(checkPracticeSource(source)).toEqual([expect.objectContaining({
    language: 'JavaScript', line: 3, relatedNodeId: 'js-810', blocksCompletion: false,
  })])
})

it('checks inline CSS without treating comment or style text as HTML tags', () => {
  const source = '<!-- <span> -->\n<div style="color: ">例</div>\n<style>/* <p> */ p { color: red }</style>'
  expect(checkPracticeSource(source)).toEqual([expect.objectContaining({
    language: 'CSS', line: 2, relatedNodeId: 'css-811', blocksCompletion: true,
  })])
})
