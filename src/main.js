import { EditorView, basicSetup } from 'codemirror'
import { cpp } from '@codemirror/lang-cpp'
import { oneDark } from '@codemirror/theme-one-dark'
import { keymap } from '@codemirror/view'
import { EditorState } from '@codemirror/state'
// picoc-js é carregado via <script src="picoc.umd.js"> no HTML
// (o bundle.js ESM usa APIs Node.js que o Vite externaliza, quebrando o WASM)
// O UMD bundle expõe window.picocjs.runC com fallbacks para browser.

// ── Código padrão ────────────────────────────────────────────────────────────
const DEFAULT_CODE = `#include <stdio.h>
#include <stdlib.h>

/* Altere este programa e clique em "Compilar e Executar" (Ctrl+Enter) */

int fatorial(int n) {
    if (n <= 1) return 1;
    return n * fatorial(n - 1);
}

int main() {
    int i;
    printf("Fatoriais de 1 a 10:\\n");
    for (i = 1; i <= 10; i++) {
        printf("%2d! = %d\\n", i, fatorial(i));
    }
    return 0;
}
`

// ── LocalStorage ─────────────────────────────────────────────────────────────
const LS_KEY = 'c-editor-code'

function loadSavedCode() {
  try { return localStorage.getItem(LS_KEY) || DEFAULT_CODE }
  catch { return DEFAULT_CODE }
}

function saveCode(code) {
  try {
    localStorage.setItem(LS_KEY, code)
    setSaveIndicator(true)
  } catch { /* sem localStorage */ }
}

// ── Inicializa o editor ───────────────────────────────────────────────────────
const editor = new EditorView({
  state: EditorState.create({
    doc: loadSavedCode(),
    extensions: [
      basicSetup,
      cpp(), // @codemirror/lang-cpp cobre C e C++
      oneDark,
      EditorView.theme({
        '&': { height: '100%' },
        '.cm-scroller': { overflow: 'auto' },
      }),
      // Ctrl+Enter executa
      keymap.of([{ key: 'Ctrl-Enter', run: () => { runCode(); return true } }]),
      // Salva automaticamente no localStorage (debounce 1s)
      EditorView.updateListener.of(update => {
        if (update.docChanged) {
          setSaveIndicator(false)
          scheduleAutoSave(update.state.doc.toString())
        }
      }),
    ],
  }),
  parent: document.getElementById('editor'),
})

// ── Debounce para auto-save ───────────────────────────────────────────────────
let saveTimer = null
function scheduleAutoSave(code) {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => saveCode(code), 1000)
}

function setSaveIndicator(saved) {
  const el = document.getElementById('save-indicator')
  if (!el) return
  if (saved) {
    el.textContent = '✓ salvo'
    el.classList.remove('unsaved')
  } else {
    el.textContent = '● editando…'
    el.classList.add('unsaved')
  }
}

// ── Motor de execução (picoc-js / WASM assíncrono) ───────────────────────────
// picoc-js.runC() cria uma nova instância WASM a cada chamada e dispara o
// callback de forma ASSÍNCRONA (dentro de onRuntimeInitialized). Por isso:
// • queueMicrotask(resolve) aguarda todos os printf síncronos terminarem
// • setTimeout(400) é fallback para programas sem saída
// • unhandledrejection captura ExitStatus lançado pelo Emscripten
function runCAsync(code) {
  return new Promise(resolve => {
    let stdout = ''
    let exitCode = 0

    const onReject = e => {
      if (e.reason?.name === 'ExitStatus') {
        exitCode = e.reason.status ?? 1
        e.preventDefault()
      }
    }
    window.addEventListener('unhandledrejection', onReject)

    window.picocjs.runC(code, line => {
      stdout += line + '\n' // Emscripten strip o \n antes de chamar o callback
      queueMicrotask(() => {
        window.removeEventListener('unhandledrejection', onReject)
        resolve({ stdout, exitCode })
      })
    })

    // Fallback: programas sem printf ou erro antes de qualquer print
    setTimeout(() => {
      window.removeEventListener('unhandledrejection', onReject)
      resolve({ stdout, exitCode })
    }, 400)
  })
}

