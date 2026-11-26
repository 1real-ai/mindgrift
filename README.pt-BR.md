# mindgrift

[English](README.md) | **Português (Brasil)**

**O segundo cérebro do seu navegador**

> **O que é o mindgrift?** O mindgrift é uma extensão de código aberto para o Chrome, com um pequeno auxiliar local em Python. Aperte `Cmd+Shift+Y` em qualquer página para perguntar a uma IA sobre ela. Ele também busca na sua própria pasta de notas em Markdown ou Obsidian (o seu "vault"), então as respostas refletem o que você já sabe. Você escolhe para onde vão os seus dados: totalmente local, com as suas próprias chaves de API ou (previsto) hospedado e criptografado.

🔒 **Escolha o seu nível de confiança:** 100% local | Suas chaves | Hospedado criptografado

**Resumo**

| | |
|---|---|
| Licença | MIT |
| Funciona em | macOS, Windows e Linux + Chrome + Python 3.9+ (100% nativo) |
| Custo | Software gratuito. Com a sua chave você paga só ao provedor de IA. Um modelo local via Ollama não custa nada. |
| Suas notas | Uma pasta no seu próprio computador |
| Versão hospedada | Prevista (nível 3, US$ 9/mês). Ainda não disponível. |
| Feito para | Pessoas e pequenas empresas do Reino Unido que querem controlar para onde vão os seus dados |
| Site | [mindgrift.1real.ai](https://mindgrift.1real.ai/?lang=pt) |

![O painel lateral do mindgrift preenchendo um formulário de contato passo a passo](landing/assets/demo-fill-pt.gif)

*Capturas reais da extensão rodando no Chrome: o painel lateral planeja seis passos e preenche um formulário de contato de teste.*

---

## O que ele faz

- **`Cmd+Shift+Y`** em qualquer página → a barra lateral abre
- Faça perguntas → o Claude lê a página e busca no seu vault
- **`/fill`** → preenche o formulário com o seu `COMPANY_PROFILE` e para antes de enviar
- **`/capture`** → salva no vault
- **`/note <texto>`** → adiciona a `notes.md`
- **`/search <termo>`** → busca (grep) no vault

Cruza cada pergunta com o seu vault em Obsidian/Markdown. O Claude sabe o que você sabia ontem.

---

## ⚠️ Antes de começar

A extensão precisa de:
1. **macOS, Windows ou Linux** (instalação nativa em 1 clique)
2. **Python 3.9+**
3. **Vault local** (Obsidian, pasta de Markdown ou similar, por padrão em `~/vault/`)
4. **LLM** (Ollama local ou chaves de API do Claude/OpenAI/Gemini, à sua escolha)

Se você não tem um vault, comece com uma pasta `~/vault/` vazia: a extensão cria as notas lá.

## Níveis de confiança

### 🔒 Nível 1: Paranoico (100% local)

Tudo no seu Mac. Nenhuma chamada de rede (exceto ao LLM que você escolheu).

```
Navegador → Native Host (Python) → Seu Vault (local) → Ollama/LM Studio
```

**Custo:** grátis  
**Seus dados:** `~/vault/`  
**Nosso acesso:** zero

---

### 🔑 Nível 2: Suas chaves

O vault fica local. Você usa as suas chaves de API.

```
Navegador → Native Host → Seu Vault (local) → OpenAI/Anthropic/Gemini (suas chaves)
```

**Custo:** grátis + o custo do seu LLM  
**Seus dados:** vault local → seu LLM (API direta)  
**Nosso acesso:** zero (não ficamos no meio)

---

### ☁️ Nível 3: Hospedado (previsto para dez/2026)

Sincronização criptografada. Você escolhe onde guardar.

```
Navegador → API do mindgrift → Seu Drive/OneDrive (criptografado) → Seu LLM
```

**Custo:** US$ 9/mês (inclui 1 mil consultas com Haiku)  
**Seus dados:** criptografados no SEU Google Drive/OneDrive  
**Nosso acesso:** não conseguimos descriptografar (a chave fica no SEU chaveiro)

---

## Instalação (níveis 1 e 2)

![Passo a passo animado dos seis passos de instalação](landing/assets/install-walkthrough-pt.gif)

*Os seis passos da instalação, do nosso [guia de instalação local](https://mindgrift.1real.ai/local-setup.html?lang=pt). São capturas das páginas do guia, não da extensão em si.*

### Pré-requisitos

- Python 3.9+
- boto3: `pip3 install boto3`
- Vault: Obsidian ou pasta de Markdown (por padrão `~/vault/`)

### 1. Clonar

```bash
git clone https://github.com/1real-ai/mindgrift.git
cd mindgrift
```

### 2. Instalar o Native Host

- **macOS / Linux:**
  ```bash
  ./install.sh
  ```
- **Windows (100% Nativo, sem necessidade de WSL):**
  Dê dois cliques em `install.bat` (ou execute `install.bat` no CMD/PowerShell). Ele cria o inicializador e registra `com.jarvis.host` no Registro do Windows (`HKCU`).

### 3. Configurar o LLM

Precisa de uma chave de API gratuita antes? O [guia de chaves de API](https://mindgrift.1real.ai/guide.html?lang=pt) leva você pelo Google Gemini, GitHub Models, Groq e Anthropic e testa a sua chave ao vivo.

![Tour animado do guia de chaves de API](landing/assets/api-key-wizard-pt.gif)

**Opção A: local (Ollama)**

```bash
# Instalar o Ollama
brew install ollama

# Baixar o modelo
ollama pull llama3.2

# Edite o jarvis-host.py
# Troque MODEL_ID por "llama3.2"
# Troque call_bedrock() por uma chamada à API do ollama (localhost:11434)
```

**Opção B: AWS Bedrock**

```bash
# Crie um usuário IAM com acesso ao Bedrock
aws iam create-user --user-name mindgrift
aws iam attach-user-policy --user-name mindgrift \
  --policy-arn arn:aws:iam::aws:policy/AmazonBedrockFullAccess

# Crie a chave de acesso
aws iam create-access-key --user-name mindgrift

# Adicione ao ~/.aws/credentials
[mindgrift]
aws_access_key_id = AKIA...
aws_secret_access_key = ...
region = us-east-1
```

Defina as variáveis de ambiente (adicione ao `~/.zshrc`):
```bash
export MINDGRIFT_AWS_PROFILE="mindgrift"
export MINDGRIFT_AWS_REGION="us-east-1"
export MINDGRIFT_MODEL="us.anthropic.claude-sonnet-4-5-20250929-v1:0"
```

**Opção C: OpenAI/Anthropic**

Edite o `jarvis-host.py` para chamar a API da OpenAI/Anthropic em vez do Bedrock.

### 4. Carregar a extensão no Chrome

1. Abra `chrome://extensions`
2. Ative o "Modo do desenvolvedor" (canto superior direito)
3. Clique em "Carregar sem compactação"
4. Selecione a pasta `mindgrift` que você clonou
5. Copie o ID da extensão (por exemplo, `opiefdoineaodmpdajhehjdfkamlihgh`)

### 5. Corrigir as permissões do Native Host

```bash
nano ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.jarvis.host.json
```

Troque `allowed_origins` pelo ID da sua extensão:

```json
{
  "name": "com.jarvis.host",
  "description": "mindgrift Native Host",
  "path": "/path/to/mindgrift/jarvis-host.py",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://SEU_ID_DA_EXTENSAO_AQUI/"
  ]
}
```

### 6. Testar

Abra qualquer página → aperte `Cmd+Shift+Y` → a barra lateral abre

Digite: "Sobre o que é esta página?"

---

## Uso

### Atalhos de teclado

- **`Cmd+Shift+Y`**: abre/fecha a barra lateral

### Modos de visão

- **👁️ Visão (barata)**: retrato do DOM, extrai o texto visível (~US$ 0,015/consulta)
- **📸 Foto (cara)**: captura de tela + API de visão (~US$ 0,08/consulta)

### Comandos

Digite no chat:

- **`/capture`**: salva a página em `web-clips.md` na pasta do vault
- **`/note <texto>`**: adiciona uma linha datada em `notes.md` na pasta do vault
- **`/search <termo>`**: busca o termo no vault (grep)

### Contexto

- **Texto selecionado** → pergunta sobre a seleção
- **Sem seleção** → pergunta sobre a página inteira e busca no vault

---

## Arquitetura

```
┌──────────────┐
│  Aba Chrome  │
│ (qualquer    │
│  página)     │
└──────┬───────┘
       │ Cmd+Shift+Y
       ↓
┌──────────────┐      Native         ┌─────────────┐
│ Barra lateral│ ←─── Messaging ───→ │ Host Python │
│   (JS/CSS)   │                     │ jarvis-host │
└──────────────┘                     └──────┬──────┘
                                            │
                                   ┌────────┼────────┐
                                   ↓        ↓        ↓
                               Seu Vault  LLM    Busca na
                               (MD local)        memória
```

**Arquivos:**

- `manifest.json`: configuração da extensão
- `content.js`: injeta a barra lateral e captura o contexto
- `background.js`: faz a ponte extensão ↔ native host
- `sidebar.css`: tema escuro
- `jarvis-host.py`: ponte em Python (vault + LLM)

---

## Segurança

### Onde ficam os seus dados

**Nível 1 (local):**
- Tudo no seu Mac
- Nenhuma chamada de rede para nós
- Auditoria: leia o `jarvis-host.py`: nenhuma chamada à `1real.ai`

**Nível 2 (suas chaves):**
- O vault nunca é enviado
- Chamadas diretas à API da OpenAI/Anthropic (suas chaves)
- Não ficamos no meio

**Nível 3 (hospedado, previsto para dez/2026):**
- Criptografia AES-256 no lado do cliente
- Chave guardada no SEU chaveiro
- Projetado para que o serviço hospedado guarde apenas dados criptografados

Modelo de segurança completo: [mindgrift.1real.ai/security](https://mindgrift.1real.ai/security.html?lang=pt)

---

## Solução de problemas

### A barra lateral não abre

1. Confira se a extensão foi carregada: `chrome://extensions`
2. Confira o native host: `cat ~/Library/Application\ Support/Google/Chrome/NativeMessagingHosts/com.jarvis.host.json`
3. Verifique se o ID da extensão bate com `allowed_origins`

### "Specified native messaging host not found"

O manifesto do native host está errado. Rode:

```bash
./show-extension-id.sh
```

Siga as instruções para atualizar o manifesto.

### "No module named 'boto3'"

```bash
pip3 install boto3
```

### As mensagens não recebem resposta

Confira os logs:

```bash
tail -f /tmp/jarvis-host.log
```

---

## Custos (nível 2: suas chaves)

### Bedrock (AWS)

- Sonnet 4.5: US$ 3/M tokens de entrada, US$ 15/M de saída
- Consulta típica: 5 mil tokens ≈ **US$ 0,075**
- Consulta com visão: 10 mil tokens ≈ **US$ 0,15**

### OpenAI

- GPT-4: US$ 10/M de entrada, US$ 30/M de saída
- Consulta típica ≈ **US$ 0,20**

### Anthropic

- Claude Sonnet: US$ 3/M de entrada, US$ 15/M de saída
- Consulta típica ≈ **US$ 0,09**

A **visão econômica** (retrato do DOM) é 5x mais barata que a captura de tela.

---

## vs extensão Claude do Chrome

| Recurso | Claude no Chrome | mindgrift |
|---|---|---|
| **Dados ficam locais?** | ❌ Tudo vai para a Anthropic | ✓ Nível 1 = 100% local |
| **Suas chaves?** | ❌ Só Claude PRO | ✓ Qualquer LLM |
| **Integração com vault?** | ❌ | ✓ Obsidian/Markdown |
| **Código aberto?** | ❌ | ✓ Stack completa |
| **Escolher onde guardar?** | ❌ | ✓ Drive/OneDrive/local |
| **Visão econômica?** | ❌ | ✓ Retrato do DOM 5x mais barato |

---

## Para pequenas empresas do Reino Unido

O mindgrift foi pensado para que você decida para onde vão as informações de clientes, funcionários e projetos:

- **Nível 1 (100% local)** mantém as suas notas e perguntas no seu próprio computador, o que pode ajudar a limitar onde dados pessoais são processados.
- **Nível 2 (suas chaves)** envia apenas o texto da página e as notas relevantes para uma pergunta, direto ao provedor de IA que você escolheu, na sua própria conta. Não ficamos no meio.
- Você pode ler o código, ver exatamente o que é enviado e manter as notas de trabalho em arquivos Markdown simples que já são seus.

Isto é informação geral, não aconselhamento jurídico. Se um uso específico cumpre o UK GDPR depende do seu caso. Veja as [orientações do ICO](https://ico.org.uk/for-organisations/) ou consulte um profissional qualificado.

---

## Perguntas frequentes

**O que é o mindgrift?**
Uma extensão de código aberto para o Chrome com um auxiliar local em Python. Aperte `Cmd+Shift+Y` em qualquer página para perguntar a uma IA sobre ela, com respostas que também usam as suas notas em Markdown ou Obsidian.

**É grátis?**
Os níveis 1 e 2 são software livre e gratuito, com licença MIT. Com a sua chave de API você paga só ao provedor de IA, e um modelo local via Ollama não custa nada. O nível 3 (hospedado, previsto a US$ 9/mês) ainda não está disponível.

**Onde ficam os meus dados?**
Nos níveis 1 e 2 as suas notas ficam numa pasta no seu próprio computador. No nível 2, o texto da página e as notas relevantes vão direto ao provedor de IA que você escolheu, com a sua chave. Os nossos servidores não ficam nesse caminho.

**Uma pequena empresa do Reino Unido pode usar com dados de clientes?**
O nível 1 mantém tudo na sua própria máquina, o que pode ajudar a limitar para onde vão os dados de clientes e funcionários. Se um uso cumpre o UK GDPR depende do seu caso. Isto não é aconselhamento jurídico: consulte as orientações do ICO ou um profissional qualificado.

**Quais modelos de IA posso usar?**
Um modelo local via Ollama ou a sua própria chave de API. O [guia de chaves](https://mindgrift.1real.ai/guide.html?lang=pt) cobre Google Gemini, GitHub Models, Groq e Anthropic. O AWS Bedrock está descrito acima.

**O que preciso para rodar?**
Um computador (Mac, Windows ou Linux) com Chrome, Python 3.9 ou mais novo e uma pasta para as suas notas.

**Como eu instalo?**
Siga o [guia de instalação local](https://mindgrift.1real.ai/local-setup.html?lang=pt) ou veja a seção de instalação acima.

**Quanto custa cada pergunta com a minha chave?**
Cerca de US$ 0,01 com um retrato em texto da página e cerca de US$ 0,08 com captura de tela. São estimativas; os preços dos provedores mudam.

**Qual a diferença para a extensão Claude do Chrome?**
Você escolhe o seu provedor de IA ou roda um modelo local, ele busca nas suas notas locais e é código aberto com licença MIT.

---

## Roteiro

- [x] Níveis 1 e 2 (auto-hospedados)
- [x] Extensão do Chrome + native host
- [x] Integração com o vault
- [x] Visão econômica (retrato do DOM)
- [x] Documentação do modelo de segurança
- [ ] Nível 3 (hospedado, criptografado)
- [ ] Extensão para Firefox
- [ ] Vaults de equipe
- [ ] App para celular

---

## Contribuindo

PRs são bem-vindos. Código aberto, sem rastreamento, sem enrolação. Veja o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md).

1. Faça um fork do repositório
2. Crie uma branch: `git checkout -b feature/sua-alteracao`
3. Commit: `git commit -m 'Add your thing'`
4. Push: `git push origin feature/sua-alteracao`
5. Abra um PR

---

## Licença

MIT

---

## Links

- **Site:** [mindgrift.1real.ai](https://mindgrift.1real.ai/?lang=pt)
- **Segurança:** [mindgrift.1real.ai/security](https://mindgrift.1real.ai/security.html?lang=pt)
- **GitHub:** [github.com/1real-ai/mindgrift](https://github.com/1real-ai/mindgrift)
- **Empresa:** [1REAL.ai](https://1real.ai)

---

Feito pela [1REAL.ai](https://1real.ai) • Para usuários avançados que lembram de tudo
