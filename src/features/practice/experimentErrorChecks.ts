import type { SrkClassification } from '../../data/errorMappings'

export const EXPERIMENT_PRACTICE_ERRORS = [
  {
    errorId: 'E_EXP_CSS_DECLARATION_SEPARATOR',
    nodeId: 'css-811',
    label: 'CSS宣言の区切りの欠落',
    message: '色と余白を別々に指定するため、2つの宣言の間にセミコロンを書きます。',
    srk: 'skill',
    directNodeId: 'css-811',
    auxiliaryNodeIds: [],
  },
  {
    errorId: 'E_EXP_FORM_INPUT_NAME',
    nodeId: 'html-880',
    label: '入力欄のnameの欠落・不一致',
    message: '入力欄の値をフォームから「task」という名前で取得できるよう、nameを確かめます。',
    srk: 'rule',
    directNodeId: 'html-880',
    auxiliaryNodeIds: [],
  },
  {
    errorId: 'E_EXP_JS_DOM_SELECTOR',
    nodeId: 'js-810',
    label: '入力欄のIDとJavaScriptのセレクターの不一致',
    message: '入力欄のidと、querySelectorに書く「#」付きの名前を照らし合わせます。',
    srk: 'skill',
    directNodeId: 'js-810',
    auxiliaryNodeIds: ['html-880'],
  },
  {
    errorId: 'E_EXP_JS_EVENT_BINDING',
    nodeId: 'js-820',
    label: 'フォームのsubmitリスナーの登録先・イベント名の不一致',
    message: '送信ボタンとEnterの両方を扱えるよう、フォーム自身のsubmitイベントに登録します。',
    srk: 'rule',
    directNodeId: 'js-820',
    auxiliaryNodeIds: ['html-880'],
  },
  {
    errorId: 'E_EXP_JS_PREVENT_DEFAULT',
    nodeId: 'js-820',
    label: 'フォームの標準送信の取り消し漏れ',
    message: 'この課題ではページ内に結果を残すため、submitリスナー内でevent.preventDefault()を呼びます。',
    srk: 'rule',
    directNodeId: 'js-820',
    auxiliaryNodeIds: [],
  },
  {
    errorId: 'E_EXP_JS_FORMDATA_KEY',
    nodeId: 'js-830',
    label: 'FormData.getのキーと入力欄のnameの不一致',
    message: 'getに指定するのは入力欄のidではなくnameです。フォームのnameとgetの引数を照らし合わせます。',
    srk: 'rule',
    directNodeId: 'js-830',
    auxiliaryNodeIds: ['html-880'],
  },
  {
    errorId: 'E_EXP_JS_HTML_OUTPUT',
    nodeId: 'js-830',
    label: '入力をHTMLとして解釈する表示方法',
    message: '入力した文字をそのまま表示するため、作ったliのtextContentに文字列を入れます。',
    srk: 'rule',
    directNodeId: 'js-830',
    auxiliaryNodeIds: ['html-840'],
  },
] as const satisfies readonly {
  errorId: string
  nodeId: string
  label: string
  message: string
  srk: SrkClassification
  directNodeId: string
  auxiliaryNodeIds: readonly string[]
}[]

export type ExperimentPracticeErrorId = (typeof EXPERIMENT_PRACTICE_ERRORS)[number]['errorId']
export type ExperimentPracticeErrorMapping = (typeof EXPERIMENT_PRACTICE_ERRORS)[number]
export type ExperimentPracticeErrorStatus = 'detected' | 'corrected' | 'indeterminate'
export type ExperimentPracticeErrorCheck = ExperimentPracticeErrorMapping & { status: ExperimentPracticeErrorStatus }

const maxCodeLength = 20_000

function status(corrected: boolean): ExperimentPracticeErrorStatus {
  return corrected ? 'corrected' : 'detected'
}

function stripMarkupComments(code: string): string {
  return code.replace(/<!--[\s\S]*?-->/g, '')
}