// ── Detecta erros do PicoC que chegam via stdout ──────────────────────────────
// (PicoC imprime erros de compilação pelo canal stdout no picoc-js)
function isPicocError(text) {
  return /\.c:\d+:\d+|error:|expected|undefined identifier|undeclared/i.test(text)
}

// ── Botão "Compilar e Executar" ───────────────────────────────────────────────
const btnRun     = document.getElementById('btn-run')
const outputEl   = document.getElementById('output')

async function runCode() {
  const code = editor.state.doc.toString().trim()
  if (!code || btnRun.disabled) return

  btnRun.disabled = true
  btnRun.classList.add('running')
  btnRun.textContent = '⏳ Executando…'

  outputEl.className = 'output-pre output-running'
  outputEl.textContent = 'Executando…'

  const { stdout, exitCode } = await runCAsync(code)

  const isError = exitCode !== 0 || isPicocError(stdout)

  if (isError) {
    outputEl.className = 'output-pre output-error'
    outputEl.textContent = stdout.trimEnd() || `(erro sem mensagem — exit code ${exitCode})`
  } else {
    outputEl.className = 'output-pre output-success'
    outputEl.textContent = stdout.trimEnd() || '(programa executou sem produzir saída)'
  }

  btnRun.disabled = false
  btnRun.classList.remove('running')
  btnRun.textContent = '▶ Compilar e Executar'
}

// ── Botão "Novo" ──────────────────────────────────────────────────────────────
document.getElementById('btn-new').addEventListener('click', () => {
  const confirmed = confirm(
    'Criar novo programa?\n\n' +
    'O código atual será apagado. Esta ação não pode ser desfeita.'
  )
  if (!confirmed) return

  editor.dispatch({
    changes: { from: 0, to: editor.state.doc.length, insert: DEFAULT_CODE },
  })
  saveCode(DEFAULT_CODE)
  outputEl.className = 'output-pre output-empty'
  outputEl.textContent = '(execute o programa para ver a saída aqui)'
})

// ── Botão "Download .c" ───────────────────────────────────────────────────────
document.getElementById('btn-download').addEventListener('click', () => {
  const code = editor.state.doc.toString()
  const fileName = prompt('Nome do arquivo:', 'programa.c') || 'programa.c'
  const safeName = fileName.endsWith('.c') ? fileName : fileName + '.c'

  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href     = url
  a.download = safeName
  a.click()
  URL.revokeObjectURL(url)
})

// ── Botão "Limpar saída" ──────────────────────────────────────────────────────
document.getElementById('btn-clear-output').addEventListener('click', () => {
  outputEl.className = 'output-pre output-empty'
  outputEl.textContent = '(saída limpa)'
})

// ── Botão "Executar" (clique) ─────────────────────────────────────────────────
btnRun.addEventListener('click', runCode)

// ── Inicialização do motor picoc-js ───────────────────────────────────────────
// Valida que picoc-js carregou corretamente testando uma execução mínima
const engineStatus = document.getElementById('engine-status')

;(async () => {
  try {
    // Teste mínimo: Hello World
    const { stdout } = await runCAsync(
      '#include <stdio.h>\nint main(){printf("ok\\n");return 0;}'
    )
    if (stdout.includes('ok')) {
      engineStatus.textContent = '✓ Motor pronto'
      engineStatus.className = 'status-chip ready'
      btnRun.disabled = false
    } else {
      throw new Error('output inesperado')
    }
  } catch (e) {
    engineStatus.textContent = '✗ Erro ao carregar motor'
    engineStatus.className = 'status-chip error'
    console.error('picoc-js init error:', e)
  }
})()
