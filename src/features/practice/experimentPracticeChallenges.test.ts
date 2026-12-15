import { describe, expect, it } from 'vitest'
import { checkExperimentPracticeErrors } from './experimentErrorChecks'
import { evaluateExperimentPracticeCode, getExperimentPracticeChallenge } from './experimentPracticeChallenges'

function start(nodeId: string): string {
  return getExperimentPracticeChallenge(nodeId)!.initialCode
}

function states(nodeId: string, code: string) {
  return Object.fromEntries(checkExperimentPracticeErrors(nodeId, code).map(check => [check.errorId, check.status]))
}

describe('experiment practice', () => {
  it('keeps the experimental practice IDs separate from the MVP tasks', () => {
    const nodes = ['html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830']
    expect(nodes.map(nodeId => getExperimentPracticeChallenge(nodeId)?.practiceId))
      .toEqual(nodes.map(nodeId => `practice-${nodeId}`))
    expect(getExperimentPracticeChallenge('html-010')).toBeUndefined()
  })

  it('moves the heading into the document task and requires all three elements', () => {
    expect(getExperimentPracticeChallenge('html-800')).toBeUndefined()
    const challenge = getExperimentPracticeChallenge('html-810')!
    const code = challenge.initialCode
      .replace('<!-- titleを書く -->', '<title>用事</title>')
      .replace('<!-- h1を書く -->', '<h1>今日のやること</h1>')
      .replace('<!-- pを書く -->', '<p>本を返す</p>')
    const result = evaluateExperimentPracticeCode(challenge, code)
    expect(result.automaticChecksPassed).toBe(true)
    expect(result.conditionResults.find(condition => condition.id === 'preview-content')?.passed).toBeNull()
    for (const missing of ['<title>用事</title>', '<h1>今日のやること</h1>', '<p>本を返す</p>']) {
      expect(evaluateExperimentPracticeCode(challenge, code.replace(missing, '')).automaticChecksPassed).toBe(false)
    }
    expect(evaluateExperimentPracticeCode(challenge, code.replace('今日のやること', ' ')).automaticChecksPassed).toBe(false)
    for (const omitted of ['</p>', '</head>', '</body>', '</html>']) {
      expect(evaluateExperimentPracticeCode(challenge, code.replace(omitted, ''))).toBeNull()
    }
  })

  it('checks only the two declarations in the example CSS rule', () => {
    const code = start('css-811')
    expect(states('css-811', code)).toEqual({ E_EXP_CSS_DECLARATION_SEPARATOR: 'detected' })
    expect(states('css-811', code.replace('color: navy', 'color: navy;')))
      .toEqual({ E_EXP_CSS_DECLARATION_SEPARATOR: 'corrected' })
    expect(states('css-811', code.replace('color: navy', 'color: red')))
      .toEqual({ E_EXP_CSS_DECLARATION_SEPARATOR: 'indeterminate' })
  })

  it('recognizes the form input name and ignores fake controls in comments', () => {
    const code = start('html-880')
    const good = code.replace('id="task-text" required', 'name=task required id="task-text"')
    expect(states('html-880', code)).toEqual({ E_EXP_FORM_INPUT_NAME: 'detected' })
    expect(states('html-880', good)).toEqual({ E_EXP_FORM_INPUT_NAME: 'corrected' })
    expect(states('html-880', code.replace('<input', '<!-- <input').replace('required>', 'required> -->')))
      .toEqual({ E_EXP_FORM_INPUT_NAME: 'indeterminate' })
  })

  it('recognizes the known DOM selector and leaves alternate script forms outside the detector', () => {
    const code = start('js-810')
    expect(states('js-810', code)).toEqual({ E_EXP_JS_DOM_SELECTOR: 'detected' })
    expect(states('js-810', code.replace('"#task-txt"', "'#task-text'")))
      .toEqual({ E_EXP_JS_DOM_SELECTOR: 'corrected' })
    expect(states('js-810', code.replace('document.querySelector("#task-txt")', 'document.getElementById("task-text")')))
      .toEqual({ E_EXP_JS_DOM_SELECTOR: 'indeterminate' })
  })

  it('checks the default action only after the form submit listener is in the right place', () => {
    const code = start('js-820')
    const moved = code.replace('submitButton.addEventListener("click"', 'taskForm.addEventListener("submit"')
    expect(states('js-820', code)).toEqual({
      E_EXP_JS_EVENT_BINDING: 'detected', E_EXP_JS_PREVENT_DEFAULT: 'indeterminate',
    })
    expect(states('js-820', moved)).toEqual({
      E_EXP_JS_EVENT_BINDING: 'corrected', E_EXP_JS_PREVENT_DEFAULT: 'detected',
    })
    expect(states('js-820', moved.replace('// ここでフォームの標準送信を取り消す', 'event.preventDefault();'))).toEqual({
      E_EXP_JS_EVENT_BINDING: 'corrected', E_EXP_JS_PREVENT_DEFAULT: 'corrected',
    })
  })

  it('independently recognizes the FormData key and safe text output', () => {
    const code = start('js-830')
    expect(states('js-830', code)).toEqual({
      E_EXP_JS_FORMDATA_KEY: 'detected', E_EXP_JS_HTML_OUTPUT: 'detected',
    })
    const keyFixed = code.replace('.get("text")', ".get('task')")
    expect(states('js-830', keyFixed)).toEqual({
      E_EXP_JS_FORMDATA_KEY: 'corrected', E_EXP_JS_HTML_OUTPUT: 'detected',
    })
    const solved = keyFixed.replace('item.innerHTML', 'item.textContent')
    expect(states('js-830', solved)).toEqual({
      E_EXP_JS_FORMDATA_KEY: 'corrected', E_EXP_JS_HTML_OUTPUT: 'corrected',
    })
    expect(states('js-830', solved.replace('<script>', '<script type="module">'))).toEqual({
      E_EXP_JS_FORMDATA_KEY: 'indeterminate', E_EXP_JS_HTML_OUTPUT: 'indeterminate',
    })
  })
})
