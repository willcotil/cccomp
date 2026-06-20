# Compilador C — Ambiente Educacional

Site estático que permite compilar e executar programas em C diretamente no navegador, sem backend, sem servidor, sem compartilhamento de código.

## Arquitetura

```
Browser
  ├── CodeMirror 6          Editor com highlight de sintaxe C
  ├── picoc-js (npm)        Interpretador C compilado para WASM via Emscripten
  │     └── picoc.wasm      Motor de execução (~500KB, carregado uma única vez)
  └── Vite (build)          Gera arquivos estáticos em docs/
```

### Por que PicoC e não TCC?

TCC (TinyCC) gera código nativo x86/ARM em memória e tenta executá-lo diretamente.
No contexto WASM, o sandbox do browser bloqueia essa execução — portanto `tcc_run()`
falha sempre que compilado com Emscripten.

As alternativas viáveis são:
- **webc86**: TCC + emulador x86 em JS (~5MB, complexo de manter)
- **PicoC** (escolhido): interpretador C compilado para WASM, API simples,
  suporte completo ao subconjunto necessário para o curso, ~500KB

Do ponto de vista do aluno, a experiência é idêntica a um compilador online.

---

## Funcionalidades C suportadas

| Recurso | Suporte |
|---------|---------|
| `#include <stdio.h>` (printf, fprintf, etc.) | ✅ |
| `#include <stdlib.h>` (rand, srand, malloc, free, exit) | ✅ |
| `#include <string.h>` (strlen, strcpy, strcmp, etc.) | ✅ |
| `#include <math.h>` (sqrt, pow, abs, etc.) | ✅ |
| Arrays (tamanho fixo com `int v[N]`) | ✅ |
| Funções com ponteiros (`int *p`, `void f(int *v)`) | ✅ |
| Structs simples (campos int, float, char[N]) | ✅ |
| `for`, `while`, `do-while`, `if/else`, `switch` | ✅ |
| Recursão | ✅ |
| `float` e `double` com `%f`, `%.2f` | ✅ |
| Declarações de variáveis no início do bloco (C89) | ✅ |
| `for (int i = 0; ...)` dentro do `for` (C99) | ⚠️ Parcial |
| VLAs (arrays de tamanho variável) | ❌ |
| `scanf` interativo | ❌ (sem stdin interativo) |
| Ponteiros para funções | ⚠️ Parcial |
| `#include` de headers customizados | ❌ |

### Dicas para compatibilidade com PicoC

Declare variáveis no início do bloco (estilo C89):
```c
// ✅ Compatível
int main() {
    int i, n = 10;
    for (i = 0; i < n; i++) { ... }
}

// ⚠️ Pode falhar em alguns casos
int main() {
    for (int i = 0; i < 10; i++) { ... }
}
```

Para arrays passados a funções que modificam o vetor, use `int *v`:
```c
void bubble_sort(int *v, int n) { ... }   // ✅
void bubble_sort(int v[], int n) { ... }  // ⚠️ pode não modificar o original
```

---

## Desenvolvimento local

```bash
git clone https://github.com/<usuario>/<repositorio>.git
cd <repositorio>
npm install
npm run dev      # Abre em http://localhost:5173
```

## Build de produção

```bash
npm run build    # Gera arquivos estáticos em docs/
npm run preview  # Pré-visualiza o build em http://localhost:4173
```

---

## Deploy no GitHub Pages

### Primeira vez (via GitHub Actions — recomendado)

1. Faça push do código para o GitHub
2. No repositório, vá em **Settings → Pages**
3. Em "Source", selecione **GitHub Actions**
4. O workflow em `.github/workflows/deploy.yml` roda automaticamente a cada push na `main`
5. Após o primeiro deploy, o site estará em `https://<usuario>.github.io/<repositorio>/`

### Alternativa: pasta /docs na branch main

Se preferir não usar GitHub Actions:
1. Rode `npm run build` localmente
2. Commit a pasta `docs/` 
3. Em **Settings → Pages**, selecione **Branch: main / folder: /docs**

---

## Requisitos de privacidade

Este projeto foi construído com um requisito não-negociável: **nenhum dado do aluno
é enviado a servidores**. Isso é garantido arquiteturalmente:

- Site estático puro (HTML + JS + WASM)
- Sem backend, sem banco de dados, sem chamadas de API externas
- Sem função de salvar/compartilhar código por URL ou link
- localStorage é usado somente para persistência local (no próprio navegador do aluno)
- O único recurso externo é o CDN do npm (picoc-js), carregado uma vez

---

## Estrutura de arquivos

```
├── prototype/
│   └── index.html          Protótipo de validação (sem build, abre direto)
├── src/
│   ├── index.html          Template HTML do site completo
│   ├── main.js             Lógica da aplicação (editor + motor)
│   └── style.css           Estilos
├── docs/                   Build de produção (gerado por npm run build)
├── .github/
│   └── workflows/
│       └── deploy.yml      CI/CD para GitHub Pages
├── package.json
├── vite.config.js
└── README.md
```