function cssDeclarationSeparator(code: string): ExperimentPracticeErrorStatus {
  // This task teaches one .task rule with two declarations. Other styles are outside this check.
  const markup = stripMarkupComments(code)
  const head = /<head\s*>\s*(?:<meta\s+charset=["']utf-8["']>\s*)?<title>[^<]*<\/title>\s*<style\s*>([^<]*)<\/style\s*>\s*<\/head\s*>/i.exec(markup)
  if (!head || [...markup.matchAll(/<style\b/gi)].length !== 1) return 'indeterminate'
  const declarations = /^\s*\.task\s*\{([^{}]*)\}\s*$/.exec(head[1])?.[1]
  if (declarations === undefined) return 'indeterminate'
  const match = /^\s*color\s*:\s*navy\s*(;?)\s*padding\s*:\s*0\.5rem\s*;?\s*$/i.exec(declarations)
    ?? /^\s*padding\s*:\s*0\.5rem\s*(;?)\s*color\s*:\s*navy\s*;?\s*$/i.exec(declarations)
  return match ? status(match[1] === ';') : 'indeterminate'
}

function readAttributes(source: string): ReadonlyMap<string, string> | undefined {
  const matches = source.matchAll(/\s+([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)
  const result = new Map<string, string>()
  let end = 0
  for (const match of matches) {
    const key = match[1].toLowerCase()
    if (match.index !== end || result.has(key)) return undefined
    result.set(key, match[2] ?? match[3] ?? match[4] ?? '')
    end += match[0].length
  }
  return /^\s*\/?\s*$/.test(source.slice(end)) ? result : undefined
}

function findTaskInput(markup: string): ReadonlyMap<string, string> | undefined {
  // Limit the check to the text field in the exercise's form; skip inert markup and embedded content.
  if (/<(?:template|textarea|xmp|noscript|iframe|script)\b/i.test(markup)) return undefined
  const forms = [...markup.matchAll(/<form\b([^<>]*)>([\s\S]*?)<\/form\s*>/gi)]
  if (forms.length !== 1 || readAttributes(forms[0][1])?.get('id') !== 'task-form') return undefined
  const fields = [...forms[0][2].matchAll(/<input\b([^<>]*)>/gi)].map(match => readAttributes(match[1]))
  const field = fields[0]
  if (fields.length !== 1 || field?.get('id') !== 'task-text' || ![undefined, 'text'].includes(field.get('type')?.toLowerCase())) return undefined
  return field
}

function inlineScript(code: string): { markup: string; script: readonly string[] } | undefined {
  // Recognize the one inline script at the bottom of the exercise body. Other structures are not analyzed.
  const markup = stripMarkupComments(code)
  const languages = [...markup.matchAll(/<script\b/gi)]
  const script = /<script\s*>([\s\S]+?)<\/script\s*>\s*<\/body\s*>\s*<\/html\s*>\s*$/i.exec(markup)
  if (languages.length !== 1 || !script) return undefined
  return {
    markup: markup.slice(0, script.index),
    script: script[1].split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('//')),
  }
}

// These patterns recognize individual lines in the exercise's small scaffold rather than parsing arbitrary JavaScript.
function matchStatements(lines: readonly string[], patterns: readonly RegExp[]): readonly RegExpExecArray[] | undefined {
  if (lines.length !== patterns.length) return undefined
  const matches = lines.map((line, index) => patterns[index].exec(line))
  return matches.every(match => match !== null) ? matches : undefined
}

const selectTaskForm = /^const\s+taskForm\s*=\s*document\.querySelector\(\s*(?:"#task-form"|'#task-form')\s*\)\s*;?$/
const selectSubmitButton = /^const\s+submitButton\s*=\s*document\.querySelector\(\s*(?:"#task-submit"|'#task-submit')\s*\)\s*;?$/
const selectTaskMessage = /^const\s+taskMessage\s*=\s*document\.querySelector\(\s*(?:"#task-message"|'#task-message')\s*\)\s*;?$/
const selectTaskList = /^const\s+taskList\s*=\s*document\.querySelector\(\s*(?:"#task-list"|'#task-list')\s*\)\s*;?$/
const addFormListener = /^(taskForm|submitButton)\.addEventListener\(\s*(["'])(submit|click|input|change)\2\s*,\s*\(\s*event\s*\)\s*=>\s*\{$/
const preventDefault = /^event\.preventDefault\(\s*\)\s*;?$/
const showMessage = /^taskMessage\.textContent\s*=\s*(?:"[^"\\]*"|'[^'\\]*')\s*;?$/
const closeListener = /^\}\s*\)\s*;?$/

function readEventExercise(lines: readonly string[]): { targetsFormSubmit: boolean; preventsDefault: boolean } | undefined {
  const preventingDefault = lines.length === 7
  const matches = matchStatements(lines, [
    selectTaskForm,
    selectSubmitButton,
    selectTaskMessage,
    addFormListener,
    ...(preventingDefault ? [preventDefault] : []),
    showMessage,
    closeListener,
  ])
  if (!matches) return undefined
  return {
    targetsFormSubmit: matches[3][1] === 'taskForm' && matches[3][3] === 'submit',
    preventsDefault: preventingDefault,
  }
}

function readSelectedInput(lines: readonly string[]): string | undefined {
  const matches = matchStatements(lines, [
    /^const\s+taskInput\s*=\s*document\.querySelector\(\s*(["'])#([\w-]+)\1\s*\)\s*;?$/,
    /^const\s+taskPreview\s*=\s*document\.querySelector\(\s*(?:"#task-preview"|'#task-preview')\s*\)\s*;?$/,
    /^const\s+previewButton\s*=\s*document\.querySelector\(\s*(?:"#show-task"|'#show-task')\s*\)\s*;?$/,
    /^previewButton\.addEventListener\(\s*(?:"click"|'click')\s*,\s*\(\s*\)\s*=>\s*\{$/,
    /^taskPreview\.textContent\s*=\s*taskInput\.value\s*;?$/,
    closeListener,
  ])
  return matches?.[0][2]
}

function readTodoExercise(lines: readonly string[]): { fieldName: string; writesText: boolean } | undefined {
  const matches = matchStatements(lines, [
    selectTaskForm,
    selectTaskList,
    addFormListener,
    preventDefault,
    /^const\s+title\s*=\s*new\s+FormData\(\s*taskForm\s*\)\.get\(\s*(["'])([\w-]+)\1\s*\)\s*;?$/,
    /^if\s*\(\s*typeof\s+title\s*!==\s*(?:"string"|'string')\s*\|\|\s*title\.trim\(\)\s*===\s*(?:""|'')\s*\)\s*return\s*;?$/,
    /^const\s+item\s*=\s*document\.createElement\(\s*(?:"li"|'li')\s*\)\s*;?$/,
    /^item\.(innerHTML|textContent)\s*=\s*title(?:\.trim\(\))?\s*;?$/,
    /^taskList\.append(?:Child)?\(\s*item\s*\)\s*;?$/,
    /^taskForm\.reset\(\s*\)\s*;?$/,
    closeListener,
  ])
  if (!matches || matches[2][1] !== 'taskForm' || matches[2][3] !== 'submit') return undefined
  return { fieldName: matches[4][2], writesText: matches[7][1] === 'textContent' }
}

function check(errorId: ExperimentPracticeErrorId, code: string): ExperimentPracticeErrorStatus {
  if (code.length > maxCodeLength) return 'indeterminate'
  if (errorId === 'E_EXP_CSS_DECLARATION_SEPARATOR') return cssDeclarationSeparator(code)
  if (errorId === 'E_EXP_FORM_INPUT_NAME') {
    const input = findTaskInput(stripMarkupComments(code))
    if (!input || input.has('disabled')) return 'indeterminate'
    return status(input.get('name') === 'task')
  }

  const inline = inlineScript(code)
  const input = inline && findTaskInput(inline.markup)
  if (!inline || !input || input.has('disabled')) return 'indeterminate'

  if (errorId === 'E_EXP_JS_DOM_SELECTOR') {
    const selectedId = readSelectedInput(inline.script)
    if (!selectedId) return 'indeterminate'
    return status(selectedId === 'task-text')
  }

  if (errorId === 'E_EXP_JS_EVENT_BINDING' || errorId === 'E_EXP_JS_PREVENT_DEFAULT') {
    const binding = readEventExercise(inline.script)
    if (!binding) return 'indeterminate'
    if (errorId === 'E_EXP_JS_EVENT_BINDING') return status(binding.targetsFormSubmit)
    return binding.targetsFormSubmit ? status(binding.preventsDefault) : 'indeterminate'
  }

  const append = readTodoExercise(inline.script)
  if (!append) return 'indeterminate'
  const name = input.get('name')
  if (errorId === 'E_EXP_JS_FORMDATA_KEY') return name ? status(append.fieldName === name) : 'indeterminate'
  return status(append.writesText)
}

export function checkExperimentPracticeErrors(nodeId: string, code: string): readonly ExperimentPracticeErrorCheck[] {
  return EXPERIMENT_PRACTICE_ERRORS.filter(mapping => mapping.nodeId === nodeId)
    .map(mapping => ({ ...mapping, status: check(mapping.errorId, code) }))
}
